import { getDaftarPeminjaman, getDaftarRuang } from '#lib/server/booking.js';

export async function load() {
	try {
		const [ruang, peminjaman] = await Promise.all([
			getDaftarRuang(),
			getDaftarPeminjaman()
		]);

		return {
			ruang,
			peminjaman,
			dbError: ''
		};
	} catch (err) {
		console.error('Gagal memuat data beranda:', err);
		return {
			ruang: [],
			peminjaman: [],
			dbError: 'Tidak dapat terhubung ke database Neon. Periksa koneksi DATABASE_URL.'
		};
	}
}
