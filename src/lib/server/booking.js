import { sql } from './db.js';
import {
	OFFICIAL_PRODI,
	canDosenMonitorBooking,
	canStudentBookKelas,
	normalizeMatkulList,
	normalizeProdi,
	normalizeProdiList
} from '#lib/prodi.js';
import { ALL_ROLES, canBookClass, isManagerRole } from '#lib/roles.js';
import { createHttpError, isRoomBookableForClass, parsePositiveInt } from './validators.js';

export async function getDaftarRuang() {
	return await sql`
		SELECT id_ruang, gedung, kode_ruang, nama_ruang, lantai, kapasitas, fasilitas, tipe_ruang, tarif_sewa, aktif,
		       COALESCE(keterangan_khusus, '') AS keterangan_khusus
		FROM ruang
		WHERE aktif = TRUE
		ORDER BY kode_ruang ASC
	`;
}

export async function getDaftarPengguna() {
	return await sql`
		SELECT id_pengguna, email, nama_lengkap, peran, prodi
		FROM pengguna
		ORDER BY id_pengguna ASC
	`;
}

/** @returns {Promise<Array<Record<string, any>>>} */
export async function getDaftarKelas() {
	const rows = /** @type {Array<Record<string, any>>} */ (
		/** @type {unknown} */ (
			await sql`
				SELECT id_kelas, kode_matkul, nama_matkul, nama_kelas, prodi, id_dosen
				FROM kelas_matkul
				WHERE aktif = TRUE
				ORDER BY prodi ASC, nama_kelas ASC, kode_matkul ASC
			`
		)
	);
	return /** @type {Array<Record<string, any>>} */ (
		rows.map((row) => ({
			...row,
			prodi: normalizeProdi(row.prodi) || row.prodi
		}))
	);
}

export async function getKatalogKelasDanMatkul() {
	const rows = await sql`
		SELECT kode_matkul, nama_matkul, nama_kelas, prodi
		FROM kelas_matkul
		WHERE aktif = TRUE
		ORDER BY prodi ASC, nama_kelas ASC, kode_matkul ASC
	`;

	const kelasMap = new Map();
	const matkulMap = new Map();

	for (const row of rows) {
		const prodi = normalizeProdi(row.prodi) || String(row.prodi ?? '').trim();
		const namaKelas = String(row.nama_kelas ?? '').trim();
		const kodeMatkul = String(row.kode_matkul ?? '').trim().toUpperCase();
		const namaMatkul = String(row.nama_matkul ?? '').trim();

		if (prodi && namaKelas) {
			const kelasKey = `${prodi}::${namaKelas.toLowerCase()}`;
			if (!kelasMap.has(kelasKey)) {
				kelasMap.set(kelasKey, { nama_kelas: namaKelas, prodi });
			}
		}
		if (prodi && kodeMatkul) {
			const matkulKey = `${prodi}::${kodeMatkul}`;
			if (!matkulMap.has(matkulKey)) {
				matkulMap.set(matkulKey, { kode_matkul: kodeMatkul, nama_matkul: namaMatkul, prodi });
			}
		}
	}

	return {
		kelasOptions: Array.from(kelasMap.values()),
		matkulOptions: Array.from(matkulMap.values())
	};
}

/** @returns {Promise<Array<Record<string, any>>>} */
export async function getDaftarPeminjaman() {
	const rows = /** @type {Array<Record<string, any>>} */ (
		/** @type {unknown} */ (
			await sql`
				SELECT
					p.id_peminjaman,
					p.id_ruang,
					p.id_kelas,
					r.kode_ruang,
					r.nama_ruang,
					p.jenis,
					p.status,
					lower(p.rentang_waktu) AS waktu_mulai,
					upper(p.rentang_waktu) AS waktu_selesai,
					p.jumlah_mahasiswa,
					p.catatan,
					p.alasan_penolakan,
					u.nama_lengkap AS nama_pemohon,
					u.peran AS peran_pemohon,
					u.prodi AS prodi_pemohon,
					u.kelas_asal AS kelas_pemohon,
					k.kode_matkul,
					k.nama_matkul,
					k.nama_kelas,
					k.prodi AS prodi_kelas,
					k.id_dosen AS id_dosen_kelas
				FROM peminjaman p
				JOIN ruang r ON r.id_ruang = p.id_ruang
				LEFT JOIN pengguna u ON u.id_pengguna = p.id_pemohon
				LEFT JOIN kelas_matkul k ON k.id_kelas = p.id_kelas
				ORDER BY p.id_peminjaman DESC
			`
		)
	);
	return /** @type {Array<Record<string, any>>} */ (
		rows.map((row) => ({
			...row,
			prodi_pemohon: normalizeProdi(row.prodi_pemohon) || row.prodi_pemohon,
			prodi_kelas: normalizeProdi(row.prodi_kelas) || row.prodi_kelas
		}))
	);
}

/**
 * @param {number} id_peminjaman
 */
export async function getPeminjamanScopeById(id_peminjaman) {
	const [row] = await sql`
		SELECT
			p.id_peminjaman,
			p.id_kelas,
			k.kode_matkul,
			k.prodi AS prodi_kelas,
			u.prodi AS prodi_pemohon
		FROM peminjaman p
		LEFT JOIN kelas_matkul k ON k.id_kelas = p.id_kelas
		LEFT JOIN pengguna u ON u.id_pengguna = p.id_pemohon
		WHERE p.id_peminjaman = ${id_peminjaman}
		LIMIT 1
	`;
	if (!row) return null;
	return {
		...row,
		prodi_kelas: normalizeProdi(row.prodi_kelas) || row.prodi_kelas,
		prodi_pemohon: normalizeProdi(row.prodi_pemohon) || row.prodi_pemohon
	};
}

const VALID_JENIS = new Set(['tambahan', 'reguler', 'pindah', 'blokir']);
const VALID_STATUS_UPDATE = new Set(['disetujui', 'selesai', 'ditolak', 'dibatalkan']);
const PAST_GRACE_MS = 5 * 60 * 1000;

/**
 * @param {{
 *   id_ruang: number,
 *   id_kelas: number | null,
 *   id_pemohon: number,
 *   peran?: string | null,
 *   jenis: string,
 *   waktu_mulai: string,
 *   waktu_selesai: string,
 *   jumlah_mahasiswa: number | null,
 *   catatan: string
 * }} data
 */
export async function buatPeminjaman(data) {
	const idRuang = parsePositiveInt(data.id_ruang);
	if (!idRuang) {
		throw createHttpError(400, 'ID ruang tidak valid.');
	}

	let idKelas = null;
	if (data.id_kelas !== null && data.id_kelas !== undefined && data.id_kelas !== /** @type {any} */ ('')) {
		idKelas = parsePositiveInt(data.id_kelas);
		if (!idKelas) {
			throw createHttpError(400, 'ID mata kuliah tidak valid.');
		}
	}

	if (!VALID_JENIS.has(data.jenis)) {
		throw createHttpError(400, 'Kategori jadwal tidak valid.');
	}
	if (data.jenis === 'blokir') {
		if (!isManagerRole(data.peran)) {
			throw createHttpError(400, 'Hanya pengelola yang dapat memblokir pemeliharaan fasilitas.');
		}
	} else if (!canBookClass(data.peran)) {
		throw createHttpError(
			400,
			'Hanya PJ Kelas yang dapat melakukan booking kelas kuliah. Mahasiswa reguler dapat menggunakan fitur Sewa Ruang.'
		);
	}

	const cleanCatatan = String(data.catatan ?? '').trim().slice(0, 500);
	if (!cleanCatatan) {
		throw createHttpError(400, 'Keperluan peminjaman wajib diisi.');
	}

	const startMs = Date.parse(data.waktu_mulai);
	const endMs = Date.parse(data.waktu_selesai);
	if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
		throw createHttpError(400, 'Rentang waktu peminjaman tidak valid.');
	}
	if (startMs < Date.now() - PAST_GRACE_MS) {
		throw createHttpError(400, 'Tanggal dan jam mulai peminjaman sudah terlewat.');
	}

	const [room] = await sql`
		SELECT id_ruang, kode_ruang, lantai, kapasitas, tipe_ruang
		FROM ruang
		WHERE id_ruang = ${idRuang} AND aktif = TRUE
		LIMIT 1
	`;
	if (!room) {
		throw createHttpError(400, 'Ruang tidak ditemukan atau sedang tidak aktif.');
	}
	if (Number(room.lantai) === 2 || room.tipe_ruang === 'dosen') {
		throw createHttpError(400, 'Seluruh ruangan di Lantai 2 merupakan ruang dosen dan tidak dapat dibooking.');
	}
	if (!isRoomBookableForClass(room) && data.jenis !== 'blokir') {
		throw createHttpError(
			400,
			`Ruang ${room.kode_ruang} merupakan area fasilitas dan tidak dapat dibooking untuk kelas.`
		);
	}

	const [applicant] = await sql`
		SELECT id_pengguna, peran, prodi, kelas_asal
		FROM pengguna
		WHERE id_pengguna = ${data.id_pemohon}
		LIMIT 1
	`;
	const applicantProdi = normalizeProdi(applicant?.prodi);
	const applicantKelas = String(applicant?.kelas_asal ?? '').trim();

	if (idKelas !== null) {
		const [kelas] = await sql`
			SELECT id_kelas, kode_matkul, nama_matkul, nama_kelas, prodi
			FROM kelas_matkul
			WHERE id_kelas = ${idKelas} AND aktif = TRUE
			LIMIT 1
		`;
		if (!kelas) {
			throw createHttpError(400, 'Mata kuliah yang dipilih tidak ditemukan.');
		}
		if (data.jenis !== 'blokir') {
			const kelasProdi = normalizeProdi(kelas.prodi);
			if (!applicantProdi || !kelasProdi || applicantProdi !== kelasProdi) {
				throw createHttpError(
					403,
					`Anda hanya dapat booking mata kuliah dari prodi ${applicantProdi || 'Anda'} sendiri.`
				);
			}
			if (
				applicantKelas &&
				!canStudentBookKelas({ prodi: applicantProdi, kelas_asal: applicantKelas }, kelas)
			) {
				throw createHttpError(
					403,
					`Anda hanya dapat booking untuk kelas ${applicantKelas} Anda sendiri.`
				);
			}
		}
	} else if (data.jenis !== 'blokir' && applicantKelas) {
		throw createHttpError(
			400,
			`Pilih mata kuliah dari kelas ${applicantKelas} Anda sendiri.`
		);
	}

	let jumlahMahasiswa = null;
	if (data.jumlah_mahasiswa !== null && data.jumlah_mahasiswa !== undefined) {
		const parsedCount = parsePositiveInt(data.jumlah_mahasiswa);
		if (!parsedCount) {
			throw createHttpError(400, 'Estimasi peserta minimal 1 orang.');
		}
		if (parsedCount > Number(room.kapasitas)) {
			throw createHttpError(
				400,
				`Estimasi peserta (${parsedCount}) melebihi kapasitas ${room.kode_ruang} (${room.kapasitas} kursi).`
			);
		}
		jumlahMahasiswa = parsedCount;
	}

	const [row] = await sql`
		INSERT INTO peminjaman (
			id_ruang,
			id_kelas,
			id_pemohon,
			jenis,
			status,
			rentang_waktu,
			jumlah_mahasiswa,
			catatan
		)
		VALUES (
			${idRuang},
			${idKelas},
			${data.id_pemohon},
			${data.jenis},
			'menunggu_dosen',
			tstzrange(${data.waktu_mulai}::timestamptz, ${data.waktu_selesai}::timestamptz, '[)'),
			${jumlahMahasiswa},
			${cleanCatatan}
		)
		RETURNING id_peminjaman
	`;

	return row;
}

/**
 * @param {number} id_peminjaman
 * @param {string} status
 * @param {{ peran?: string | null; prodi_ajar?: unknown; matkul_ajar?: unknown } | null} [actorUser]
 */
export async function ubahStatusPeminjaman(id_peminjaman, status, actorUser = null) {
	const id = parsePositiveInt(id_peminjaman);
	if (!id || !VALID_STATUS_UPDATE.has(status)) {
		throw createHttpError(400, 'Data status peminjaman tidak valid.');
	}

	if (actorUser?.peran === 'dosen') {
		const scopeRow = await getPeminjamanScopeById(id);
		if (!scopeRow) return null;
		if (!canDosenMonitorBooking(actorUser, scopeRow)) {
			throw createHttpError(
				403,
				'Booking ini berada di luar prodi atau mata kuliah yang Anda ampu/pantau.'
			);
		}
	}

	const [row] = await sql`
		UPDATE peminjaman
		SET status = ${status}
		WHERE id_peminjaman = ${id}
		RETURNING id_peminjaman, status
	`;

	return row ?? null;
}

/**
 * @param {number} id_peminjaman
 */
export async function hapusPeminjaman(id_peminjaman) {
	const id = parsePositiveInt(id_peminjaman);
	if (!id) {
		throw createHttpError(400, 'ID peminjaman tidak valid.');
	}

	const [row] = await sql`
		DELETE FROM peminjaman
		WHERE id_peminjaman = ${id}
		RETURNING id_peminjaman
	`;

	return row ?? null;
}

/**
 * @param {string} email
 */
export async function cariPenggunaByEmail(email) {
	const [row] = await sql`
		SELECT id_pengguna, email, nama_lengkap, peran, prodi, password_hash,
		       COALESCE(is_banned, FALSE) AS is_banned,
		       COALESCE(alasan_banned, '') AS alasan_banned
		FROM pengguna
		WHERE lower(email) = lower(${email})
		LIMIT 1
	`;

	return row ?? null;
}

/**
 * @param {{
 *   email: string,
 *   nama_lengkap: string,
 *   peran: string,
 *   prodi: string,
 *   password_hash: string,
 *   kelas_asal?: string | null,
 *   prodi_ajar?: string[] | null,
 *   matkul_ajar?: string[] | null
 * }} data
 */
export async function buatPengguna(data) {
	const prodiNormalized = normalizeProdi(data.prodi) || data.prodi;
	const kelasAsal = data.kelas_asal ? String(data.kelas_asal).trim().slice(0, 40) : null;
	const prodiAjar =
		data.peran === 'dosen'
			? normalizeProdiList(data.prodi_ajar).length > 0
				? normalizeProdiList(data.prodi_ajar)
				: [...OFFICIAL_PRODI]
			: null;
	const matkulAjar =
		data.peran === 'dosen' && normalizeMatkulList(data.matkul_ajar).length > 0
			? normalizeMatkulList(data.matkul_ajar)
			: null;

	const [row] = await sql`
		INSERT INTO pengguna (
			email, nama_lengkap, peran, prodi, kelas_asal, prodi_ajar, matkul_ajar, password_hash
		)
		VALUES (
			${data.email},
			${data.nama_lengkap},
			${data.peran},
			${prodiNormalized},
			${kelasAsal},
			${prodiAjar},
			${matkulAjar},
			${data.password_hash}
		)
		RETURNING id_pengguna, email, nama_lengkap, peran, prodi, kelas_asal, prodi_ajar, matkul_ajar
	`;

	return row;
}

/**
 * Update a student/PJ's 1 official prodi and their class (`kelas_asal`).
 * @param {number} id_pengguna
 * @param {{ prodi: string; kelas_asal?: string | null }} input
 */
export async function updateAkademikPengguna(id_pengguna, { prodi, kelas_asal = null }) {
	const id = parsePositiveInt(id_pengguna);
	const cleanProdi = normalizeProdi(prodi);
	if (!id || !cleanProdi) {
		throw createHttpError(400, 'Pilih salah satu dari 3 program studi resmi (TI, SI, atau PTI).');
	}

	let cleanKelas = kelas_asal ? String(kelas_asal).trim().slice(0, 40) : null;
	if (cleanKelas) {
		const validKelasRows = await sql`
			SELECT nama_kelas, prodi
			FROM kelas_matkul
			WHERE aktif = TRUE
			  AND lower(trim(nama_kelas)) = lower(${cleanKelas})
			LIMIT 5
		`;
		const matched = validKelasRows.find((r) => normalizeProdi(r.prodi) === cleanProdi);
		if (!matched) {
			throw createHttpError(400, `Kelas ${cleanKelas} tidak terdaftar di prodi ${cleanProdi}.`);
		}
		cleanKelas = String(matched.nama_kelas).trim();
	}

	const [row] = await sql`
		UPDATE pengguna
		SET prodi = ${cleanProdi},
		    kelas_asal = ${cleanKelas}
		WHERE id_pengguna = ${id}
		RETURNING id_pengguna, prodi, kelas_asal
	`;
	return row ?? null;
}

/**
 * Update a Dosen's taught prodi (1 to 3) and monitored courses (`kode_matkul`, empty = all).
 * @param {number} id_pengguna
 * @param {{ prodi_ajar: unknown; matkul_ajar?: unknown }} input
 */
export async function updateCakupanDosen(id_pengguna, { prodi_ajar, matkul_ajar = [] }) {
	const id = parsePositiveInt(id_pengguna);
	const cleanProdiList = normalizeProdiList(prodi_ajar);
	if (!id || cleanProdiList.length === 0) {
		throw createHttpError(400, 'Dosen wajib memilih minimal 1 program studi yang diajar.');
	}

	const requestedMatkul = normalizeMatkulList(matkul_ajar);
	/** @type {string[] | null} */
	let cleanMatkulList = null;

	if (requestedMatkul.length > 0) {
		const catalogRows = await sql`
			SELECT DISTINCT kode_matkul, prodi
			FROM kelas_matkul
			WHERE aktif = TRUE
		`;
		const allowedSet = new Set(
			catalogRows
				.filter((r) => cleanProdiList.includes(normalizeProdi(r.prodi)))
				.map((r) => String(r.kode_matkul).trim().toUpperCase())
		);
		const filtered = requestedMatkul.filter((code) => allowedSet.has(code));
		cleanMatkulList = filtered.length > 0 ? filtered : null;
	}

	const [row] = await sql`
		UPDATE pengguna
		SET prodi = ${cleanProdiList[0]},
		    prodi_ajar = ${cleanProdiList},
		    matkul_ajar = ${cleanMatkulList}
		WHERE id_pengguna = ${id}
		  AND peran = 'dosen'
		RETURNING id_pengguna, prodi, prodi_ajar, matkul_ajar
	`;
	return row ?? null;
}

/** @returns {Promise<Array<Record<string, any>>>} */
export async function getDaftarMahasiswaDanPj() {
	const rows = /** @type {Array<Record<string, any>>} */ (
		/** @type {unknown} */ (
			await sql`
				SELECT id_pengguna, email, nama_lengkap, peran, prodi, kelas_asal
				FROM pengguna
				WHERE peran IN ('mahasiswa', 'pj')
				ORDER BY CASE WHEN peran = 'pj' THEN 0 ELSE 1 END, nama_lengkap ASC
			`
		)
	);
	return /** @type {Array<Record<string, any>>} */ (
		rows.map((row) => ({
			...row,
			prodi: normalizeProdi(row.prodi) || row.prodi
		}))
	);
}

/**
 * @param {{ id_pengguna: number, peran_baru: 'mahasiswa' | 'pj' }} input
 */
export async function ubahPeranMahasiswaKePj({ id_pengguna, peran_baru }) {
	const id = parsePositiveInt(id_pengguna);
	if (!id || (peran_baru !== 'mahasiswa' && peran_baru !== 'pj')) {
		throw createHttpError(400, 'Peran tujuan hanya dapat diubah antara Mahasiswa atau PJ Kelas.');
	}

	const [row] = await sql`
		UPDATE pengguna
		SET peran = ${peran_baru}
		WHERE id_pengguna = ${id}
		  AND peran IN ('mahasiswa', 'pj')
		RETURNING id_pengguna, email, nama_lengkap, peran
	`;

	if (!row) {
		throw createHttpError(400, 'Akun mahasiswa tidak ditemukan atau bukan termasuk peran mahasiswa/PJ.');
	}

	return row;
}

export async function getSemuaPengguna() {
	return await sql`
		SELECT id_pengguna, email, nama_lengkap, peran, prodi,
		       COALESCE(xp, 0) AS xp,
		       COALESCE(is_banned, FALSE) AS is_banned,
		       COALESCE(alasan_banned, '') AS alasan_banned
		FROM pengguna
		ORDER BY
			CASE peran
				WHEN 'superadmin' THEN 0
				WHEN 'admin' THEN 1
				WHEN 'dosen' THEN 2
				WHEN 'pj' THEN 3
				ELSE 4
			END,
			nama_lengkap ASC
	`;
}

/**
 * @param {{ id_pengguna: number, peran_baru: string, actor_id: number }} input
 */
export async function ubahPeranPenggunaSuperadmin({ id_pengguna, peran_baru, actor_id }) {
	const id = parsePositiveInt(id_pengguna);
	if (!id || !ALL_ROLES.includes(peran_baru)) {
		throw createHttpError(400, 'Peran tujuan tidak valid.');
	}
	if (id === actor_id && peran_baru !== 'superadmin') {
		throw createHttpError(400, 'Superadmin tidak dapat menurunkan perannya sendiri.');
	}

	const [row] = await sql`
		UPDATE pengguna
		SET peran = ${peran_baru}
		WHERE id_pengguna = ${id}
		RETURNING id_pengguna, email, nama_lengkap, peran
	`;
	if (!row) {
		throw createHttpError(400, 'Akun pengguna tidak ditemukan.');
	}
	return row;
}

/**
 * @param {{ id_pengguna: number, is_banned: boolean, alasan_banned?: string, actor_id: number }} input
 */
export async function ubahStatusBanPengguna({ id_pengguna, is_banned, alasan_banned = '', actor_id }) {
	if (id_pengguna === actor_id) {
		throw createHttpError(400, 'Anda tidak dapat memblokir akun Anda sendiri.');
	}

	const [target] = await sql`
		SELECT id_pengguna, peran, nama_lengkap
		FROM pengguna
		WHERE id_pengguna = ${id_pengguna}
		LIMIT 1
	`;
	if (!target) {
		throw createHttpError(400, 'Akun pengguna tidak ditemukan.');
	}
	if (target.peran === 'superadmin') {
		throw createHttpError(400, 'Akun Superadmin tidak dapat diblokir.');
	}

	const cleanReason = String(alasan_banned ?? '').trim().slice(0, 200);
	const [updated] = await sql`
		UPDATE pengguna
		SET is_banned = ${Boolean(is_banned)},
			alasan_banned = ${is_banned ? cleanReason : ''}
		WHERE id_pengguna = ${id_pengguna}
		RETURNING id_pengguna, nama_lengkap, email, is_banned
	`;

	if (is_banned) {
		await sql`
			DELETE FROM sesi_login
			WHERE id_pengguna = ${id_pengguna}
		`;
	}

	return updated;
}

/**
 * @param {{ id_pengguna: number, actor_id: number }} input
 */
export async function hapusPenggunaSuperadmin({ id_pengguna, actor_id }) {
	if (id_pengguna === actor_id) {
		throw createHttpError(400, 'Anda tidak dapat menghapus akun Anda sendiri.');
	}

	const [target] = await sql`
		SELECT id_pengguna, peran, nama_lengkap, email
		FROM pengguna
		WHERE id_pengguna = ${id_pengguna}
		LIMIT 1
	`;
	if (!target) {
		throw createHttpError(400, 'Akun pengguna tidak ditemukan.');
	}
	if (target.peran === 'superadmin') {
		throw createHttpError(400, 'Akun Superadmin tidak dapat dihapus.');
	}

	const deleted = await sql.begin(async (tx) => {
		const q = /** @type {typeof sql} */ (/** @type {unknown} */ (tx));
		await q`DELETE FROM persetujuan WHERE id_penyetuju = ${id_pengguna}`;
		await q`UPDATE kelas_matkul SET id_dosen = NULL WHERE id_dosen = ${id_pengguna}`;
		const [row] = await q`
			DELETE FROM pengguna
			WHERE id_pengguna = ${id_pengguna}
			RETURNING id_pengguna, nama_lengkap, email
		`;
		return row;
	});

	return deleted;
}

export async function getSemuaRuangAdmin() {
	return await sql`
		SELECT id_ruang, kode_ruang, nama_ruang, lantai, kapasitas, fasilitas,
		       tipe_ruang, tarif_sewa, aktif, ramah_difabel,
		       COALESCE(keterangan_khusus, '') AS keterangan_khusus
		FROM ruang
		ORDER BY lantai ASC, kode_ruang ASC
	`;
}

const VALID_TIPE_RUANG = new Set(['kelas', 'lab', 'auditorium', 'dosen', 'fasilitas']);

/**
 * @param {{
 *   id_ruang: number,
 *   nama_ruang: string,
 *   lantai: number,
 *   tipe_ruang: string,
 *   kapasitas: number,
 *   tarif_sewa: number,
 *   fasilitas: string[],
 *   keterangan_khusus: string,
 *   ramah_difabel: boolean,
 *   aktif: boolean
 * }} input
 */
export async function updateRuangAdmin({
	id_ruang,
	nama_ruang,
	lantai,
	tipe_ruang,
	kapasitas,
	tarif_sewa,
	fasilitas,
	keterangan_khusus,
	ramah_difabel,
	aktif
}) {
	const id = parsePositiveInt(id_ruang);
	if (!id) {
		throw createHttpError(400, 'ID ruang tidak valid.');
	}
	const cleanNama = String(nama_ruang ?? '').trim().slice(0, 100);
	if (!cleanNama) {
		throw createHttpError(400, 'Nama ruang tidak boleh kosong.');
	}
	if (!Number.isFinite(lantai) || lantai < 1 || lantai > 4) {
		throw createHttpError(400, 'Lantai harus bernilai 1 sampai 4.');
	}
	if (!VALID_TIPE_RUANG.has(tipe_ruang)) {
		throw createHttpError(400, 'Tipe ruang tidak valid.');
	}
	if (!Number.isFinite(kapasitas) || kapasitas < 1 || kapasitas > 1000) {
		throw createHttpError(400, 'Kapasitas ruang harus antara 1 hingga 1000.');
	}
	if (!Number.isFinite(tarif_sewa) || tarif_sewa < 0) {
		throw createHttpError(400, 'Tarif sewa tidak boleh bernilai negatif.');
	}

	const cleanFasilitas = (Array.isArray(fasilitas) ? fasilitas : [])
		.map((f) => String(f).trim())
		.filter(Boolean);
	const cleanKeterangan = String(keterangan_khusus ?? '').trim().slice(0, 300);

	const [row] = await sql`
		UPDATE ruang
		SET nama_ruang = ${cleanNama},
			lantai = ${Math.round(lantai)},
			tipe_ruang = ${tipe_ruang},
			kapasitas = ${Math.round(kapasitas)},
			tarif_sewa = ${Math.round(tarif_sewa)},
			fasilitas = ${cleanFasilitas},
			keterangan_khusus = ${cleanKeterangan},
			ramah_difabel = ${Boolean(ramah_difabel)},
			aktif = ${Boolean(aktif)}
		WHERE id_ruang = ${id}
		RETURNING id_ruang, kode_ruang, nama_ruang, kapasitas, tarif_sewa, aktif
	`;
	if (!row) {
		throw createHttpError(400, 'Ruang tidak ditemukan.');
	}
	return row;
}

export async function getDaftarJadwalUniversal() {
	return await sql`
		SELECT
			km.id_kelas,
			km.kode_matkul,
			km.nama_matkul,
			km.nama_kelas,
			km.semester,
			km.prodi,
			COALESCE(km.angkatan, 2025) AS angkatan,
			COALESCE(km.sks, 3) AS sks,
			km.id_ruang_tetap,
			r.kode_ruang,
			r.nama_ruang,
			km.hari_jadwal,
			to_char(km.jam_mulai_tetap, 'HH24:MI') AS jam_mulai,
			to_char(km.jam_selesai_tetap, 'HH24:MI') AS jam_selesai,
			km.id_dosen,
			d.nama_lengkap AS nama_dosen,
			km.aktif
		FROM kelas_matkul km
		LEFT JOIN ruang r ON r.id_ruang = km.id_ruang_tetap
		LEFT JOIN pengguna d ON d.id_pengguna = km.id_dosen
		ORDER BY COALESCE(km.angkatan, 2025) ASC,
		         COALESCE(km.hari_jadwal, 9) ASC,
		         km.jam_mulai_tetap ASC NULLS LAST,
		         km.nama_kelas ASC
	`;
}

/**
 * @param {{
 *   id_kelas?: number | null,
 *   kode_matkul: string,
 *   nama_matkul: string,
 *   nama_kelas: string,
 *   semester: string,
 *   prodi: string,
 *   angkatan: number,
 *   sks: number,
 *   id_ruang_tetap: number | null,
 *   hari_jadwal: number,
 *   jam_mulai: string,
 *   jam_selesai: string,
 *   id_dosen: number | null,
 *   aktif: boolean
 * }} input
 */
export async function simpanJadwalUniversal({
	id_kelas = null,
	kode_matkul,
	nama_matkul,
	nama_kelas,
	semester,
	prodi,
	angkatan,
	sks,
	id_ruang_tetap,
	hari_jadwal,
	jam_mulai,
	jam_selesai,
	id_dosen,
	aktif
}) {
	const cleanKode = String(kode_matkul ?? '').trim().toUpperCase().slice(0, 24);
	const cleanMatkul = String(nama_matkul ?? '').trim().slice(0, 120);
	const cleanKelas = String(nama_kelas ?? '').trim().slice(0, 60);
	const cleanSemester = String(semester ?? '').trim().slice(0, 40);
	const cleanProdi = String(prodi ?? '').trim().slice(0, 80);

	if (!cleanKode || !cleanMatkul || !cleanKelas || !cleanSemester || !cleanProdi) {
		throw createHttpError(400, 'Kode matkul, nama matkul, kelas, semester, dan prodi wajib diisi.');
	}
	if (![2023, 2024, 2025, 2026].includes(Number(angkatan))) {
		throw createHttpError(400, 'Angkatan harus salah satu dari 2023, 2024, 2025, atau 2026.');
	}
	if (!Number.isFinite(sks) || sks < 1 || sks > 6) {
		throw createHttpError(400, 'Jumlah SKS harus antara 1 sampai 6.');
	}
	if (!Number.isFinite(hari_jadwal) || hari_jadwal < 1 || hari_jadwal > 6) {
		throw createHttpError(400, 'Hari kuliah harus antara Senin (1) sampai Sabtu (6).');
	}
	if (!jam_mulai || !jam_selesai || jam_selesai <= jam_mulai) {
		throw createHttpError(400, 'Jam selesai harus lebih akhir daripada jam mulai.');
	}

	if (id_ruang_tetap && aktif) {
		const [bentrok] = await sql`
			SELECT km.kode_matkul, km.nama_kelas, r.kode_ruang
			FROM kelas_matkul km
			JOIN ruang r ON r.id_ruang = km.id_ruang_tetap
			WHERE km.aktif = TRUE
			  AND km.id_ruang_tetap = ${id_ruang_tetap}
			  AND km.hari_jadwal = ${hari_jadwal}
			  AND km.semester = ${cleanSemester}
			  AND km.jam_mulai_tetap < ${jam_selesai}::time
			  AND km.jam_selesai_tetap > ${jam_mulai}::time
			  AND (${id_kelas ? Number(id_kelas) : 0} = 0 OR km.id_kelas <> ${Number(id_kelas || 0)})
			LIMIT 1
		`;
		if (bentrok) {
			throw createHttpError(400, 
				`Bentrok jadwal di ruang ${bentrok.kode_ruang} dengan ${bentrok.kode_matkul} (${bentrok.nama_kelas}).`
			);
		}
	}

	if (id_kelas) {
		const [row] = await sql`
			UPDATE kelas_matkul
			SET kode_matkul = ${cleanKode},
				nama_matkul = ${cleanMatkul},
				nama_kelas = ${cleanKelas},
				semester = ${cleanSemester},
				prodi = ${cleanProdi},
				angkatan = ${Math.round(angkatan)},
				sks = ${Math.round(sks)},
				id_ruang_tetap = ${id_ruang_tetap || null},
				hari_jadwal = ${Math.round(hari_jadwal)},
				jam_mulai_tetap = ${jam_mulai}::time,
				jam_selesai_tetap = ${jam_selesai}::time,
				id_dosen = ${id_dosen || null},
				aktif = ${Boolean(aktif)}
			WHERE id_kelas = ${id_kelas}
			RETURNING id_kelas, kode_matkul, nama_matkul, nama_kelas
		`;
		if (!row) {
			throw createHttpError(400, 'Jadwal mata kuliah tidak ditemukan.');
		}
		return row;
	}

	const [row] = await sql`
		INSERT INTO kelas_matkul (
			kode_matkul, nama_matkul, nama_kelas, semester, prodi,
			angkatan, sks, id_ruang_tetap, hari_jadwal, jam_mulai_tetap, jam_selesai_tetap,
			id_dosen, aktif
		)
		VALUES (
			${cleanKode}, ${cleanMatkul}, ${cleanKelas}, ${cleanSemester}, ${cleanProdi},
			${Math.round(angkatan)}, ${Math.round(sks)}, ${id_ruang_tetap || null},
			${Math.round(hari_jadwal)}, ${jam_mulai}::time, ${jam_selesai}::time,
			${id_dosen || null}, ${Boolean(aktif)}
		)
		RETURNING id_kelas, kode_matkul, nama_matkul, nama_kelas
	`;
	return row;
}

/**
 * @param {number} id_kelas
 */
export async function hapusJadwalUniversal(id_kelas) {
	const [row] = await sql`
		DELETE FROM kelas_matkul
		WHERE id_kelas = ${id_kelas}
		RETURNING id_kelas, kode_matkul, nama_matkul
	`;
	if (!row) {
		throw createHttpError(400, 'Jadwal mata kuliah tidak ditemukan.');
	}
	return row;
}
