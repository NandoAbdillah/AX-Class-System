import { dashboardLabelForRole, isManagerRole } from '#lib/roles.js';

export type WalkthroughPageKey = 'home' | 'studio' | 'booking' | 'dashboard' | 'profil';

export interface WalkthroughStep {
	id: string;
	selector: string;
	title: string;
	description: string;
}

export interface WalkthroughUser {
	nama_lengkap?: string;
	peran?: string;
}

export function getWalkthroughPageKey(pathname: string): WalkthroughPageKey | null {
	if (pathname === '/') return 'home';
	if (pathname.startsWith('/studio')) return 'studio';
	if (pathname.startsWith('/booking')) return 'booking';
	if (pathname.startsWith('/dashboard')) return 'dashboard';
	if (pathname.startsWith('/profil')) return 'profil';
	return null;
}

function getBookingDescription(peran?: string): string {
	switch (peran) {
		case 'pj':
			return 'Ajukan booking kelas kuliah tanpa bentrok jadwal, pantau status persetujuan Dosen/TU, check-in QR, atau sewa ruang acara.';
		case 'mahasiswa':
			return 'Lihat jadwal ruang seluruh lantai, lakukan check-in kelas, dan ajukan sewa ruang untuk kegiatan atau acara. Booking kelas khusus PJ Kelas.';
		case 'dosen':
		case 'admin':
		case 'superadmin':
			return 'Pantau jadwal seluruh ruang Gedung A10, riwayat peminjaman kelas, serta ketersediaan ruang per tanggal dan jam.';
		default:
			return 'Lihat jadwal kuliah, status ruangan, dan layanan sewa ruang Gedung A10 Teknik Informatika UNESA.';
	}
}

function getBookingModeDescription(peran?: string): string {
	if (peran === 'pj') {
		return 'Pilih Booking Kelas untuk kelas pengganti atau tambahan, dan pilih Sewa Ruang untuk acara berbayar.';
	}
	if (peran === 'mahasiswa') {
		return 'Sebagai mahasiswa, gunakan mode Sewa Ruang untuk mengajukan peminjaman ruangan kegiatan atau acara.';
	}
	return 'Pilih jenis pengajuan ruang sesuai peran akun Anda.';
}

function getDashboardTabDescription(peran?: string): string {
	switch (peran) {
		case 'dosen':
			return 'Gunakan tab ini untuk berpindah antara daftar persetujuan kelas dan pengelolaan status PJ Kelas mahasiswa.';
		case 'admin':
			return 'Berpindah antara Persetujuan Jadwal, Sewa & Tiket Fasilitas, serta penetapan PJ Kelas.';
		case 'superadmin':
			return 'Akses tab Pengguna & Role, Manajemen Ruang, Jadwal KRS 2023–2026, Persetujuan, Sewa & Tiket, serta PJ Kelas.';
		default:
			return 'Pilih tab menu pengelolaan di panel ini.';
	}
}

function getDashboardWorkspaceDescription(peran?: string): string {
	switch (peran) {
		case 'dosen':
			return 'Setujui atau tolak pengajuan booking kelas langsung dari daftar, lalu tetapkan PJ Kelas pada mahasiswa yang bertugas.';
		case 'admin':
			return 'Proses peminjaman kelas, verifikasi pembayaran sewa ruang, selesaikan tiket kerusakan fasilitas, dan atur PJ Kelas.';
		case 'superadmin':
			return 'Ubah peran, ban atau hapus akun, perbarui fasilitas dan keterangan khusus ruangan, serta atur jadwal KRS tiap angkatan.';
		default:
			return 'Kelola data operasional Gedung A10 di area kerja ini.';
	}
}

export function getWalkthroughSteps(
	pageKey: WalkthroughPageKey,
	user?: WalkthroughUser | null
): WalkthroughStep[] {
	switch (pageKey) {
		case 'home': {
			const steps: WalkthroughStep[] = [
				{
					id: 'home-studio',
					selector: '[data-tour="studio"]',
					title: 'Peta 3D Gedung A10',
					description:
						'Jelajahi lantai 1 hingga 4 dengan avatar Anda, lalu cek kapasitas, fasilitas, dan status ketersediaan tiap ruangan.'
				},
				{
					id: 'home-booking',
					selector: '[data-tour="booking"]',
					title: 'Jadwal & Sewa',
					description: getBookingDescription(user?.peran)
				}
			];

			if (isManagerRole(user?.peran)) {
				steps.push({
					id: 'home-dashboard',
					selector: '[data-tour="dashboard"]',
					title: dashboardLabelForRole(user?.peran),
					description: getDashboardWorkspaceDescription(user?.peran)
				});
			}

			steps.push(
				{
					id: 'home-avatar',
					selector: '[data-tour="home-avatar"]',
					title: 'Pilih Avatar & Keliling 3D',
					description:
						'Pilih karakter Chibi atau kustomisasi tampilannya, lalu gerakkan avatar menjelajahi peta 3D langsung dari beranda.'
				},
				{
					id: 'home-a11y',
					selector: '[data-tour="a11y"]',
					title: 'Aksesibilitas',
					description:
						'Atur ukuran teks, kontras warna, pembaca layar, dan kenyamanan tampilan sesuai kebutuhan Anda.'
				},
				{
					id: 'home-assistant',
					selector: '[data-tour="assistant"]',
					title: 'Asisten Ruang',
					description:
						'Tanya jadwal kuliah atau cari ruangan kosong dengan cepat menggunakan suara maupun ketik pesan.'
				}
			);

			if (user) {
				steps.push({
					id: 'home-profil',
					selector: '[data-tour="profil"]',
					title: 'Profil & Akun',
					description:
						'Ubah nama profil, atur password akun, atau putar ulang panduan fitur kapan saja dari halaman profil.'
				});
			} else {
				steps.push({
					id: 'home-auth',
					selector: '[data-tour="auth"]',
					title: 'Masuk Akun UNESA',
					description:
						'Masuk dengan email @mhs.unesa.ac.id atau @unesa.ac.id untuk check-in ruang, sewa ruangan, dan akses peran Anda.'
				});
			}

			return steps;
		}

		case 'studio':
			return [
				{
					id: 'studio-floors',
					selector: '[data-tour="studio-floors"]',
					title: 'Pilih Lantai & Mode 3D',
					description:
						'Pindah antar Lantai 1 hingga 4 atau lihat keseluruhan Gedung A10. Anda juga bisa naik turun lantai lewat area tangga.'
				},
				{
					id: 'studio-presence',
					selector: '[data-tour="studio-presence"]',
					title: 'Posisi & Gerak Avatar',
					description:
						'Gerakkan avatar dengan tombol WASD atau klik ruangan tujuan di peta. Posisi ruangan yang Anda masuki tampil di sini.'
				},
				{
					id: 'studio-panel',
					selector: '[data-tour="studio-panel"]',
					title: 'Panel Ruang, Feed & XP',
					description:
						'Buka detail fasilitas ruangan, check-in kelas, ulasan mahasiswa, serta info komunitas di panel samping.'
				},
				{
					id: 'studio-avatar',
					selector: '[data-tour="studio-avatar"]',
					title: 'Kustomisasi Avatar',
					description:
						'Ubah gaya rambut, pakaian, aksesori, dan ekspresi avatar Anda kapan saja dari tombol ini.'
				}
			];

		case 'booking':
			return [
				{
					id: 'booking-modes',
					selector: '[data-tour="booking-modes"]',
					title: 'Jenis Pengajuan Ruang',
					description: getBookingModeDescription(user?.peran)
				},
				{
					id: 'booking-form',
					selector: '[data-tour="booking-form"]',
					title: 'Formulir Jadwal & Sewa',
					description:
						'Pilih ruangan, tanggal, jam mulai hingga selesai, serta keperluan. Sistem otomatis mengecek bentrok jadwal.'
				},
				{
					id: 'booking-list',
					selector: '[data-tour="booking-list"]',
					title: 'Daftar Jadwal & Status',
					description:
						'Saring jadwal berdasarkan kode ruangan dan pantau status pengajuan mulai dari menunggu persetujuan hingga disetujui.'
				}
			];

		case 'dashboard':
			return [
				{
					id: 'dash-kpi',
					selector: '[data-tour="dash-kpi"]',
					title: 'Ringkasan Operasional',
					description:
						'Pantau jumlah pengajuan menunggu persetujuan, total ruang aktif, serta ringkasan layanan Gedung A10.'
				},
				{
					id: 'dash-tabs',
					selector: '[data-tour="dash-tabs"]',
					title: 'Menu Pengelolaan',
					description: getDashboardTabDescription(user?.peran)
				},
				{
					id: 'dash-workspace',
					selector: '.dash-page .panel-card',
					title: 'Area Kerja Panel',
					description: getDashboardWorkspaceDescription(user?.peran)
				}
			];

		case 'profil':
			return [
				{
					id: 'profil-name',
					selector: '[data-tour="profil-name"]',
					title: 'Edit Nama Profil',
					description:
						'Perbarui nama lengkap yang ditampilkan di bilah navigasi, daftar peminjaman, dan check-in kelas.'
				},
				{
					id: 'profil-password',
					selector: '[data-tour="profil-password"]',
					title: 'Keamanan Password',
					description:
						'Buat atau ubah password akun agar Anda tetap bisa masuk dengan email UNESA selain lewat Google.'
				},
				{
					id: 'profil-tour',
					selector: '[data-tour="profil-tour"]',
					title: 'Putar Ulang Panduan',
					description:
						'Tekan tombol ini kapan saja untuk melihat kembali panduan sorotan fitur di halaman mana pun.'
				}
			];
	}
}
