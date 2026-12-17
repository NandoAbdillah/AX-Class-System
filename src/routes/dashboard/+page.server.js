import { fail, redirect } from '@sveltejs/kit';
import {
	canDosenMonitorBooking,
	resolveDosenMatkulList,
	resolveDosenProdiList
} from '#lib/prodi.js';
import { ALL_ROLES, isFacilityAdminRole, isManagerRole, isSuperadmin } from '#lib/roles.js';
import {
	getDaftarJadwalUniversal,
	getDaftarMahasiswaDanPj,
	getDaftarPeminjaman,
	getKatalogKelasDanMatkul,
	getSemuaPengguna,
	getSemuaRuangAdmin,
	hapusJadwalUniversal,
	hapusPeminjaman,
	hapusPenggunaSuperadmin,
	simpanJadwalUniversal,
	ubahPeranMahasiswaKePj,
	ubahPeranPenggunaSuperadmin,
	ubahStatusBanPengguna,
	ubahStatusPeminjaman,
	updateCakupanDosen,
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

	const isDosen = locals.user.peran === 'dosen';
	const [
		rawPeminjaman,
		snapshot,
		studentAccounts,
		catalog,
		allUsers,
		allRooms,
		universalSchedules
	] = await Promise.all([
		getDaftarPeminjaman(),
		getCampusSnapshot(locals.user.id_pengguna, locals.user.peran),
		getDaftarMahasiswaDanPj(),
		isDosen ? getKatalogKelasDanMatkul() : Promise.resolve({ kelasOptions: [], matkulOptions: [] }),
		superadmin ? getSemuaPengguna() : Promise.resolve([]),
		superadmin ? getSemuaRuangAdmin() : Promise.resolve([]),
		superadmin ? getDaftarJadwalUniversal() : Promise.resolve([])
	]);

	const nonRentalPeminjaman = facilityAdmin
		? rawPeminjaman
		: rawPeminjaman.filter(
				(p) =>
					p.status !== 'menunggu_tu' &&
					!String(p.catatan ?? '').startsWith('Sewa kegiatan:')
			);

	const peminjaman = isDosen
		? nonRentalPeminjaman.filter((p) => canDosenMonitorBooking(locals.user, p))
		: nonRentalPeminjaman;

	return {
		user: locals.user,
		peminjaman,
		invoices: facilityAdmin ? (snapshot.invoices ?? []) : [],
		tickets: facilityAdmin ? (snapshot.tickets ?? []) : [],
		rooms: snapshot.rooms ?? [],
		studentAccounts,
		matkulOptions: catalog.matkulOptions,
		dosenScope: isDosen
			? {
					prodiAjar: resolveDosenProdiList(locals.user),
					matkulAjar: resolveDosenMatkulList(locals.user)
				}
			: null,
		allUsers,
		allRooms,
		universalSchedules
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
			const updated = await ubahStatusPeminjaman(id_peminjaman, status, locals.user);
			if (!updated) {
				return fail(404, { error: `Jadwal #${id_peminjaman} tidak ditemukan.` });
			}
			return { success: `Jadwal #${id_peminjaman} diperbarui menjadi ${status}.` };
		} catch (err) {
			const pgErr = /** @type {{ code?: string; statusCode?: number }} */ (err);
			if (pgErr?.code === '23P01') {
				return fail(409, { error: 'Tidak dapat disetujui karena bentrok dengan jadwal aktif lain.' });
			}
			if (pgErr?.statusCode && pgErr.statusCode >= 400 && pgErr.statusCode < 500 && err instanceof Error) {
				return fail(pgErr.statusCode, { error: err.message });
			}
			console.error('Dashboard updateStatus error:', err);
			return fail(500, { error: 'Gagal memperbarui status peminjaman.' });
		}
	},

	updateDosenScope: async ({ request, locals }) => {
		if (!locals.user || locals.user.peran !== 'dosen') {
			return fail(403, { error: 'Hanya Dosen Pengampu yang dapat mengatur cakupan prodi & matkul.' });
		}

		const fd = await request.formData();
		const prodi_ajar = fd.getAll('prodi_ajar');
		const mode_matkul = String(fd.get('mode_matkul') ?? 'semua');
		const matkul_ajar = mode_matkul === 'semua' ? [] : fd.getAll('matkul_ajar');

		try {
			await updateCakupanDosen(locals.user.id_pengguna, { prodi_ajar, matkul_ajar });
			return {
				success:
					mode_matkul === 'semua'
						? 'Cakupan Dosen diperbarui (mode testing: pantau semua mata kuliah pada prodi terpilih).'
						: 'Cakupan prodi dan mata kuliah Dosen berhasil disimpan.'
			};
		} catch (err) {
			const pgErr = /** @type {{ statusCode?: number }} */ (err);
			const status = pgErr?.statusCode && pgErr.statusCode >= 400 && pgErr.statusCode < 500 ? pgErr.statusCode : 400;
			return fail(status, {
				error: err instanceof Error ? err.message : 'Gagal memperbarui cakupan Dosen.'
			});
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

	toggleBanUser: async ({ request, locals }) => {
		if (!locals.user || !isSuperadmin(locals.user.peran)) {
			return fail(403, { error: 'Hanya Superadmin yang berhak memblokir akun pengguna.' });
		}

		const fd = await request.formData();
		const id_pengguna = Number(fd.get('id_pengguna'));
		const is_banned = String(fd.get('is_banned') ?? '') === 'true';
		const alasan_banned = String(fd.get('alasan_banned') ?? '').trim();

		if (!id_pengguna) {
			return fail(400, { error: 'ID pengguna tidak valid.' });
		}

		try {
			const updated = await ubahStatusBanPengguna({
				id_pengguna,
				is_banned,
				alasan_banned,
				actor_id: locals.user.id_pengguna
			});
			return {
				success: updated.is_banned
					? `Akun ${updated.nama_lengkap} berhasil diblokir.`
					: `Blokir akun ${updated.nama_lengkap} berhasil dibuka.`
			};
		} catch (err) {
			return fail(400, {
				error: err instanceof Error ? err.message : 'Gagal memperbarui status blokir pengguna.'
			});
		}
	},

	deleteUser: async ({ request, locals }) => {
		if (!locals.user || !isSuperadmin(locals.user.peran)) {
			return fail(403, { error: 'Hanya Superadmin yang berhak menghapus akun pengguna.' });
		}

		const fd = await request.formData();
		const id_pengguna = Number(fd.get('id_pengguna'));
		if (!id_pengguna) {
			return fail(400, { error: 'ID pengguna tidak valid.' });
		}

		try {
			const deleted = await hapusPenggunaSuperadmin({
				id_pengguna,
				actor_id: locals.user.id_pengguna
			});
			return { success: `Akun ${deleted.nama_lengkap} (${deleted.email}) berhasil dihapus.` };
		} catch (err) {
			return fail(400, {
				error: err instanceof Error ? err.message : 'Gagal menghapus akun pengguna.'
			});
		}
	},

	updateRoomConfig: async ({ request, locals }) => {
		if (!locals.user || !isSuperadmin(locals.user.peran)) {
			return fail(403, { error: 'Hanya Superadmin yang dapat mengubah konfigurasi ruangan.' });
		}

		const fd = await request.formData();
		const id_ruang = Number(fd.get('id_ruang'));
		const nama_ruang = String(fd.get('nama_ruang') ?? '').trim();
		const lantai = Number(fd.get('lantai'));
		const tipe_ruang = String(fd.get('tipe_ruang') ?? 'kelas').trim();
		const kapasitas = Number(fd.get('kapasitas'));
		const tarif_sewa = Number(fd.get('tarif_sewa'));
		const fasilitasRaw = String(fd.get('fasilitas') ?? '');
		const fasilitas = fasilitasRaw
			.split(',')
			.map((s) => s.trim())
			.filter(Boolean);
		const keterangan_khusus = String(fd.get('keterangan_khusus') ?? '').trim();
		const ramah_difabel = fd.get('ramah_difabel') === 'on';
		const aktif = fd.get('aktif') === 'on';

		if (!id_ruang) {
			return fail(400, { error: 'ID ruang tidak valid.' });
		}

		try {
			const updated = await updateRuangAdmin({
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
			});
			return { success: `Konfigurasi ruang ${updated.kode_ruang} berhasil disimpan.` };
		} catch (err) {
			return fail(400, {
				error: err instanceof Error ? err.message : 'Gagal menyimpan konfigurasi ruang.'
			});
		}
	},

	saveUniversalSchedule: async ({ request, locals }) => {
		if (!locals.user || !isSuperadmin(locals.user.peran)) {
			return fail(403, { error: 'Hanya Superadmin yang dapat mengatur jadwal universal KRS.' });
		}

		const fd = await request.formData();
		const idKelasRaw = String(fd.get('id_kelas') ?? '').trim();
		const id_kelas = idKelasRaw ? Number(idKelasRaw) : null;
		const kode_matkul = String(fd.get('kode_matkul') ?? '').trim();
		const nama_matkul = String(fd.get('nama_matkul') ?? '').trim();
		const nama_kelas = String(fd.get('nama_kelas') ?? '').trim();
		const semester = String(fd.get('semester') ?? '').trim();
		const prodi = String(fd.get('prodi') ?? '').trim();
		const angkatan = Number(fd.get('angkatan'));
		const sks = Number(fd.get('sks') || 3);
		const idRuangRaw = String(fd.get('id_ruang_tetap') ?? '').trim();
		const id_ruang_tetap = idRuangRaw ? Number(idRuangRaw) : null;
		const hari_jadwal = Number(fd.get('hari_jadwal'));
		const jam_mulai = String(fd.get('jam_mulai') ?? '').trim();
		const jam_selesai = String(fd.get('jam_selesai') ?? '').trim();
		const idDosenRaw = String(fd.get('id_dosen') ?? '').trim();
		const id_dosen = idDosenRaw ? Number(idDosenRaw) : null;
		const aktif = fd.get('aktif') === 'on';

		try {
			const saved = await simpanJadwalUniversal({
				id_kelas,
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
			});
			return {
				success: `Jadwal KRS ${saved.kode_matkul} (${saved.nama_kelas}) berhasil disimpan.`
			};
		} catch (err) {
			const pgErr = /** @type {{ code?: string; statusCode?: number }} */ (err);
			if (pgErr?.code === '23505') {
				return fail(409, {
					error: 'Kombinasi mata kuliah, nama kelas, dan semester tersebut sudah ada.'
				});
			}
			return fail(400, {
				error: err instanceof Error ? err.message : 'Gagal menyimpan jadwal universal KRS.'
			});
		}
	},

	deleteUniversalSchedule: async ({ request, locals }) => {
		if (!locals.user || !isSuperadmin(locals.user.peran)) {
			return fail(403, { error: 'Hanya Superadmin yang dapat menghapus jadwal universal KRS.' });
		}

		const fd = await request.formData();
		const id_kelas = Number(fd.get('id_kelas'));
		if (!id_kelas) {
			return fail(400, { error: 'ID jadwal KRS tidak valid.' });
		}

		try {
			const deleted = await hapusJadwalUniversal(id_kelas);
			return { success: `Jadwal KRS ${deleted.kode_matkul} (${deleted.nama_matkul}) dihapus.` };
		} catch (err) {
			return fail(400, {
				error: err instanceof Error ? err.message : 'Gagal menghapus jadwal KRS.'
			});
		}
	}
};
