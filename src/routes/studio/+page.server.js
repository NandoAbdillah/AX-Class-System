import { fail } from '@sveltejs/kit';
import { canStudentBookKelas } from '#lib/prodi.js';
import { isFacilityAdminRole } from '#lib/roles.js';
import { buatPeminjaman } from '#lib/server/booking.js';
import {
	bayarInvoiceSandbox,
	buatSewaSandbox,
	checkInRuang,
	checkOutRuang,
	getCampusSnapshot,
	postingFeed,
	selesaikanTiketPerbaikan,
	simpanAvatarPengguna,
	simpanUlasan
} from '#lib/server/lyfeeax.js';
import { buildWibRange, parsePositiveInt } from '#lib/server/validators.js';

/** @type {import('./$types').PageServerLoad} */
export async function load({ locals }) {
	try {
		const snapshot = await getCampusSnapshot(
			locals.user?.id_pengguna ?? null,
			locals.user?.peran ?? null
		);
		const safeRooms = (snapshot.rooms ?? []).map((/** @type {Record<string, any>} */ room) => {
			const { kunci_qr: _qrSecret, ...rest } = room;
			return rest;
		});
		const user = locals.user;
		const filteredKelas =
			user && (user.peran === 'mahasiswa' || user.peran === 'pj')
				? (snapshot.kelas ?? []).filter((k) => canStudentBookKelas(user, k))
				: (snapshot.kelas ?? []);

		return {
			...snapshot,
			kelas: filteredKelas,
			rooms: safeRooms,
			dbError: ''
		};
	} catch (err) {
		console.error('Gagal memuat data Virtual Twin Gedung A10:', err);
		return {
			rooms: [],
			feed: [],
			leaderboard: [],
			topRatedRooms: [],
			todayBookings: [],
			invoices: [],
			tickets: [],
			kelas: [],
			dbError: 'Tidak dapat memuat data Gedung A10 saat ini. Silakan coba beberapa saat lagi.'
		};
	}
}

/**
 * @param {unknown} err
 * @param {string} fallbackMessage
 */
function mapActionError(err, fallbackMessage) {
	const pgErr = /** @type {{ code?: string; statusCode?: number }} */ (err);
	if (pgErr?.code === '23P01') {
		return fail(409, {
			error: 'Jadwal ruangan bentrok dengan kelas atau kegiatan lain. Pilih jam atau ruangan berbeda.'
		});
	}
	if (pgErr?.statusCode && pgErr.statusCode >= 400 && pgErr.statusCode < 500 && err instanceof Error) {
		return fail(pgErr.statusCode, { error: err.message });
	}
	return fail(400, {
		error: err instanceof Error ? err.message : fallbackMessage
	});
}

export const actions = {
	checkin: async ({ request, locals }) => {
		if (!locals.user) {
			return fail(401, { error: 'Silakan masuk akun terlebih dahulu untuk melakukan QR Check-in.' });
		}
		const fd = await request.formData();
		const id_ruang = parsePositiveInt(fd.get('id_ruang'));
		const kode_qr = String(fd.get('kode_qr') ?? '').trim();
		const status_pesan = String(fd.get('status_pesan') ?? '').trim();

		if (!id_ruang || !kode_qr) {
			return fail(400, { error: 'Kode QR ruang wajib diisi.' });
		}

		try {
			await checkInRuang({
				id_ruang,
				id_pengguna: locals.user.id_pengguna,
				kode_qr,
				status_pesan
			});
			return { success: 'Check-in QR berhasil (+15 XP). Avatar Anda kini tampil di dalam ruangan.' };
		} catch (err) {
			return mapActionError(err, 'Gagal melakukan check-in ruang.');
		}
	},

	checkout: async ({ request, locals }) => {
		if (!locals.user) {
			return fail(401, { error: 'Masuk akun diperlukan untuk check-out.' });
		}
		const fd = await request.formData();
		const id_ruang = parsePositiveInt(fd.get('id_ruang'));
		const kode_qr = String(fd.get('kode_qr') ?? '').trim();
		if (!id_ruang || !kode_qr) {
			return fail(400, { error: 'Kode QR check-out ruang wajib diisi atau dipindai dari layar Staff TU.' });
		}

		try {
			await checkOutRuang({ id_ruang, id_pengguna: locals.user.id_pengguna, kode_qr });
			return { success: 'Check-out berhasil (+25 XP). Terima kasih telah menjaga ketertiban ruang.' };
		} catch (err) {
			return mapActionError(err, 'Gagal melakukan check-out.');
		}
	},

	bookClass: async ({ request, locals }) => {
		if (!locals.user) {
			return fail(401, { error: 'Silakan masuk akun untuk mengajukan peminjaman ruang kelas.' });
		}
		const fd = await request.formData();
		const id_ruang = parsePositiveInt(fd.get('id_ruang'));
		const id_kelas_raw = String(fd.get('id_kelas') ?? '').trim();
		const id_kelas = id_kelas_raw ? parsePositiveInt(id_kelas_raw) : null;
		const jenis = String(fd.get('jenis') ?? 'tambahan');
		const tanggal = String(fd.get('tanggal') ?? '').trim();
		const jam_mulai = String(fd.get('jam_mulai') ?? '').trim();
		const jam_selesai = String(fd.get('jam_selesai') ?? '').trim();
		const jumlah_mahasiswa = Number(fd.get('jumlah_mahasiswa') || 35);
		const catatan = String(fd.get('catatan') ?? '').trim();

		if (!id_ruang || !tanggal || !jam_mulai || !jam_selesai || !catatan) {
			return fail(400, { error: 'Lengkapi tanggal, jam mulai, jam selesai, dan keperluan kuliah.' });
		}
		if (id_kelas_raw && !id_kelas) {
			return fail(400, { error: 'Pilihan mata kuliah tidak valid.' });
		}
		if (locals.user.peran === 'pj' && jenis !== 'blokir' && !id_kelas) {
			return fail(400, { error: 'Pilih mata kuliah dari kelas dan program studi Anda sendiri.' });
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
			if (pgErr?.code === '23P01' || (pgErr?.statusCode && pgErr.statusCode < 500)) {
				return mapActionError(err, 'Gagal menyimpan pengajuan peminjaman ruang.');
			}
			console.error('Gagal menyimpan peminjaman dari studio:', err);
			return fail(500, { error: 'Gagal menyimpan pengajuan peminjaman ruang.' });
		}
	},

	rentRoom: async ({ request, locals }) => {
		if (!locals.user) {
			return fail(401, { error: 'Silakan masuk akun untuk menyewa Auditorium atau ruang kegiatan.' });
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
			return fail(400, { error: 'Lengkapi nama acara, tanggal, dan jam sewa ruang.' });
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
				success: `Tagihan ${invoice.kode_invoice} berhasil dibuat. Selesaikan pembayaran di bawah.`,
				createdInvoice: invoice.kode_invoice
			};
		} catch (err) {
			const pgErr = /** @type {{ code?: string; statusCode?: number }} */ (err);
			if (pgErr?.code === '23P01' || (pgErr?.statusCode && pgErr.statusCode < 500)) {
				return mapActionError(err, 'Gagal membuat transaksi sewa ruang.');
			}
			return fail(500, {
				error: err instanceof Error ? err.message : 'Gagal membuat transaksi sewa ruang.'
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
				success: `Pembayaran tagihan ${kode_invoice} LUNAS (+30 XP). Jadwal sewa ruang otomatis disetujui.`
			};
		} catch (err) {
			return mapActionError(err, 'Gagal memproses pembayaran.');
		}
	},

	reviewRoom: async ({ request, locals }) => {
		if (!locals.user) {
			return fail(401, { error: 'Silakan masuk akun untuk memberi ulasan fasilitas.' });
		}
		const fd = await request.formData();
		const id_ruang = parsePositiveInt(fd.get('id_ruang'));
		const rating = Number(fd.get('rating') || 5);
		const kondisi_ac = String(fd.get('kondisi_ac') ?? 'baik');
		const kondisi_proyektor = String(fd.get('kondisi_proyektor') ?? 'baik');
		const komentar = String(fd.get('komentar') ?? '').trim();

		if (!id_ruang) {
			return fail(400, { error: 'ID ruang tidak valid.' });
		}

		try {
			const res = await simpanUlasan({
				id_ruang,
				id_pengguna: locals.user.id_pengguna,
				rating,
				kondisi_ac,
				kondisi_proyektor,
				komentar
			});
			const ticketNote = res.tiket_perbaikan
				? ' Tiket perbaikan fasilitas otomatis dikirim ke Pengelola.'
				: '';
			return { success: `Ulasan fasilitas tersimpan (+20 XP).${ticketNote}` };
		} catch (err) {
			return mapActionError(err, 'Gagal menyimpan ulasan fasilitas.');
		}
	},

	postFeed: async ({ request, locals }) => {
		if (!locals.user) {
			return fail(401, { error: 'Silakan masuk akun untuk mengirim info ke AX Feed.' });
		}
		const fd = await request.formData();
		const id_ruang_raw = String(fd.get('id_ruang') ?? '').trim();
		const id_ruang = id_ruang_raw ? parsePositiveInt(id_ruang_raw) : null;
		const kategori = String(fd.get('kategori') ?? 'info_ruang');
		const isi = String(fd.get('isi') ?? '').trim();

		if (id_ruang_raw && !id_ruang) {
			return fail(400, { error: 'ID ruang pada kiriman tidak valid.' });
		}

		try {
			await postingFeed({
				id_pengguna: locals.user.id_pengguna,
				id_ruang,
				kategori,
				isi
			});
			return { success: 'Kiriman tampil di AX Feed Gedung A10 (+10 XP).' };
		} catch (err) {
			return mapActionError(err, 'Gagal mengirim ke AX Feed.');
		}
	},

	saveAvatar: async ({ request, locals }) => {
		if (!locals.user) {
			return fail(401, { error: 'Masuk akun diperlukan untuk menyimpan avatar.' });
		}
		const fd = await request.formData();
		const raw = String(fd.get('avatar_json') ?? '');
		try {
			const parsed = JSON.parse(raw);
			await simpanAvatarPengguna({
				id_pengguna: locals.user.id_pengguna,
				avatar_config: parsed
			});
			return { success: 'Avatar karakter berhasil diperbarui.' };
		} catch (err) {
			return mapActionError(err, 'Format konfigurasi avatar tidak valid.');
		}
	},

	resolveTicket: async ({ request, locals }) => {
		if (!locals.user || !isFacilityAdminRole(locals.user.peran)) {
			return fail(403, { error: 'Hanya Staff TU atau Superadmin yang dapat menutup tiket fasilitas.' });
		}
		const fd = await request.formData();
		const id_ulasan = parsePositiveInt(fd.get('id_ulasan'));
		if (!id_ulasan) return fail(400, { error: 'ID tiket tidak valid.' });

		const resolved = await selesaikanTiketPerbaikan(id_ulasan);
		if (!resolved) {
			return fail(404, { error: 'Tiket perbaikan tidak ditemukan.' });
		}
		return { success: 'Tiket perbaikan fasilitas ditandai selesai.' };
	}
};
