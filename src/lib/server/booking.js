import { sql } from './db.js';

export async function getDaftarRuang() {
	return await sql`
		SELECT id_ruang, gedung, kode_ruang, nama_ruang, lantai, kapasitas, fasilitas, aktif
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

/**
 * @param {{
 *   id_ruang: number,
 *   id_kelas: number | null,
 *   id_pemohon: number,
 *   jenis: string,
 *   waktu_mulai: string,
 *   waktu_selesai: string,
 *   jumlah_mahasiswa: number | null,
 *   catatan: string
 * }} data
 */
export async function buatPeminjaman(data) {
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
			${data.id_ruang},
			${data.id_kelas},
			${data.id_pemohon},
			${data.jenis},
			'menunggu_dosen',
			tstzrange(${data.waktu_mulai}::timestamptz, ${data.waktu_selesai}::timestamptz, '[)'),
			${data.jumlah_mahasiswa},
			${data.catatan}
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
	const [row] = await sql`
		UPDATE peminjaman
		SET status = ${status}
		WHERE id_peminjaman = ${id_peminjaman}
		RETURNING id_peminjaman, status
	`;

	return row;
}

/**
 * @param {number} id_peminjaman
 */
export async function hapusPeminjaman(id_peminjaman) {
	const [row] = await sql`
		DELETE FROM peminjaman
		WHERE id_peminjaman = ${id_peminjaman}
		RETURNING id_peminjaman
	`;

	return row;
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
