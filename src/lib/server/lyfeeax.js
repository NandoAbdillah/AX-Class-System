import { randomBytes } from 'node:crypto';
import { sql } from './db.js';
import { normalizeProdi } from '#lib/prodi.js';
import { isFacilityAdminRole } from '#lib/roles.js';
import {
	createHttpError,
	isRoomRentable,
	parsePositiveInt,
	sanitizeAvatarConfig,
	validateFacilityCondition,
	validatePaymentMethod
} from './validators.js';
import {
	generateRoomQrState,
	getQrSlot,
	QR_ROTATION_SECONDS,
	verifyRoomQrToken
} from './roomQr.js';

/**
 * Award XP atomically (optionally participating in an active transaction)
 * so leaderboard totals always match riwayat_xp history.
 * @param {number} id_pengguna
 * @param {string} aksi
 * @param {number} poin
 * @param {typeof sql} [db]
 */
export async function tambahXp(id_pengguna, aksi, poin, db = sql) {
	await db`
		WITH log_insert AS (
			INSERT INTO riwayat_xp (id_pengguna, aksi, poin)
			VALUES (${id_pengguna}, ${aksi}, ${poin})
		)
		UPDATE pengguna
		SET xp = COALESCE(xp, 0) + ${poin}
		WHERE id_pengguna = ${id_pengguna}
	`;
}

/**
 * Load invoices and facility repair tickets scoped by user role.
 * @param {number | null} [currentUserId]
 * @param {string | null} [currentRole]
 */
export async function getInvoicesAndTickets(currentUserId = null, currentRole = null) {
	const isFacilityAdmin = isFacilityAdminRole(currentRole);
	const [invoices, tickets] = await Promise.all([
		isFacilityAdmin
			? sql`
				SELECT
					t.id_transaksi,
					t.kode_invoice,
					t.id_peminjaman,
					t.id_ruang,
					r.kode_ruang,
					r.nama_ruang,
					t.nama_acara,
					t.nominal,
					t.metode_bayar,
					t.status_bayar,
					t.dibayar_pada,
					t.dibuat_pada,
					u.nama_lengkap AS nama_penyewa
				FROM transaksi_sewa t
				JOIN ruang r ON r.id_ruang = t.id_ruang
				JOIN pengguna u ON u.id_pengguna = t.id_penyewa
				ORDER BY t.dibuat_pada DESC
				LIMIT 20
			`
			: currentUserId
				? sql`
					SELECT
						t.id_transaksi,
						t.kode_invoice,
						t.id_peminjaman,
						t.id_ruang,
						r.kode_ruang,
						r.nama_ruang,
						t.nama_acara,
						t.nominal,
						t.metode_bayar,
						t.status_bayar,
						t.dibayar_pada,
						t.dibuat_pada,
						u.nama_lengkap AS nama_penyewa
					FROM transaksi_sewa t
					JOIN ruang r ON r.id_ruang = t.id_ruang
					JOIN pengguna u ON u.id_pengguna = t.id_penyewa
					WHERE t.id_penyewa = ${currentUserId}
					ORDER BY t.dibuat_pada DESC
					LIMIT 15
				`
				: Promise.resolve([]),
		isFacilityAdmin
			? sql`
				SELECT
					uf.id_ulasan,
					uf.id_ruang,
					r.kode_ruang,
					r.nama_ruang,
					uf.rating,
					uf.kondisi_ac,
					uf.kondisi_proyektor,
					uf.komentar,
					uf.status_tiket,
					uf.dibuat_pada,
					u.nama_lengkap AS pelapor
				FROM ulasan_fasilitas uf
				JOIN ruang r ON r.id_ruang = uf.id_ruang
				JOIN pengguna u ON u.id_pengguna = uf.id_pengguna
				WHERE uf.tiket_perbaikan = TRUE
				ORDER BY (uf.status_tiket = 'terbuka') DESC, uf.dibuat_pada DESC
				LIMIT 20
			`
			: Promise.resolve([])
	]);
	return { invoices, tickets };
}

/**
 * Load the complete live state of Gedung A10 from PostgreSQL:
 * rooms with live occupancy, active check-in avatars, facility ratings,
 * today's schedules, AX Feed posts, XP leaderboard, rental invoices, and tickets.
 * @param {number | null} [currentUserId]
 * @param {string | null} [currentRole]
 */
export async function getCampusSnapshot(currentUserId = null, currentRole = null) {
	const [
		rooms,
		activeCheckins,
		todayBookings,
		reviews,
		feed,
		leaderboard,
		{ invoices, tickets },
		kelasList
	] = await Promise.all([
		sql`
			SELECT
				r.id_ruang,
				r.gedung,
				r.kode_ruang,
				r.nama_ruang,
				r.lantai,
				r.kapasitas,
				r.fasilitas,
				r.kunci_qr,
				r.tipe_ruang,
				r.ramah_difabel,
				r.tarif_sewa,
				r.posisi_x,
				r.posisi_y,
				COALESCE(r.keterangan_khusus, '') AS keterangan_khusus,
				EXISTS (
					SELECT 1
					FROM peminjaman p
					WHERE p.id_ruang = r.id_ruang
					  AND p.status IN ('disetujui', 'dipakai')
					  AND now() <@ p.rentang_waktu
				) AS sedang_terjadwal,
				COALESCE((
					SELECT round(avg(u.rating)::numeric, 1)::float
					FROM ulasan_fasilitas u
					WHERE u.id_ruang = r.id_ruang
				), 0) AS avg_rating,
				(
					SELECT count(*)::int
					FROM ulasan_fasilitas u
					WHERE u.id_ruang = r.id_ruang
				) AS jumlah_ulasan
			FROM ruang r
			WHERE r.aktif = TRUE
			ORDER BY r.lantai ASC, r.posisi_x ASC, r.kode_ruang ASC
		`,
		sql`
			SELECT
				k.id_kehadiran,
				k.id_ruang,
				k.id_pengguna,
				k.status_pesan,
				k.waktu_masuk,
				u.nama_lengkap,
				u.peran,
				u.avatar_config
			FROM kehadiran_ruang k
			JOIN pengguna u ON u.id_pengguna = k.id_pengguna
			WHERE k.waktu_keluar IS NULL
			ORDER BY k.waktu_masuk DESC
		`,
		sql`
			SELECT
				p.id_peminjaman,
				p.id_ruang,
				p.id_pemohon,
				r.kode_ruang,
				r.nama_ruang,
				p.jenis,
				p.status,
				lower(p.rentang_waktu) AS waktu_mulai,
				upper(p.rentang_waktu) AS waktu_selesai,
				p.jumlah_mahasiswa,
				p.catatan,
				u.nama_lengkap AS nama_pemohon,
				km.nama_matkul,
				km.nama_kelas
			FROM peminjaman p
			JOIN ruang r ON r.id_ruang = p.id_ruang
			LEFT JOIN pengguna u ON u.id_pengguna = p.id_pemohon
			LEFT JOIN kelas_matkul km ON km.id_kelas = p.id_kelas
			WHERE p.status NOT IN ('ditolak', 'dibatalkan', 'kedaluwarsa')
			  AND upper(p.rentang_waktu) >= now() - interval '12 hours'
			ORDER BY lower(p.rentang_waktu) ASC
			LIMIT 40
		`,
		sql`
			SELECT
				uf.id_ulasan,
				uf.id_ruang,
				r.kode_ruang,
				uf.rating,
				uf.kondisi_ac,
				uf.kondisi_proyektor,
				uf.komentar,
				uf.tiket_perbaikan,
				uf.status_tiket,
				uf.dibuat_pada,
				u.nama_lengkap
			FROM ulasan_fasilitas uf
			JOIN ruang r ON r.id_ruang = uf.id_ruang
			JOIN pengguna u ON u.id_pengguna = uf.id_pengguna
			ORDER BY uf.dibuat_pada DESC
			LIMIT 30
		`,
		sql`
			SELECT
				f.id_post,
				f.id_pengguna,
				f.id_ruang,
				r.kode_ruang,
				r.lantai,
				f.kategori,
				f.isi,
				f.dibuat_pada,
				u.nama_lengkap,
				u.peran,
				u.xp,
				u.avatar_config
			FROM ax_feed f
			JOIN pengguna u ON u.id_pengguna = f.id_pengguna
			LEFT JOIN ruang r ON r.id_ruang = f.id_ruang
			ORDER BY f.dibuat_pada DESC
			LIMIT 25
		`,
		sql`
			SELECT
				id_pengguna,
				nama_lengkap,
				peran,
				prodi,
				COALESCE(xp, 0) AS xp,
				avatar_config
			FROM pengguna
			ORDER BY COALESCE(xp, 0) DESC, id_pengguna ASC
			LIMIT 10
		`,
		getInvoicesAndTickets(currentUserId, currentRole),
		sql`
			SELECT id_kelas, kode_matkul, nama_matkul, nama_kelas, prodi, id_dosen
			FROM kelas_matkul
			WHERE aktif = TRUE
			ORDER BY prodi ASC, nama_kelas ASC, kode_matkul ASC
		`
	]);

	const checkinsByRoom = new Map();
	for (const c of activeCheckins) {
		const list = checkinsByRoom.get(c.id_ruang) ?? [];
		list.push(c);
		checkinsByRoom.set(c.id_ruang, list);
	}

	const bookingsByRoom = new Map();
	for (const b of todayBookings) {
		const list = bookingsByRoom.get(b.id_ruang) ?? [];
		list.push(b);
		bookingsByRoom.set(b.id_ruang, list);
	}

	const reviewsByRoom = new Map();
	for (const rv of reviews) {
		const list = reviewsByRoom.get(rv.id_ruang) ?? [];
		list.push(rv);
		reviewsByRoom.set(rv.id_ruang, list);
	}

	const roomRows = /** @type {Array<Record<string, any>>} */ (/** @type {unknown} */ (rooms));

	const enrichedRooms = roomRows.map((r) => {
		const occupants = checkinsByRoom.get(r.id_ruang) ?? [];
		const roomBookings = bookingsByRoom.get(r.id_ruang) ?? [];
		const roomReviews = reviewsByRoom.get(r.id_ruang) ?? [];
		const isBusy = Boolean(r.sedang_terjadwal) || occupants.length > 0;
		return /** @type {Record<string, any>} */ ({
			...r,
			status_ruang: isBusy ? 'dipakai' : 'kosong',
			occupants,
			bookings: roomBookings,
			reviews: roomReviews
		});
	});

	const topRatedRooms = enrichedRooms
		.filter((r) => r.jumlah_ulasan > 0)
		.sort((a, b) => b.avg_rating - a.avg_rating || b.jumlah_ulasan - a.jumlah_ulasan)
		.slice(0, 4);

	const kelasRows = /** @type {Array<Record<string, any>>} */ (
		/** @type {unknown} */ (kelasList)
	);

	return {
		rooms: enrichedRooms,
		feed,
		leaderboard,
		topRatedRooms,
		todayBookings,
		invoices,
		tickets,
		kelas: /** @type {Array<Record<string, any>>} */ (
			kelasRows.map((k) => ({ ...k, prodi: normalizeProdi(k.prodi) || k.prodi }))
		)
	};
}

/**
 * Rotate server-side QR secret for one room or all active rooms (Staff TU / Superadmin).
 * Immediately invalidates previously displayed QR codes for that room.
 * @param {number | null} [id_ruang]
 */
export async function rotateRoomQrSecret(id_ruang = null) {
	if (id_ruang !== null && id_ruang !== undefined) {
		const idRuang = parsePositiveInt(id_ruang);
		if (!idRuang) {
			throw createHttpError(400, 'ID ruang tidak valid untuk rotasi QR.');
		}
		const freshSecret = `qr_${idRuang}_${randomBytes(10).toString('hex')}`;
		const [updated] = await sql`
			UPDATE ruang
			SET kunci_qr = ${freshSecret}
			WHERE id_ruang = ${idRuang} AND aktif = TRUE
			RETURNING id_ruang, kode_ruang, nama_ruang, lantai, tipe_ruang, kunci_qr
		`;
		if (!updated) {
			throw createHttpError(404, 'Ruang tidak ditemukan atau sedang tidak aktif.');
		}
		return { rotatedCount: 1, room: updated };
	}

	return await sql.begin(async (tx) => {
		const q = /** @type {typeof sql} */ (/** @type {unknown} */ (tx));
		const activeRooms = await q`
			SELECT id_ruang
			FROM ruang
			WHERE aktif = TRUE
			ORDER BY id_ruang ASC
		`;
		for (const r of activeRooms) {
			const freshSecret = `qr_${r.id_ruang}_${randomBytes(10).toString('hex')}`;
			await q`
				UPDATE ruang
				SET kunci_qr = ${freshSecret}
				WHERE id_ruang = ${r.id_ruang}
			`;
		}
		return { rotatedCount: activeRooms.length, room: null };
	});
}

/**
 * Load realtime rotating QR payloads for all active rooms (or a single room)
 * for Staff TU / Superadmin consoles and Classroom Kiosk displays.
 * Never exposes raw static kunci_qr secrets.
 * @param {number | null} [id_ruang]
 */
export async function getTuRoomQrList(id_ruang = null) {
	const targetRoomId = id_ruang !== null && id_ruang !== undefined ? parsePositiveInt(id_ruang) : null;
	if (id_ruang !== null && id_ruang !== undefined && !targetRoomId) {
		throw createHttpError(400, 'ID ruang tidak valid.');
	}

	const [rooms, occupancyRows, upcomingBookings] = await Promise.all([
		targetRoomId
			? sql`
				SELECT id_ruang, kode_ruang, nama_ruang, lantai, kapasitas, tipe_ruang, kunci_qr
				FROM ruang
				WHERE id_ruang = ${targetRoomId} AND aktif = TRUE
				LIMIT 1
			`
			: sql`
				SELECT id_ruang, kode_ruang, nama_ruang, lantai, kapasitas, tipe_ruang, kunci_qr
				FROM ruang
				WHERE aktif = TRUE
				ORDER BY lantai ASC, posisi_x ASC, kode_ruang ASC
			`,
		sql`
			SELECT id_ruang, count(*)::int AS occupants_count
			FROM kehadiran_ruang
			WHERE waktu_keluar IS NULL
			GROUP BY id_ruang
		`,
		sql`
			SELECT
				p.id_peminjaman,
				p.id_ruang,
				p.status,
				lower(p.rentang_waktu) AS waktu_mulai,
				upper(p.rentang_waktu) AS waktu_selesai,
				p.catatan,
				u.nama_lengkap AS nama_pemohon,
				km.nama_matkul,
				km.nama_kelas
			FROM peminjaman p
			LEFT JOIN pengguna u ON u.id_pengguna = p.id_pemohon
			LEFT JOIN kelas_matkul km ON km.id_kelas = p.id_kelas
			WHERE p.status IN ('disetujui', 'dipakai')
			  AND upper(p.rentang_waktu) >= now() - interval '15 minutes'
			  AND lower(p.rentang_waktu) <= now() + interval '4 hours'
			ORDER BY lower(p.rentang_waktu) ASC
		`
	]);

	const occMap = new Map();
	for (const row of occupancyRows) {
		occMap.set(row.id_ruang, Number(row.occupants_count ?? 0));
	}

	const bookingMap = new Map();
	for (const b of upcomingBookings) {
		if (!bookingMap.has(b.id_ruang)) {
			bookingMap.set(b.id_ruang, b);
		}
	}

	const nowMs = Date.now();
	const slotMeta = getQrSlot(nowMs);

	const items = rooms.map((r) => {
		const qr = generateRoomQrState(
			/** @type {{ id_ruang: number, kode_ruang: string, kunci_qr: string }} */ (/** @type {unknown} */ (r)),
			nowMs
		);
		return {
			id_ruang: r.id_ruang,
			kode_ruang: r.kode_ruang,
			nama_ruang: r.nama_ruang,
			lantai: r.lantai,
			kapasitas: r.kapasitas,
			tipe_ruang: r.tipe_ruang,
			occupants_count: occMap.get(r.id_ruang) ?? 0,
			active_booking: bookingMap.get(r.id_ruang) ?? null,
			token: qr.token,
			qrPayload: qr.qrPayload,
			slot: qr.slot,
			nextRotationAt: qr.nextRotationAt,
			remainingSeconds: qr.remainingSeconds
		};
	});

	return {
		serverTime: nowMs,
		rotationSeconds: QR_ROTATION_SECONDS,
		slot: slotMeta.slot,
		nextRotationAt: slotMeta.nextRotationAt,
		remainingSeconds: slotMeta.remainingSeconds,
		rooms: items
	};
}

/**
 * @param {{ id_ruang: number, id_pengguna: number, kode_qr: string, status_pesan: string }} input
 */
export async function checkInRuang({ id_ruang, id_pengguna, kode_qr, status_pesan }) {
	const idRuang = parsePositiveInt(id_ruang);
	if (!idRuang) {
		throw createHttpError(400, 'ID ruang tidak valid.');
	}

	const [room] = await sql`
		SELECT id_ruang, kode_ruang, kunci_qr
		FROM ruang
		WHERE id_ruang = ${idRuang} AND aktif = TRUE
		LIMIT 1
	`;
	if (!room) {
		throw createHttpError(404, 'Ruang tidak ditemukan.');
	}

	const userBookings = await sql`
		SELECT
			id_peminjaman,
			status,
			lower(rentang_waktu) AS waktu_mulai,
			upper(rentang_waktu) AS waktu_selesai
		FROM peminjaman
		WHERE id_ruang = ${idRuang}
		  AND id_pemohon = ${id_pengguna}
		  AND status NOT IN ('ditolak', 'dibatalkan', 'kedaluwarsa', 'selesai')
		  AND upper(rentang_waktu) >= now() - interval '15 minutes'
		ORDER BY lower(rentang_waktu) ASC
	`;

	const nowMs = Date.now();
	const CHECKIN_EARLY_MS = 30 * 60 * 1000;
	const CHECKIN_LATE_MS = 15 * 60 * 1000;

	const matchedBooking = userBookings.find((b) => {
		if (b.status !== 'disetujui' && b.status !== 'dipakai') return false;
		const startMs = new Date(b.waktu_mulai).getTime();
		const endMs = new Date(b.waktu_selesai).getTime();
		return nowMs >= startMs - CHECKIN_EARLY_MS && nowMs <= endMs + CHECKIN_LATE_MS;
	});

	if (!matchedBooking) {
		const hasUpcomingApproved = userBookings.some(
			(b) =>
				(b.status === 'disetujui' || b.status === 'dipakai') &&
				new Date(b.waktu_mulai).getTime() > nowMs + CHECKIN_EARLY_MS
		);
		if (hasUpcomingApproved) {
			throw createHttpError(
				403,
				`Jadwal booking Anda untuk ${room.kode_ruang} belum dimulai. Check-in dibuka 30 menit sebelum jadwal dimulai.`
			);
		}
		const hasPending = userBookings.some(
			(b) => b.status === 'menunggu_dosen' || b.status === 'menunggu_tu'
		);
		if (hasPending) {
			throw createHttpError(
				403,
				`Pengajuan booking Anda untuk ${room.kode_ruang} masih menunggu persetujuan. Check-in hanya dapat dilakukan setelah disetujui TU/Dosen.`
			);
		}
		throw createHttpError(
			403,
			`Anda tidak memiliki booking atau sewa yang disetujui untuk ${room.kode_ruang}. Ajukan booking terlebih dahulu dan tunggu persetujuan TU.`
		);
	}

	const qrCheck = verifyRoomQrToken(
		/** @type {{ id_ruang: number, kode_ruang: string, kunci_qr: string }} */ (/** @type {unknown} */ (room)),
		kode_qr,
		nowMs
	);
	if (!qrCheck.valid) {
		if (qrCheck.reason === 'WRONG_ROOM') {
			throw createHttpError(
				400,
				`QR yang dipindai milik ruang ${qrCheck.scannedRoom}, bukan ${room.kode_ruang}.`
			);
		}
		throw createHttpError(
			400,
			`Kode QR tidak valid atau sudah kedaluwarsa untuk ${room.kode_ruang}. Pindai QR terbaru dari layar Staff TU.`
		);
	}

	const cleanMsg = String(status_pesan ?? '').trim().slice(0, 90) || 'Sedang mengikuti kelas';

	return await sql.begin(async (tx) => {
		const q = /** @type {typeof sql} */ (/** @type {unknown} */ (tx));
		// Ensure one active room presence per user at any moment.
		await q`
			UPDATE kehadiran_ruang
			SET waktu_keluar = now()
			WHERE id_pengguna = ${id_pengguna} AND waktu_keluar IS NULL
		`;

		const [checkin] = await q`
			INSERT INTO kehadiran_ruang (id_ruang, id_pengguna, status_pesan)
			VALUES (${idRuang}, ${id_pengguna}, ${cleanMsg})
			RETURNING id_kehadiran
		`;

		if (matchedBooking.status === 'disetujui') {
			await q`
				UPDATE peminjaman
				SET status = 'dipakai'
				WHERE id_peminjaman = ${matchedBooking.id_peminjaman}
			`;
		}

		await tambahXp(id_pengguna, `Check-in QR di ${room.kode_ruang}`, 15, q);
		return checkin;
	});
}

/**
 * @param {{ id_ruang: number, id_pengguna: number, kode_qr: string }} input
 */
export async function checkOutRuang({ id_ruang, id_pengguna, kode_qr }) {
	const idRuang = parsePositiveInt(id_ruang);
	if (!idRuang) {
		throw createHttpError(400, 'ID ruang tidak valid.');
	}

	const [room] = await sql`
		SELECT id_ruang, kode_ruang, kunci_qr
		FROM ruang
		WHERE id_ruang = ${idRuang} AND aktif = TRUE
		LIMIT 1
	`;
	if (!room) {
		throw createHttpError(404, 'Ruang tidak ditemukan.');
	}

	const qrCheck = verifyRoomQrToken(
		/** @type {{ id_ruang: number, kode_ruang: string, kunci_qr: string }} */ (/** @type {unknown} */ (room)),
		kode_qr
	);
	if (!qrCheck.valid) {
		if (qrCheck.reason === 'WRONG_ROOM') {
			throw createHttpError(
				400,
				`QR yang dipindai milik ruang ${qrCheck.scannedRoom}, bukan ${room.kode_ruang}.`
			);
		}
		throw createHttpError(
			400,
			`Kode QR check-out tidak valid atau sudah kedaluwarsa untuk ${room.kode_ruang}. Pindai QR terbaru dari layar Staff TU.`
		);
	}

	return await sql.begin(async (tx) => {
		const q = /** @type {typeof sql} */ (/** @type {unknown} */ (tx));
		const updated = await q`
			UPDATE kehadiran_ruang
			SET waktu_keluar = now()
			WHERE id_ruang = ${idRuang}
			  AND id_pengguna = ${id_pengguna}
			  AND waktu_keluar IS NULL
			RETURNING id_kehadiran
		`;
		if (updated.length === 0) {
			throw createHttpError(400, 'Anda belum check-in di ruangan ini.');
		}

		await q`
			UPDATE peminjaman
			SET status = 'selesai'
			WHERE id_ruang = ${idRuang}
			  AND id_pemohon = ${id_pengguna}
			  AND status = 'dipakai'
		`;

		await tambahXp(id_pengguna, 'Check-out QR tepat waktu', 25, q);
		return updated[0];
	});
}

/**
 * @param {{ id_pengguna: number, id_ruang: number | null, kategori: string, isi: string }} input
 */
export async function postingFeed({ id_pengguna, id_ruang, kategori, isi }) {
	const allowed = ['info_ruang', 'diskusi', 'showcase', 'cari_tim'];
	const cleanCat = allowed.includes(kategori) ? kategori : 'info_ruang';
	const cleanText = String(isi ?? '').trim().slice(0, 400);
	if (!cleanText) {
		throw createHttpError(400, 'Isi kiriman AX Feed tidak boleh kosong.');
	}

	let idRuang = null;
	if (id_ruang !== null && id_ruang !== undefined && id_ruang !== /** @type {any} */ ('')) {
		idRuang = parsePositiveInt(id_ruang);
		if (!idRuang) {
			throw createHttpError(400, 'ID ruang tidak valid.');
		}
		const [room] = await sql`
			SELECT id_ruang FROM ruang WHERE id_ruang = ${idRuang} AND aktif = TRUE LIMIT 1
		`;
		if (!room) {
			throw createHttpError(400, 'Ruang yang ditautkan pada AX Feed tidak ditemukan.');
		}
	}

	return await sql.begin(async (tx) => {
		const q = /** @type {typeof sql} */ (/** @type {unknown} */ (tx));
		const [post] = await q`
			INSERT INTO ax_feed (id_pengguna, id_ruang, kategori, isi)
			VALUES (${id_pengguna}, ${idRuang}, ${cleanCat}, ${cleanText})
			RETURNING id_post
		`;
		await tambahXp(id_pengguna, 'Berbagi informasi di AX Feed', 10, q);
		return post;
	});
}

/**
 * @param {{
 *   id_ruang: number,
 *   id_pengguna: number,
 *   rating: number,
 *   kondisi_ac: string,
 *   kondisi_proyektor: string,
 *   komentar: string
 * }} input
 */
export async function simpanUlasan({
	id_ruang,
	id_pengguna,
	rating,
	kondisi_ac,
	kondisi_proyektor,
	komentar
}) {
	const idRuang = parsePositiveInt(id_ruang);
	if (!idRuang) {
		throw createHttpError(400, 'ID ruang tidak valid.');
	}
	const numericRating = Number(rating);
	if (!Number.isFinite(numericRating)) {
		throw createHttpError(400, 'Rating fasilitas tidak valid.');
	}

	const cleanRating = Math.min(5, Math.max(1, Math.round(numericRating)));
	const cleanAc = validateFacilityCondition(kondisi_ac, 'ac');
	const cleanProj = validateFacilityCondition(kondisi_proyektor, 'proyektor');
	const cleanComment = String(komentar ?? '').trim().slice(0, 400);
	if (!cleanComment) {
		throw createHttpError(400, 'Tuliskan catatan singkat mengenai kondisi fasilitas ruang.');
	}

	const [room] = await sql`
		SELECT id_ruang FROM ruang WHERE id_ruang = ${idRuang} AND aktif = TRUE LIMIT 1
	`;
	if (!room) {
		throw createHttpError(404, 'Ruang tidak ditemukan.');
	}

	// Low ratings automatically trigger an open repair ticket for building managers.
	const needsTicket = cleanRating <= 2 || cleanAc === 'rusak' || cleanProj === 'rusak';
	const ticketState = needsTicket ? 'terbuka' : 'normal';

	return await sql.begin(async (tx) => {
		const q = /** @type {typeof sql} */ (/** @type {unknown} */ (tx));
		const [review] = await q`
			INSERT INTO ulasan_fasilitas (
				id_ruang, id_pengguna, rating, kondisi_ac, kondisi_proyektor,
				komentar, tiket_perbaikan, status_tiket
			)
			VALUES (
				${idRuang}, ${id_pengguna}, ${cleanRating}, ${cleanAc}, ${cleanProj},
				${cleanComment}, ${needsTicket}, ${ticketState}
			)
			RETURNING id_ulasan, tiket_perbaikan
		`;
		await tambahXp(id_pengguna, 'Memberi ulasan fasilitas ruang', 20, q);
		return review;
	});
}

/**
 * Create an anti-overlap room reservation paired with a Sandbox Payment Gateway invoice.
 * @param {{
 *   id_ruang: number,
 *   id_penyewa: number,
 *   nama_acara: string,
 *   waktu_mulai: string,
 *   waktu_selesai: string,
 *   jumlah_peserta: number,
 *   metode_bayar: string
 * }} input
 */
export async function buatSewaSandbox({
	id_ruang,
	id_penyewa,
	nama_acara,
	waktu_mulai,
	waktu_selesai,
	jumlah_peserta,
	metode_bayar
}) {
	const idRuang = parsePositiveInt(id_ruang);
	if (!idRuang) {
		throw createHttpError(400, 'ID ruang sewa tidak valid.');
	}
	const cleanEvent = String(nama_acara ?? '').trim().slice(0, 120);
	if (!cleanEvent) {
		throw createHttpError(400, 'Nama acara wajib diisi.');
	}
	const cleanMethod = validatePaymentMethod(metode_bayar);

	const startMs = Date.parse(waktu_mulai);
	const endMs = Date.parse(waktu_selesai);
	if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
		throw createHttpError(400, 'Rentang waktu sewa tidak valid.');
	}
	if (startMs < Date.now() - 5 * 60 * 1000) {
		throw createHttpError(400, 'Tanggal dan jam mulai acara sudah terlewat.');
	}

	const [room] = await sql`
		SELECT id_ruang, kode_ruang, lantai, kapasitas, tipe_ruang, tarif_sewa
		FROM ruang
		WHERE id_ruang = ${idRuang} AND aktif = TRUE
		LIMIT 1
	`;
	if (!room) {
		throw createHttpError(400, 'Ruang sewa tidak ditemukan.');
	}
	if (Number(room.lantai) === 2 || room.tipe_ruang === 'dosen') {
		throw createHttpError(400, 'Seluruh ruangan di Lantai 2 merupakan ruang dosen dan tidak dapat disewa.');
	}
	if (!isRoomRentable(room)) {
		throw createHttpError(400, `Ruang ${room.kode_ruang} tidak tersedia untuk penyewaan acara.`);
	}
	const parsedCount = parsePositiveInt(jumlah_peserta);
	if (!parsedCount) {
		throw createHttpError(400, 'Estimasi peserta acara minimal 1 orang.');
	}
	if (parsedCount > Number(room.kapasitas)) {
		throw createHttpError(
			400,
			`Estimasi peserta (${parsedCount}) melebihi kapasitas ${room.kode_ruang} (${room.kapasitas} kursi).`
		);
	}

	const nominal = Number(room.tarif_sewa) > 0 ? Number(room.tarif_sewa) : 250000;
	const kode_invoice = `INV-AX-${Date.now().toString(36).toUpperCase()}-${randomBytes(2).toString('hex').toUpperCase()}`;

	const invoice = await sql.begin(async (tx) => {
		const q = /** @type {typeof sql} */ (/** @type {unknown} */ (tx));
		const [booking] = await q`
			INSERT INTO peminjaman (
				id_ruang,
				id_pemohon,
				jenis,
				status,
				rentang_waktu,
				jumlah_mahasiswa,
				catatan
			)
			VALUES (
				${idRuang},
				${id_penyewa},
				'tambahan',
				'menunggu_tu',
				tstzrange(${waktu_mulai}::timestamptz, ${waktu_selesai}::timestamptz, '[)'),
				${parsedCount},
				${`Sewa kegiatan: ${cleanEvent} (${kode_invoice})`}
			)
			RETURNING id_peminjaman
		`;

		const [created] = await q`
			INSERT INTO transaksi_sewa (
				kode_invoice, id_peminjaman, id_ruang, id_penyewa,
				nama_acara, nominal, metode_bayar, status_bayar
			)
			VALUES (
				${kode_invoice}, ${booking.id_peminjaman}, ${idRuang}, ${id_penyewa},
				${cleanEvent}, ${nominal}, ${cleanMethod}, 'menunggu'
			)
			RETURNING id_transaksi, kode_invoice, nominal, metode_bayar
		`;

		return created;
	});

	return invoice;
}

/**
 * Simulate payment settlement callback from Midtrans/Xendit Sandbox atomically
 * so concurrent callbacks never award duplicate XP or leave partial state.
 * @param {{ kode_invoice: string, id_pengguna: number, peran: string }} input
 */
export async function bayarInvoiceSandbox({ kode_invoice, id_pengguna, peran }) {
	const isFacilityAdmin = isFacilityAdminRole(peran);
	const cleanInvoice = String(kode_invoice ?? '').trim();
	if (!cleanInvoice) {
		throw createHttpError(400, 'Kode tagihan tidak valid.');
	}

	return await sql.begin(async (tx) => {
		const q = /** @type {typeof sql} */ (/** @type {unknown} */ (tx));
		const [inv] = await q`
			SELECT id_transaksi, id_peminjaman, id_penyewa, status_bayar
			FROM transaksi_sewa
			WHERE kode_invoice = ${cleanInvoice}
			LIMIT 1
			FOR UPDATE
		`;
		if (!inv) {
			throw createHttpError(404, 'Invoice tidak ditemukan.');
		}
		if (!isFacilityAdmin && inv.id_penyewa !== id_pengguna) {
			throw createHttpError(403, 'Anda tidak berhak memproses invoice ini.');
		}
		if (inv.status_bayar === 'lunas') {
			return inv;
		}
		if (inv.status_bayar === 'dibatalkan') {
			throw createHttpError(400, 'Invoice yang telah dibatalkan tidak dapat dilunasi.');
		}

		const [settled] = await q`
			UPDATE transaksi_sewa
			SET status_bayar = 'lunas', dibayar_pada = now()
			WHERE id_transaksi = ${inv.id_transaksi}
			  AND status_bayar <> 'lunas'
			RETURNING id_transaksi, id_peminjaman, id_penyewa, status_bayar
		`;
		if (!settled) {
			return inv;
		}

		if (settled.id_peminjaman) {
			await q`
				UPDATE peminjaman
				SET status = 'disetujui'
				WHERE id_peminjaman = ${settled.id_peminjaman}
			`;
		}

		await tambahXp(settled.id_penyewa, `Pelunasan sewa ruang (${cleanInvoice})`, 30, q);
		return settled;
	});
}

/**
 * @param {{ id_pengguna: number, avatar_config: unknown }} input
 */
export async function simpanAvatarPengguna({ id_pengguna, avatar_config }) {
	const sanitized = sanitizeAvatarConfig(avatar_config);
	await sql`
		UPDATE pengguna
		SET avatar_config = ${sql.json(/** @type {any} */ (sanitized))}
		WHERE id_pengguna = ${id_pengguna}
	`;
	return sanitized;
}

/**
 * @param {number} id_ulasan
 */
export async function selesaikanTiketPerbaikan(id_ulasan) {
	const id = parsePositiveInt(id_ulasan);
	if (!id) {
		throw createHttpError(400, 'ID tiket perbaikan tidak valid.');
	}

	const [row] = await sql`
		UPDATE ulasan_fasilitas
		SET status_tiket = 'selesai'
		WHERE id_ulasan = ${id}
		  AND tiket_perbaikan = TRUE
		RETURNING id_ulasan, status_tiket
	`;
	return row ?? null;
}
