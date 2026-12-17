import { fail } from '@sveltejs/kit';
import { canDosenMonitorBooking, canStudentBookKelas } from '#lib/prodi.js';
import { isFacilityAdminRole, isManagerRole } from '#lib/roles.js';
import {
	buatPeminjaman,
	getDaftarKelas,
	getDaftarMahasiswaDanPj,
	getDaftarPeminjaman,
	getDaftarRuang,
	hapusPeminjaman,
	ubahPeranMahasiswaKePj,
	ubahStatusPeminjaman
} from '#lib/server/booking.js';
import {
	bayarInvoiceSandbox,
	buatSewaSandbox,
	getInvoicesAndTickets,
	selesaikanTiketPerbaikan
} from '#lib/server/lyfeeax.js';
import { buildWibRange, parsePositiveInt } from '#lib/server/validators.js';

export async function load({ locals }) {
	const isManager = isManagerRole(locals.user?.peran);
	try {
		const [ruang, kelas, peminjaman, { invoices, tickets }, studentAccounts] = await Promise.all([
			getDaftarRuang(),
			getDaftarKelas(),
			getDaftarPeminjaman(),
			getInvoicesAndTickets(locals.user?.id_pengguna ?? null, locals.user?.peran ?? null),
			isManager ? getDaftarMahasiswaDanPj() : Promise.resolve([])
		]);

		const user = locals.user;
		const filteredKelas =
			user && (user.peran === 'mahasiswa' || user.peran === 'pj')
				? kelas.filter((k) => canStudentBookKelas(user, k))
				: kelas;

		const filteredPeminjaman =
			user?.peran === 'dosen'
				? peminjaman.filter((p) => canDosenMonitorBooking(user, p))
				: peminjaman;

		return {
			ruang,
			kelas: filteredKelas,
			peminjaman: filteredPeminjaman,
			invoices,
			tickets,
			studentAccounts,
			dbError: ''
		};
	} catch (err) {
		console.error('Gagal memuat data jadwal dan sewa LyfeeAX:', err);
		return {
			ruang: [],
			kelas: [],
			peminjaman: [],
			invoices: [],
			tickets: [],
			studentAccounts: [],
			dbError: 'Tidak dapat memuat jadwal dan data ruangan saat ini. Silakan coba beberapa saat lagi.'
		};
	}
}

export const actions = {
	create: async ({ request, locals }) => {
		if (!locals.user) {
			return fail(401, {
				error: 'Silakan masuk akun terlebih dahulu untuk mengajukan peminjaman ruang kelas.'
			});
		}

		const formData = await request.formData();
		const id_ruang = parsePositiveInt(formData.get('id_ruang'));
		const id_kelas_raw = String(formData.get('id_kelas') ?? '').trim();
		const id_kelas = id_kelas_raw ? parsePositiveInt(id_kelas_raw) : null;
		const jenis = String(formData.get('jenis') ?? 'tambahan');
		const tanggal = String(formData.get('tanggal') ?? '').trim();
		const jam_mulai = String(formData.get('jam_mulai') ?? '').trim();
		const jam_selesai = String(formData.get('jam_selesai') ?? '').trim();
		const jumlah_raw = String(formData.get('jumlah_mahasiswa') ?? '').trim();
		const jumlah_mahasiswa = jumlah_raw ? Number(jumlah_raw) : null;
		const catatan = String(formData.get('catatan') ?? '').trim();

		if (!id_ruang || !tanggal || !jam_mulai || !jam_selesai || !catatan) {
			return fail(400, { error: 'Lengkapi ruang, tanggal, jam mulai, jam selesai, dan keperluan.' });
		}
		if (id_kelas_raw && !id_kelas) {
			return fail(400, { error: 'Pilihan mata kuliah tidak valid.' });
		}
		if (locals.user.peran === 'pj' && jenis !== 'blokir' && !id_kelas) {
			return fail(400, {
				error: 'Pilih mata kuliah dari kelas dan program studi Anda sendiri.'
			});
		}

		try {
			const { waktu_mulai, waktu_selesai } = buildWibRange(tanggal, jam_mulai, jam_selesai);
			await buatPeminjaman({
				id_ruang,
				id_kelas,
				id_pemohon: locals.user.id_pengguna,
				peran: locals.user.peran,
				jenis,
				waktu_mulai,
				waktu_selesai,
				jumlah_mahasiswa,
				catatan
			});

			return { success: 'Pengajuan peminjaman kelas berhasil dikirim.' };
		} catch (err) {
			const pgErr = /** @type {{ code?: string; statusCode?: number }} */ (err);
			if (pgErr?.code === '23P01') {
				return fail(409, {
					error: 'Jadwal ruangan bentrok dengan kelas lain. Pilih ruang atau jam berbeda.'
				});
			}
			if (pgErr?.statusCode && pgErr.statusCode >= 400 && pgErr.statusCode < 500 && err instanceof Error) {
				return fail(pgErr.statusCode, { error: err.message });
			}

			console.error('Gagal menyimpan peminjaman:', err);
			return fail(500, { error: 'Gagal menyimpan pengajuan peminjaman.' });
		}
	},

	rentRoom: async ({ request, locals }) => {
		if (!locals.user) {
			return fail(401, {
				error: 'Silakan masuk akun terlebih dahulu untuk menyewa Auditorium atau ruang kegiatan.'
			});
		}

		const fd = await request.formData();
		const id_ruang = parsePositiveInt(fd.get('id_ruang'));
		const nama_acara = String(fd.get('nama_acara') ?? '').trim();
		const tanggal = String(fd.get('tanggal') ?? '').trim();
		const jam_mulai = String(fd.get('jam_mulai') ?? '').trim();
		const jam_selesai = String(fd.get('jam_selesai') ?? '').trim();
		const jumlah_peserta = Number(fd.get('jumlah_peserta') || 80);
		const metode_bayar = String(fd.get('metode_bayar') ?? 'QRIS');

		if (!id_ruang || !nama_acara || !tanggal || !jam_mulai || !jam_selesai) {
			return fail(400, { error: 'Lengkapi ruang sewa, nama acara, tanggal, dan rentang jam.' });
		}

		try {
			const { waktu_mulai, waktu_selesai } = buildWibRange(tanggal, jam_mulai, jam_selesai);
			const invoice = await buatSewaSandbox({
				id_ruang,
				id_penyewa: locals.user.id_pengguna,
				nama_acara,
				waktu_mulai,
				waktu_selesai,
				jumlah_peserta,
				metode_bayar
			});
			return {
				success: `Tagihan ${invoice.kode_invoice} diterbitkan. Selesaikan pembayaran pada daftar tagihan di sebelah.`
			};
		} catch (err) {
			const pgErr = /** @type {{ code?: string; statusCode?: number }} */ (err);
			if (pgErr?.code === '23P01') {
				return fail(409, {
					error: 'Jadwal sewa bentrok dengan kegiatan lain di ruangan tersebut.'
				});
			}
			if (pgErr?.statusCode && pgErr.statusCode >= 400 && pgErr.statusCode < 500 && err instanceof Error) {
				return fail(pgErr.statusCode, { error: err.message });
			}
			return fail(500, {
				error: err instanceof Error ? err.message : 'Gagal menerbitkan tagihan sewa ruang.'
			});
		}
	},

	paySandbox: async ({ request, locals }) => {
		if (!locals.user) {
			return fail(401, { error: 'Masuk akun diperlukan untuk memproses pembayaran.' });
		}
		const fd = await request.formData();
		const kode_invoice = String(fd.get('kode_invoice') ?? '').trim();
		if (!kode_invoice) {
			return fail(400, { error: 'Kode tagihan tidak valid.' });
		}

		try {
			await bayarInvoiceSandbox({
				kode_invoice,
				id_pengguna: locals.user.id_pengguna,
				peran: locals.user.peran
			});
			return {
				success: `Pembayaran tagihan ${kode_invoice} berhasil dilunasi (+30 XP). Jadwal sewa otomatis disetujui.`
			};
		} catch (err) {
			const pgErr = /** @type {{ code?: string; statusCode?: number }} */ (err);
			if (pgErr?.code === '23P01') {
				return fail(409, {
					error: 'Pembayaran tidak dapat disetujui karena slot waktu telah terpakai jadwal lain.'
				});
			}
			const status =
				pgErr?.statusCode && pgErr.statusCode >= 400 && pgErr.statusCode < 500
					? pgErr.statusCode
					: 400;
			return fail(status, {
				error: err instanceof Error ? err.message : 'Gagal memproses pelunasan tagihan.'
			});
		}
	},

	updateStatus: async ({ request, locals }) => {
		if (!locals.user || !isManagerRole(locals.user.peran)) {
			return fail(403, {
				error: 'Hanya Pengelola (Dosen, Staff TU, atau Superadmin) yang dapat mengubah status persetujuan.'
			});
		}

		const formData = await request.formData();
		const id_peminjaman = parsePositiveInt(formData.get('id_peminjaman'));
		const status = String(formData.get('status') ?? '');

		const statusValid = ['disetujui', 'selesai', 'ditolak', 'dibatalkan'];
		if (!id_peminjaman || !statusValid.includes(status)) {
			return fail(400, { error: 'Data status tidak valid.' });
		}

		try {
			const updated = await ubahStatusPeminjaman(id_peminjaman, status, locals.user);
			if (!updated) {
				return fail(404, { error: `Peminjaman #${id_peminjaman} tidak ditemukan.` });
			}
			return { success: `Status peminjaman #${id_peminjaman} diperbarui menjadi ${status}.` };
		} catch (err) {
			const pgErr = /** @type {{ code?: string; statusCode?: number }} */ (err);
			if (pgErr?.code === '23P01') {
				return fail(409, {
					error: 'Tidak dapat disetujui karena bentrok dengan jadwal aktif lain.'
				});
			}
			if (pgErr?.statusCode && pgErr.statusCode >= 400 && pgErr.statusCode < 500 && err instanceof Error) {
				return fail(pgErr.statusCode, { error: err.message });
			}

			console.error('Gagal mengubah status:', err);
			return fail(500, { error: 'Gagal memperbarui status peminjaman.' });
		}
	},

	delete: async ({ request, locals }) => {
		if (!locals.user || !isManagerRole(locals.user.peran)) {
			return fail(403, {
				error: 'Hanya Pengelola (Dosen, Staff TU, atau Superadmin) yang dapat menghapus arsip peminjaman.'
			});
		}

		const formData = await request.formData();
		const id_peminjaman = parsePositiveInt(formData.get('id_peminjaman'));

		if (!id_peminjaman) {
			return fail(400, { error: 'ID peminjaman tidak ditemukan.' });
		}

		try {
			const deleted = await hapusPeminjaman(id_peminjaman);
			if (!deleted) {
				return fail(404, { error: `Peminjaman #${id_peminjaman} tidak ditemukan.` });
			}
			return { success: `Peminjaman #${id_peminjaman} berhasil dihapus.` };
		} catch (err) {
			console.error('Gagal menghapus peminjaman:', err);
			return fail(500, { error: 'Gagal menghapus data peminjaman.' });
		}
	},

	resolveTicket: async ({ request, locals }) => {
		if (!locals.user || !isFacilityAdminRole(locals.user.peran)) {
			return fail(403, {
				error: 'Hanya Staff TU atau Superadmin yang dapat menutup tiket perbaikan fasilitas.'
			});
		}

		const fd = await request.formData();
		const id_ulasan = parsePositiveInt(fd.get('id_ulasan'));
		if (!id_ulasan) return fail(400, { error: 'ID tiket tidak valid.' });

		const resolved = await selesaikanTiketPerbaikan(id_ulasan);
		if (!resolved) {
			return fail(404, { error: 'Tiket perbaikan tidak ditemukan.' });
		}
		return { success: 'Tiket perbaikan fasilitas ditandai selesai.' };
	},

	setStudentRole: async ({ request, locals }) => {
		if (!locals.user || !isManagerRole(locals.user.peran)) {
			return fail(403, {
				error: 'Hanya Dosen, Staff Tata Usaha, atau Superadmin yang dapat mengubah peran mahasiswa.'
			});
		}

		const fd = await request.formData();
		const id_pengguna = Number(fd.get('id_pengguna'));
		const peran_baru = String(fd.get('peran_baru') ?? '').trim();

		if (!id_pengguna || (peran_baru !== 'pj' && peran_baru !== 'mahasiswa')) {
			return fail(400, { error: 'Data akun atau peran tujuan tidak valid.' });
		}

		try {
			const updated = await ubahPeranMahasiswaKePj({ id_pengguna, peran_baru });
			return {
				success: `Peran ${updated.nama_lengkap} berhasil diubah menjadi ${peran_baru === 'pj' ? 'PJ Kelas' : 'Mahasiswa'}.`
			};
		} catch (err) {
			return fail(400, {
				error: err instanceof Error ? err.message : 'Gagal memperbarui peran mahasiswa.'
			});
		}
	}
};
