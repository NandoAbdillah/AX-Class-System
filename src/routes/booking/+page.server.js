import { fail } from '@sveltejs/kit';
import {
	buatPeminjaman,
	getDaftarKelas,
	getDaftarPeminjaman,
	getDaftarPengguna,
	getDaftarRuang,
	hapusPeminjaman,
	ubahStatusPeminjaman
} from '#lib/server/booking.js';

export async function load() {
	try {
		const [ruang, pengguna, kelas, peminjaman] = await Promise.all([
			getDaftarRuang(),
			getDaftarPengguna(),
			getDaftarKelas(),
			getDaftarPeminjaman()
		]);

		return {
			ruang,
			pengguna,
			kelas,
			peminjaman,
			dbError: ''
		};
	} catch (err) {
		console.error('Gagal memuat data booking:', err);
		return {
			ruang: [],
			pengguna: [],
			kelas: [],
			peminjaman: [],
			dbError: 'Gagal terhubung ke database Neon. Periksa koneksi internet dan DATABASE_URL.'
		};
	}
}

export const actions = {
	create: async ({ request }) => {
		const formData = await request.formData();

		const id_ruang = Number(formData.get('id_ruang'));
		const id_pemohon = Number(formData.get('id_pemohon'));
		const id_kelas_raw = String(formData.get('id_kelas') ?? '').trim();
		const id_kelas = id_kelas_raw ? Number(id_kelas_raw) : null;
		const jenis = String(formData.get('jenis') ?? 'tambahan');
		const tanggal = String(formData.get('tanggal') ?? '').trim();
		const jam_mulai = String(formData.get('jam_mulai') ?? '').trim();
		const jam_selesai = String(formData.get('jam_selesai') ?? '').trim();
		const jumlah_raw = String(formData.get('jumlah_mahasiswa') ?? '').trim();
		const jumlah_mahasiswa = jumlah_raw ? Number(jumlah_raw) : null;
		const catatan = String(formData.get('catatan') ?? '').trim();

		if (!id_ruang || !id_pemohon || !tanggal || !jam_mulai || !jam_selesai || !catatan) {
			return fail(400, { error: 'Lengkapi semua kolom wajib terlebih dahulu.' });
		}

		if (jam_selesai <= jam_mulai) {
			return fail(400, { error: 'Jam selesai harus lebih akhir daripada jam mulai.' });
		}

		const waktu_mulai = `${tanggal} ${jam_mulai}:00+07`;
		const waktu_selesai = `${tanggal} ${jam_selesai}:00+07`;

		try {
			await buatPeminjaman({
				id_ruang,
				id_kelas,
				id_pemohon,
				jenis,
				waktu_mulai,
				waktu_selesai,
				jumlah_mahasiswa,
				catatan
			});

			return { success: 'Pengajuan peminjaman berhasil disimpan ke database Neon.' };
		} catch (err) {
			const pgErr = /** @type {{ code?: string }} */ (err);
			if (pgErr?.code === '23P01') {
				return fail(409, {
					error: 'Jadwal bentrok di database (aturan cegah_bentrok_ruang). Pilih ruang atau jam lain.'
				});
			}

			console.error('Gagal menyimpan peminjaman:', err);
			return fail(500, { error: 'Gagal menyimpan data ke database.' });
		}
	},

	updateStatus: async ({ request }) => {
		const formData = await request.formData();
		const id_peminjaman = Number(formData.get('id_peminjaman'));
		const status = String(formData.get('status') ?? '');

		const statusValid = ['disetujui', 'selesai', 'dibatalkan'];
		if (!id_peminjaman || !statusValid.includes(status)) {
			return fail(400, { error: 'Data status tidak valid.' });
		}

		try {
			await ubahStatusPeminjaman(id_peminjaman, status);
			return { success: `Status peminjaman #${id_peminjaman} diubah menjadi ${status}.` };
		} catch (err) {
			const pgErr = /** @type {{ code?: string }} */ (err);
			if (pgErr?.code === '23P01') {
				return fail(409, { error: 'Tidak bisa disetujui karena bentrok dengan jadwal aktif lain.' });
			}

			console.error('Gagal mengubah status:', err);
			return fail(500, { error: 'Gagal memperbarui status peminjaman.' });
		}
	},

	delete: async ({ request }) => {
		const formData = await request.formData();
		const id_peminjaman = Number(formData.get('id_peminjaman'));

		if (!id_peminjaman) {
			return fail(400, { error: 'ID peminjaman tidak ditemukan.' });
		}

		try {
			await hapusPeminjaman(id_peminjaman);
			return { success: `Peminjaman #${id_peminjaman} berhasil dihapus dari database.` };
		} catch (err) {
			console.error('Gagal menghapus peminjaman:', err);
			return fail(500, { error: 'Gagal menghapus data peminjaman.' });
		}
	}
};
