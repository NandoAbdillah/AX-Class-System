import { randomBytes } from 'node:crypto';
import { sql } from './db.js';
import { isFacilityAdminRole } from '#lib/roles.js';

/**
 * Award XP atomically so leaderboard totals always match riwayat_xp history.
 * @param {number} id_pengguna
 * @param {string} aksi
 * @param {number} poin
 */
export async function tambahXp(id_pengguna, aksi, poin) {
	await sql`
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
 * Load the complete live state of Gedung A10 from PostgreSQL:
 * rooms with live occupancy, active check-in avatars, facility ratings,
 * today's schedules, AX Feed posts, XP leaderboard, rental invoices, and tickets.
 * @param {number | null} [currentUserId]
 * @param {string | null} [currentRole]
 */
export async function getCampusSnapshot(currentUserId = null, currentRole = null) {
	const isFacilityAdmin = isFacilityAdminRole(currentRole);

	const [
		rooms,
		activeCheckins,
		todayBookings,
		reviews,
		feed,
		leaderboard,
		invoices,
		tickets,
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
			: Promise.resolve([]),
		sql`
			SELECT id_kelas, kode_matkul, nama_matkul, nama_kelas
			FROM kelas_matkul
			WHERE aktif = TRUE
			ORDER BY kode_matkul ASC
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

	return {
		rooms: enrichedRooms,
		feed,
		leaderboard,
		topRatedRooms,
		todayBookings,
		invoices,
		tickets,
		kelas: kelasList
	};
}

/**
 * @param {{ id_ruang: number, id_pengguna: number, kode_qr: string, status_pesan: string }} input
 */
export async function checkInRuang({ id_ruang, id_pengguna, kode_qr, status_pesan }) {
	const [room] = await sql`
		SELECT id_ruang, kode_ruang, kunci_qr
		FROM ruang
		WHERE id_ruang = ${id_ruang} AND aktif = TRUE
		LIMIT 1
	`;
	if (!room) {
		throw new Error('Ruang tidak ditemukan.');
	}
	if (kode_qr.trim() !== room.kunci_qr) {
		throw new Error(`Kode QR tidak cocok untuk ${room.kode_ruang}. Gunakan tombol Pindai QR Ruang.`);
	}

	// Ensure one active room presence per user at any moment.
	await sql`
		UPDATE kehadiran_ruang
		SET waktu_keluar = now()
		WHERE id_pengguna = ${id_pengguna} AND waktu_keluar IS NULL
	`;

	const cleanMsg = status_pesan.trim().slice(0, 90) || 'Sedang mengikuti kelas';
	const [checkin] = await sql`
		INSERT INTO kehadiran_ruang (id_ruang, id_pengguna, status_pesan)
		VALUES (${id_ruang}, ${id_pengguna}, ${cleanMsg})
		RETURNING id_kehadiran
	`;

	await tambahXp(id_pengguna, `Check-in QR di ${room.kode_ruang}`, 15);
	return checkin;
}

/**
 * @param {{ id_ruang: number, id_pengguna: number }} input
 */
export async function checkOutRuang({ id_ruang, id_pengguna }) {
	const updated = await sql`
		UPDATE kehadiran_ruang
		SET waktu_keluar = now()
		WHERE id_ruang = ${id_ruang}
		  AND id_pengguna = ${id_pengguna}
		  AND waktu_keluar IS NULL
		RETURNING id_kehadiran
	`;
	if (updated.length === 0) {
		throw new Error('Anda belum check-in di ruangan ini.');
	}
	await tambahXp(id_pengguna, 'Check-out QR tepat waktu', 25);
	return updated[0];
}

/**
 * @param {{ id_pengguna: number, id_ruang: number | null, kategori: string, isi: string }} input
 */
export async function postingFeed({ id_pengguna, id_ruang, kategori, isi }) {
	const allowed = ['info_ruang', 'diskusi', 'showcase', 'cari_tim'];
	const cleanCat = allowed.includes(kategori) ? kategori : 'info_ruang';
	const cleanText = isi.trim().slice(0, 400);
	if (!cleanText) {
		throw new Error('Isi kiriman AX Feed tidak boleh kosong.');
	}

	const [post] = await sql`
		INSERT INTO ax_feed (id_pengguna, id_ruang, kategori, isi)
		VALUES (${id_pengguna}, ${id_ruang}, ${cleanCat}, ${cleanText})
		RETURNING id_post
	`;
	await tambahXp(id_pengguna, 'Berbagi informasi di AX Feed', 10);
	return post;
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
	const cleanRating = Math.min(5, Math.max(1, Math.round(rating)));
	const cleanComment = komentar.trim().slice(0, 400);
	if (!cleanComment) {
		throw new Error('Tuliskan catatan singkat mengenai kondisi fasilitas ruang.');
	}

	// Low ratings automatically trigger an open repair ticket for building managers.
	const needsTicket = cleanRating <= 2 || kondisi_ac === 'rusak' || kondisi_proyektor === 'rusak';
	const ticketState = needsTicket ? 'terbuka' : 'normal';

	const [review] = await sql`
		INSERT INTO ulasan_fasilitas (
			id_ruang, id_pengguna, rating, kondisi_ac, kondisi_proyektor,
			komentar, tiket_perbaikan, status_tiket
		)
		VALUES (
			${id_ruang}, ${id_pengguna}, ${cleanRating}, ${kondisi_ac}, ${kondisi_proyektor},
			${cleanComment}, ${needsTicket}, ${ticketState}
		)
		RETURNING id_ulasan, tiket_perbaikan
	`;
	await tambahXp(id_pengguna, 'Memberi ulasan fasilitas ruang', 20);
	return review;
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
	const startMs = Date.parse(waktu_mulai);
	const endMs = Date.parse(waktu_selesai);
	if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
		throw Object.assign(new Error('Rentang waktu sewa tidak valid.'), { statusCode: 400 });
	}
	if (startMs < Date.now() - 5 * 60 * 1000) {
		throw Object.assign(new Error('Tanggal dan jam mulai acara sudah terlewat.'), { statusCode: 400 });
	}

	const [room] = await sql`
		SELECT id_ruang, kode_ruang, lantai, kapasitas, tipe_ruang, tarif_sewa
		FROM ruang
		WHERE id_ruang = ${id_ruang} AND aktif = TRUE
		LIMIT 1
	`;
	if (!room) {
		throw Object.assign(new Error('Ruang sewa tidak ditemukan.'), { statusCode: 400 });
	}
	if (Number(room.lantai) === 2 || room.tipe_ruang === 'dosen') {
		throw Object.assign(new Error('Seluruh ruangan di Lantai 2 merupakan ruang dosen dan tidak dapat disewa.'), {
			statusCode: 400
		});
	}
	if (room.tipe_ruang === 'fasilitas') {
		throw Object.assign(new Error(`Ruang ${room.kode_ruang} tidak tersedia untuk penyewaan acara.`), {
			statusCode: 400
		});
	}
	if (!Number.isFinite(jumlah_peserta) || jumlah_peserta < 1) {
		throw Object.assign(new Error('Estimasi peserta acara minimal 1 orang.'), { statusCode: 400 });
	}
	if (jumlah_peserta > Number(room.kapasitas)) {
		throw Object.assign(
			new Error(
				`Estimasi peserta (${jumlah_peserta}) melebihi kapasitas ${room.kode_ruang} (${room.kapasitas} kursi).`
			),
			{ statusCode: 400 }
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
				${id_ruang},
				${id_penyewa},
				'tambahan',
				'menunggu_tu',
				tstzrange(${waktu_mulai}::timestamptz, ${waktu_selesai}::timestamptz, '[)'),
				${jumlah_peserta || 40},
				${`Sewa kegiatan: ${nama_acara} (${kode_invoice})`}
			)
			RETURNING id_peminjaman
		`;

		const [created] = await q`
			INSERT INTO transaksi_sewa (
				kode_invoice, id_peminjaman, id_ruang, id_penyewa,
				nama_acara, nominal, metode_bayar, status_bayar
			)
			VALUES (
				${kode_invoice}, ${booking.id_peminjaman}, ${id_ruang}, ${id_penyewa},
				${nama_acara.trim().slice(0, 120)}, ${nominal}, ${metode_bayar}, 'menunggu'
			)
			RETURNING id_transaksi, kode_invoice, nominal, metode_bayar
		`;

		return created;
	});

	return invoice;
}

/**
 * Simulate payment settlement callback from Midtrans/Xendit Sandbox.
 * @param {{ kode_invoice: string, id_pengguna: number, peran: string }} input
 */
export async function bayarInvoiceSandbox({ kode_invoice, id_pengguna, peran }) {
	const isFacilityAdmin = isFacilityAdminRole(peran);
	const [inv] = await sql`
		SELECT id_transaksi, id_peminjaman, id_penyewa, status_bayar
		FROM transaksi_sewa
		WHERE kode_invoice = ${kode_invoice}
		LIMIT 1
	`;
	if (!inv) {
		throw new Error('Invoice tidak ditemukan.');
	}
	if (!isFacilityAdmin && inv.id_penyewa !== id_pengguna) {
		throw new Error('Anda tidak berhak memproses invoice ini.');
	}
	if (inv.status_bayar === 'lunas') {
		return inv;
	}

	await sql`
		UPDATE transaksi_sewa
		SET status_bayar = 'lunas', dibayar_pada = now()
		WHERE id_transaksi = ${inv.id_transaksi}
	`;

	if (inv.id_peminjaman) {
		await sql`
			UPDATE peminjaman
			SET status = 'disetujui'
			WHERE id_peminjaman = ${inv.id_peminjaman}
		`;
	}

	await tambahXp(inv.id_penyewa, `Pelunasan sewa ruang (${kode_invoice})`, 30);
	return inv;
}

/**
 * @param {{ id_pengguna: number, avatar_config: Record<string, unknown> }} input
 */
export async function simpanAvatarPengguna({ id_pengguna, avatar_config }) {
	await sql`
		UPDATE pengguna
		SET avatar_config = ${sql.json(/** @type {any} */ (avatar_config))}
		WHERE id_pengguna = ${id_pengguna}
	`;
}

/**
 * @param {number} id_ulasan
 */
export async function selesaikanTiketPerbaikan(id_ulasan) {
	await sql`
		UPDATE ulasan_fasilitas
		SET status_tiket = 'selesai'
		WHERE id_ulasan = ${id_ulasan}
	`;
}
