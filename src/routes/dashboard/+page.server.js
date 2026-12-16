import { fail, redirect } from '@sveltejs/kit';
import { ALL_ROLES, isFacilityAdminRole, isManagerRole, isSuperadmin } from '#lib/roles.js';
import {
	getDaftarMahasiswaDanPj,
	getDaftarPeminjaman,
	getSemuaPengguna,
	getSemuaRuangAdmin,
	hapusPeminjaman,
	ubahPeranMahasiswaKePj,
	ubahPeranPenggunaSuperadmin,
	ubahStatusPeminjaman,
	updateRuangAdmin
} from '#lib/server/booking.js';
import {
	bayarInvoiceSandbox,
	getCampusSnapshot,
	selesaikanTiketPerbaikan
} from '#lib/server/lyfeeax.js';

/** @type {import('./$types').PageServerLoad} */
export async function load({ locals }) {
	if (!locals.user) {
		throw redirect(303, '/login');
	}
	if (!isManagerRole(locals.user.peran)) {
		throw redirect(303, '/studio');
	}

	const superadmin = isSuperadmin(locals.user.peran);
	const facilityAdmin = isFacilityAdminRole(locals.user.peran);

	const [rawPeminjaman, snapshot, studentAccounts, allUsers, allRooms] = await Promise.all([
		getDaftarPeminjaman(),
		getCampusSnapshot(locals.user.id_pengguna, locals.user.peran),
		getDaftarMahasiswaDanPj(),
		superadmin ? getSemuaPengguna() : Promise.resolve([]),
		superadmin ? getSemuaRuangAdmin() : Promise.resolve([])
	]);

	const peminjaman = facilityAdmin
		? rawPeminjaman
		: rawPeminjaman.filter(
				(p) =>
					p.status !== 'menunggu_tu' &&
					!String(p.catatan ?? '').startsWith('Sewa kegiatan:')
			);

	return {
		user: locals.user,
		peminjaman,
		invoices: facilityAdmin ? (snapshot.invoices ?? []) : [],
		tickets: facilityAdmin ? (snapshot.tickets ?? []) : [],
		rooms: snapshot.rooms ?? [],
		studentAccounts,
		allUsers,
		allRooms
	};
}

export const actions = {
	updateStatus: async ({ request, locals }) => {
		if (!locals.user || !isManagerRole(locals.user.peran)) {
			return fail(403, { error: 'Akses ditolak. Hanya pengelola gedung yang diizinkan.' });
		}

		const fd = await request.formData();
		const id_peminjaman = Number(fd.get('id_peminjaman'));
		const status = String(fd.get('status') ?? '');
		const validStatus = ['disetujui', 'selesai', 'ditolak', 'dibatalkan'];

		if (!id_peminjaman || !validStatus.includes(status)) {
			return fail(400, { error: 'Data pembaruan status jadwal tidak valid.' });
		}

		try {
			await ubahStatusPeminjaman(id_peminjaman, status);
			return { success: `Jadwal #${id_peminjaman} diperbarui menjadi ${status}.` };
		} catch (err) {
			const pgErr = /** @type {{ code?: string }} */ (err);
			if (pgErr?.code === '23P01') {
				return fail(409, { error: 'Tidak dapat disetujui karena bentrok dengan jadwal aktif lain.' });
			}
			console.error('Dashboard updateStatus error:', err);
			return fail(500, { error: 'Gagal memperbarui status peminjaman.' });
		}
	},

	deleteBooking: async ({ request, locals }) => {
		if (!locals.user || !isManagerRole(locals.user.peran)) {
			return fail(403, { error: 'Akses ditolak.' });
		}

		const fd = await request.formData();
		const id_peminjaman = Number(fd.get('id_peminjaman'));
		if (!id_peminjaman) {
			return fail(400, { error: 'ID peminjaman tidak ditemukan.' });
		}

		try {
			await hapusPeminjaman(id_peminjaman);
			return { success: `Arsip peminjaman #${id_peminjaman} berhasil dihapus.` };
		} catch (err) {
			console.error('Dashboard deleteBooking error:', err);
			return fail(500, { error: 'Gagal menghapus jadwal peminjaman.' });
		}
	},

	confirmPayment: async ({ request, locals }) => {
		if (!locals.user || !isFacilityAdminRole(locals.user.peran)) {
			return fail(403, {
				error: 'Hanya Staff TU atau Superadmin yang dapat mengelola persewaan ruang dan tiket fasilitas.'
			});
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
			return { success: `Tagihan ${kode_invoice} berhasil dikonfirmasi lunas.` };
		} catch (err) {
			return fail(400, {
				error: err instanceof Error ? err.message : 'Gagal memverifikasi pembayaran sewa.'
			});
		}
	},

	resolveTicket: async ({ request, locals }) => {
		if (!locals.user || !isFacilityAdminRole(locals.user.peran)) {
			return fail(403, {
				error: 'Hanya Staff TU atau Superadmin yang dapat mengelola persewaan ruang dan tiket fasilitas.'
			});
		}

		const fd = await request.formData();
		const id_ulasan = Number(fd.get('id_ulasan'));
		if (!id_ulasan) {
			return fail(400, { error: 'ID tiket fasilitas tidak valid.' });
		}

		try {
			await selesaikanTiketPerbaikan(id_ulasan);
			return { success: `Tiket perbaikan #${id_ulasan} ditandai selesai.` };
		} catch (err) {
			console.error('Dashboard resolveTicket error:', err);
			return fail(500, { error: 'Gagal menutup tiket perbaikan.' });
		}
	},

	setStudentRole: async ({ request, locals }) => {
		if (!locals.user || !isManagerRole(locals.user.peran)) {
			return fail(403, { error: 'Akses ditolak.' });
		}

		const fd = await request.formData();
		const id_pengguna = Number(fd.get('id_pengguna'));
		const peran_baru = String(fd.get('peran_baru') ?? '').trim();

		if (!id_pengguna || (peran_baru !== 'pj' && peran_baru !== 'mahasiswa')) {
			return fail(400, { error: 'Data akun atau peran mahasiswa tidak valid.' });
		}

		try {
			const updated = await ubahPeranMahasiswaKePj({ id_pengguna, peran_baru });
			return {
				success: `Peran ${updated.nama_lengkap} diubah menjadi ${peran_baru === 'pj' ? 'PJ Kelas' : 'Mahasiswa'}.`
			};
		} catch (err) {
			return fail(400, {
				error: err instanceof Error ? err.message : 'Gagal memperbarui peran mahasiswa.'
			});
		}
	},

	setAnyUserRole: async ({ request, locals }) => {
		if (!locals.user || !isSuperadmin(locals.user.peran)) {
			return fail(403, { error: 'Hanya Superadmin yang berhak mengubah seluruh peran pengguna.' });
		}

		const fd = await request.formData();
		const id_pengguna = Number(fd.get('id_pengguna'));
		const peran_baru = String(fd.get('peran_baru') ?? '').trim();

		if (!id_pengguna || !ALL_ROLES.includes(peran_baru)) {
			return fail(400, { error: 'Data pengguna atau peran tujuan tidak valid.' });
		}

		try {
			const updated = await ubahPeranPenggunaSuperadmin({
				id_pengguna,
				peran_baru,
				actor_id: locals.user.id_pengguna
			});
			return { success: `Peran ${updated.nama_lengkap} diperbarui menjadi ${updated.peran}.` };
		} catch (err) {
			return fail(400, {
				error: err instanceof Error ? err.message : 'Gagal mengubah peran pengguna.'
			});
		}
	},

	updateRoomConfig: async ({ request, locals }) => {
		if (!locals.user || !isSuperadmin(locals.user.peran)) {
			return fail(403, { error: 'Hanya Superadmin yang dapat mengubah konfigurasi ruangan.' });
		}

		const fd = await request.formData();
		const id_ruang = Number(fd.get('id_ruang'));
		const kapasitas = Number(fd.get('kapasitas'));
		const tarif_sewa = Number(fd.get('tarif_sewa'));
		const aktif = fd.get('aktif') === 'on';

		if (!id_ruang) {
			return fail(400, { error: 'ID ruang tidak valid.' });
		}

		try {
			const updated = await updateRuangAdmin({ id_ruang, kapasitas, tarif_sewa, aktif });
			return { success: `Konfigurasi ruang ${updated.kode_ruang} berhasil disimpan.` };
		} catch (err) {
			return fail(400, {
				error: err instanceof Error ? err.message : 'Gagal menyimpan konfigurasi ruang.'
			});
		}
	}
};
