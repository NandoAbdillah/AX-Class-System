import { sql } from './db.js';
import { ALL_ROLES, canBookClass, isManagerRole } from '#lib/roles.js';
import { createHttpError, isRoomBookableForClass, parsePositiveInt } from './validators.js';

export async function getDaftarRuang() {
	return await sql`
		SELECT id_ruang, gedung, kode_ruang, nama_ruang, lantai, kapasitas, fasilitas, tipe_ruang, tarif_sewa, aktif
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

export async function getDaftarKelas() {
	return await sql`
		SELECT id_kelas, kode_matkul, nama_matkul, nama_kelas
		FROM kelas_matkul
		WHERE aktif = TRUE
		ORDER BY kode_matkul ASC
	`;
}

export async function getDaftarPeminjaman() {
	return await sql`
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
			p.alasan_penolakan,
			u.nama_lengkap AS nama_pemohon,
			u.peran AS peran_pemohon,
			k.nama_matkul,
			k.nama_kelas
		FROM peminjaman p
		JOIN ruang r ON r.id_ruang = p.id_ruang
		LEFT JOIN pengguna u ON u.id_pengguna = p.id_pemohon
		LEFT JOIN kelas_matkul k ON k.id_kelas = p.id_kelas
		ORDER BY p.id_peminjaman DESC
	`;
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

	if (idKelas !== null) {
		const [kelas] = await sql`
			SELECT id_kelas
			FROM kelas_matkul
			WHERE id_kelas = ${idKelas} AND aktif = TRUE
			LIMIT 1
		`;
		if (!kelas) {
			throw createHttpError(400, 'Mata kuliah yang dipilih tidak ditemukan.');
		}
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
 */
export async function ubahStatusPeminjaman(id_peminjaman, status) {
	const id = parsePositiveInt(id_peminjaman);
	if (!id || !VALID_STATUS_UPDATE.has(status)) {
		throw createHttpError(400, 'Data status peminjaman tidak valid.');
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
		SELECT id_pengguna, email, nama_lengkap, peran, prodi, password_hash
		FROM pengguna
		WHERE lower(email) = lower(${email})
		LIMIT 1
	`;

	return row ?? null;
}

/**
 * @param {{ email: string, nama_lengkap: string, peran: string, prodi: string, password_hash: string }} data
 */
export async function buatPengguna(data) {
	const [row] = await sql`
		INSERT INTO pengguna (email, nama_lengkap, peran, prodi, password_hash)
		VALUES (${data.email}, ${data.nama_lengkap}, ${data.peran}, ${data.prodi}, ${data.password_hash})
		RETURNING id_pengguna, email, nama_lengkap, peran, prodi
	`;

	return row;
}

export async function getDaftarMahasiswaDanPj() {
	return await sql`
		SELECT id_pengguna, email, nama_lengkap, peran, prodi
		FROM pengguna
		WHERE peran IN ('mahasiswa', 'pj')
		ORDER BY CASE WHEN peran = 'pj' THEN 0 ELSE 1 END, nama_lengkap ASC
	`;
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
		SELECT id_pengguna, email, nama_lengkap, peran, prodi, COALESCE(xp, 0) AS xp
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

export async function getSemuaRuangAdmin() {
	return await sql`
		SELECT id_ruang, kode_ruang, nama_ruang, lantai, kapasitas, tipe_ruang, tarif_sewa, aktif, ramah_difabel
		FROM ruang
		ORDER BY lantai ASC, kode_ruang ASC
	`;
}

/**
 * @param {{ id_ruang: number, kapasitas: number, tarif_sewa: number, aktif: boolean }} input
 */
export async function updateRuangAdmin({ id_ruang, kapasitas, tarif_sewa, aktif }) {
	const id = parsePositiveInt(id_ruang);
	if (!id) {
		throw createHttpError(400, 'ID ruang tidak valid.');
	}
	if (!Number.isFinite(kapasitas) || kapasitas < 1 || kapasitas > 1000) {
		throw createHttpError(400, 'Kapasitas ruang harus antara 1 hingga 1000.');
	}
	if (!Number.isFinite(tarif_sewa) || tarif_sewa < 0) {
		throw createHttpError(400, 'Tarif sewa tidak boleh bernilai negatif.');
	}

	const [row] = await sql`
		UPDATE ruang
		SET kapasitas = ${Math.round(kapasitas)},
			tarif_sewa = ${Math.round(tarif_sewa)},
			aktif = ${Boolean(aktif)}
		WHERE id_ruang = ${id}
		RETURNING id_ruang, kode_ruang, nama_ruang, kapasitas, tarif_sewa, aktif
	`;
	if (!row) {
		throw createHttpError(400, 'Ruang tidak ditemukan.');
	}
	return row;
}
