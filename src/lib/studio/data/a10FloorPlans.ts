export type FloorKey = '1' | '2' | '3' | '4' | 'auditorium';

export type RoomFurnitureKind =
	| 'smart-class'
	| 'classroom'
	| 'lab-pc'
	| 'lab-multimedia'
	| 'lab-network'
	| 'lab-research'
	| 'auditorium'
	| 'musholla'
	| 'dosen'
	| 'sekre'
	| 'coworking'
	| 'gudang'
	| 'mechanical'
	| 'toilet';

export interface RoomBounds {
	x: number;
	z: number;
	w: number;
	d: number;
}

export interface RoomDoor {
	x: number;
	z: number;
	side: 'n' | 's' | 'e' | 'w';
}

export interface A10RoomSpec {
	kode_ruang: string;
	nama_ruang: string;
	lantai: 1 | 2 | 3 | 4;
	tipe_ruang: 'kelas' | 'lab' | 'dosen' | 'fasilitas' | 'auditorium';
	kapasitas: number;
	ramah_difabel: boolean;
	tarif_sewa: number;
	fasilitas: string[];
	kunci_qr: string;
	posisi_x: number;
	posisi_y: number;
	furniture: RoomFurnitureKind;
	bounds: RoomBounds;
	door: RoomDoor;
}

export const BUILDING_FOOTPRINT = {
	minX: -12,
	maxX: 12,
	minZ: -14,
	maxZ: 14,
	northWing: { minX: -12, maxX: 12, minZ: -14, maxZ: -5 },
	eastSpine: { minX: 2, maxX: 12, minZ: -5, maxZ: 6 },
	southWing: { minX: -12, maxX: 12, minZ: 6, maxZ: 14 },
	courtyard: { minX: -12, maxX: 2, minZ: -5, maxZ: 6 },
	northStair: { x: -8.2, z: -6.9, w: 3.2, d: 3.4 },
	southStair: { x: 9.6, z: 4.1, w: 4.4, d: 3.4 }
} as const;

export const A10_ROOM_SPECS: A10RoomSpec[] = [
	// Lantai 1: Smart classrooms, regular classrooms, organization rooms, coworking
	{
		kode_ruang: 'A10.01.13',
		nama_ruang: 'Ruang Kuliah A10.01.13',
		lantai: 1,
		tipe_ruang: 'kelas',
		kapasitas: 40,
		ramah_difabel: true,
		tarif_sewa: 0,
		fasilitas: ['Proyektor', 'AC', 'Whiteboard', 'Akses Kursi Roda'],
		kunci_qr: 'qr_a10_01_13',
		posisi_x: 0,
		posisi_y: 0,
		furniture: 'classroom',
		bounds: { x: -6.8, z: -11.4, w: 4.0, d: 5.2 },
		door: { x: -6.8, z: -8.8, side: 's' }
	},
	{
		kode_ruang: 'A10.01.14',
		nama_ruang: 'Ruang Kuliah A10.01.14',
		lantai: 1,
		tipe_ruang: 'kelas',
		kapasitas: 40,
		ramah_difabel: true,
		tarif_sewa: 0,
		fasilitas: ['Proyektor', 'AC', 'Whiteboard', 'Akses Kursi Roda'],
		kunci_qr: 'qr_a10_01_14',
		posisi_x: 1,
		posisi_y: 0,
		furniture: 'classroom',
		bounds: { x: -2.8, z: -11.4, w: 4.0, d: 5.2 },
		door: { x: -2.8, z: -8.8, side: 's' }
	},
	{
		kode_ruang: 'A10.01.15',
		nama_ruang: 'Ruang Kuliah A10.01.15',
		lantai: 1,
		tipe_ruang: 'kelas',
		kapasitas: 40,
		ramah_difabel: true,
		tarif_sewa: 0,
		fasilitas: ['Proyektor', 'AC', 'Whiteboard', 'Akses Kursi Roda'],
		kunci_qr: 'qr_a10_01_15',
		posisi_x: 2,
		posisi_y: 0,
		furniture: 'classroom',
		bounds: { x: 1.2, z: -11.4, w: 4.0, d: 5.2 },
		door: { x: 1.2, z: -8.8, side: 's' }
	},
	{
		kode_ruang: 'A10.01.16',
		nama_ruang: 'Ruang Kuliah A10.01.16',
		lantai: 1,
		tipe_ruang: 'kelas',
		kapasitas: 40,
		ramah_difabel: true,
		tarif_sewa: 0,
		fasilitas: ['Proyektor', 'AC', 'Whiteboard', 'Akses Kursi Roda'],
		kunci_qr: 'qr_a10_01_16',
		posisi_x: 3,
		posisi_y: 0,
		furniture: 'classroom',
		bounds: { x: 5.2, z: -11.4, w: 4.0, d: 5.2 },
		door: { x: 5.2, z: -8.8, side: 's' }
	},
	{
		kode_ruang: 'A10.01.17',
		nama_ruang: 'Smart Classroom Sekunder A10.01.17',
		lantai: 1,
		tipe_ruang: 'kelas',
		kapasitas: 44,
		ramah_difabel: true,
		tarif_sewa: 0,
		fasilitas: ['Smart TV Interaktif', 'Konferensi Kamera', 'AC', 'Akses Kursi Roda'],
		kunci_qr: 'qr_a10_01_17',
		posisi_x: 4,
		posisi_y: 0,
		furniture: 'smart-class',
		bounds: { x: 9.6, z: -11.4, w: 4.8, d: 5.2 },
		door: { x: 9.6, z: -8.8, side: 's' }
	},
	{
		kode_ruang: 'A10.01.18',
		nama_ruang: 'Ruang Kuliah A10.01.18',
		lantai: 1,
		tipe_ruang: 'kelas',
		kapasitas: 38,
		ramah_difabel: true,
		tarif_sewa: 0,
		fasilitas: ['Proyektor', 'AC', 'Audio Kelas', 'Akses Kursi Roda'],
		kunci_qr: 'qr_a10_01_18',
		posisi_x: 5,
		posisi_y: 1,
		furniture: 'classroom',
		bounds: { x: 9.0, z: -3.2, w: 6.0, d: 3.6 },
		door: { x: 6.0, z: -3.2, side: 'w' }
	},
	{
		kode_ruang: 'A10.01.19',
		nama_ruang: 'Smart Classroom Utama A10.01.19',
		lantai: 1,
		tipe_ruang: 'kelas',
		kapasitas: 50,
		ramah_difabel: true,
		tarif_sewa: 250000,
		fasilitas: ['Dual Smartboard', 'Kamera Hybrid', 'Sound System', 'Akses Kursi Roda'],
		kunci_qr: 'qr_a10_01_19',
		posisi_x: 6,
		posisi_y: 1,
		furniture: 'smart-class',
		bounds: { x: 9.0, z: 0.6, w: 6.0, d: 4.0 },
		door: { x: 6.0, z: 0.6, side: 'w' }
	},
	{
		kode_ruang: 'A10.01.01',
		nama_ruang: 'Ruang Kuliah A10.01.01',
		lantai: 1,
		tipe_ruang: 'kelas',
		kapasitas: 40,
		ramah_difabel: true,
		tarif_sewa: 0,
		fasilitas: ['Proyektor', 'AC', 'Whiteboard', 'Akses Kursi Roda'],
		kunci_qr: 'qr_a10_01_01',
		posisi_x: 0,
		posisi_y: 2,
		furniture: 'classroom',
		bounds: { x: 10.0, z: 11.4, w: 4.0, d: 5.2 },
		door: { x: 10.0, z: 8.8, side: 'n' }
	},
	{
		kode_ruang: 'A10.01.02',
		nama_ruang: 'Ruang Kuliah A10.01.02',
		lantai: 1,
		tipe_ruang: 'kelas',
		kapasitas: 40,
		ramah_difabel: true,
		tarif_sewa: 0,
		fasilitas: ['Proyektor', 'AC', 'Whiteboard', 'Akses Kursi Roda'],
		kunci_qr: 'qr_a10_01_02',
		posisi_x: 1,
		posisi_y: 2,
		furniture: 'classroom',
		bounds: { x: 6.0, z: 11.4, w: 4.0, d: 5.2 },
		door: { x: 6.0, z: 8.8, side: 'n' }
	},
	{
		kode_ruang: 'A10.01.03',
		nama_ruang: 'Ruang Kuliah A10.01.03',
		lantai: 1,
		tipe_ruang: 'kelas',
		kapasitas: 40,
		ramah_difabel: true,
		tarif_sewa: 0,
		fasilitas: ['Proyektor', 'AC', 'Whiteboard', 'Akses Kursi Roda'],
		kunci_qr: 'qr_a10_01_03',
		posisi_x: 2,
		posisi_y: 2,
		furniture: 'classroom',
		bounds: { x: 2.0, z: 11.4, w: 4.0, d: 5.2 },
		door: { x: 2.0, z: 8.8, side: 'n' }
	},
	{
		kode_ruang: 'A10.01.04',
		nama_ruang: 'Ruang Kuliah A10.01.04',
		lantai: 1,
		tipe_ruang: 'kelas',
		kapasitas: 42,
		ramah_difabel: true,
		tarif_sewa: 0,
		fasilitas: ['Proyektor', 'AC', 'Whiteboard', 'Akses Kursi Roda'],
		kunci_qr: 'qr_a10_01_04',
		posisi_x: 3,
		posisi_y: 2,
		furniture: 'classroom',
		bounds: { x: -2.1, z: 11.4, w: 4.2, d: 5.2 },
		door: { x: -2.1, z: 8.8, side: 'n' }
	},
	{
		kode_ruang: 'A10.01.05',
		nama_ruang: 'Gudang A10.01.05',
		lantai: 1,
		tipe_ruang: 'fasilitas',
		kapasitas: 10,
		ramah_difabel: true,
		tarif_sewa: 0,
		fasilitas: ['Rak Inventaris', 'Kunci Akses Pengurus'],
		kunci_qr: 'qr_a10_01_05',
		posisi_x: 4,
		posisi_y: 2,
		furniture: 'gudang',
		bounds: { x: -5.8, z: 10.0, w: 3.2, d: 2.4 },
		door: { x: -5.8, z: 8.8, side: 'n' }
	},
	{
		kode_ruang: 'A10.01.06',
		nama_ruang: 'Sekretariat A10.01.06',
		lantai: 1,
		tipe_ruang: 'fasilitas',
		kapasitas: 24,
		ramah_difabel: true,
		tarif_sewa: 0,
		fasilitas: ['Meja Rapat Sekretariat', 'AC', 'Stopkontak', 'Whiteboard'],
		kunci_qr: 'qr_a10_01_06',
		posisi_x: 5,
		posisi_y: 2,
		furniture: 'sekre',
		bounds: { x: -5.8, z: 12.6, w: 3.2, d: 2.8 },
		door: { x: -7.4, z: 12.2, side: 'w' }
	},
	{
		kode_ruang: 'A10.01.07',
		nama_ruang: 'Biro A10.01.07',
		lantai: 1,
		tipe_ruang: 'fasilitas',
		kapasitas: 16,
		ramah_difabel: true,
		tarif_sewa: 0,
		fasilitas: ['Meja Kerja Biro', 'Lemari Arsip', 'AC', 'Akses Kursi Roda'],
		kunci_qr: 'qr_a10_01_07',
		posisi_x: 6,
		posisi_y: 2,
		furniture: 'sekre',
		bounds: { x: -8.55, z: 11.4, w: 2.3, d: 5.2 },
		door: { x: -8.55, z: 8.8, side: 'n' }
	},
	{
		kode_ruang: 'A10.01.08',
		nama_ruang: 'Coworking & CI A10.01.08',
		lantai: 1,
		tipe_ruang: 'fasilitas',
		kapasitas: 36,
		ramah_difabel: true,
		tarif_sewa: 0,
		fasilitas: ['Meja Kolaborasi', 'Wi-Fi Kampus', 'AC', 'Akses Kursi Roda'],
		kunci_qr: 'qr_a10_01_08',
		posisi_x: 7,
		posisi_y: 2,
		furniture: 'coworking',
		bounds: { x: -10.85, z: 11.4, w: 2.3, d: 5.2 },
		door: { x: -10.85, z: 8.8, side: 'n' }
	},

	// Lantai 2: Zona Ruang Dosen & Tata Usaha Jurusan
	{
		kode_ruang: 'A10.02.01',
		nama_ruang: 'Ruang Dosen TI (Sayap Selatan)',
		lantai: 2,
		tipe_ruang: 'dosen',
		kapasitas: 36,
		ramah_difabel: false,
		tarif_sewa: 0,
		fasilitas: ['Kubikel Kerja Dosen', 'Meja Bimbingan TA', 'AC Sentral'],
		kunci_qr: 'qr_a10_02_01',
		posisi_x: 0,
		posisi_y: 2,
		furniture: 'dosen',
		bounds: { x: 0.0, z: 11.4, w: 23.6, d: 5.2 },
		door: { x: 0.0, z: 8.8, side: 'n' }
	},
	{
		kode_ruang: 'A10.02.02',
		nama_ruang: 'Ruang Sidang & Konsultasi Dosen',
		lantai: 2,
		tipe_ruang: 'dosen',
		kapasitas: 24,
		ramah_difabel: false,
		tarif_sewa: 0,
		fasilitas: ['Meja Sidang Skripsi', 'Smart TV', 'AC', 'Sound System'],
		kunci_qr: 'qr_a10_02_02',
		posisi_x: 1,
		posisi_y: 1,
		furniture: 'dosen',
		bounds: { x: 9.0, z: -1.3, w: 6.0, d: 7.4 },
		door: { x: 6.0, z: -1.3, side: 'w' }
	},
	{
		kode_ruang: 'A10.02.03',
		nama_ruang: 'Tata Usaha & Ruang Kaprodi TI',
		lantai: 2,
		tipe_ruang: 'dosen',
		kapasitas: 28,
		ramah_difabel: false,
		tarif_sewa: 0,
		fasilitas: ['Layanan Administrasi TU', 'Arsip Akademik', 'AC'],
		kunci_qr: 'qr_a10_02_03',
		posisi_x: 2,
		posisi_y: 0,
		furniture: 'dosen',
		bounds: { x: 1.6, z: -11.4, w: 20.4, d: 5.2 },
		door: { x: 1.6, z: -8.8, side: 's' }
	},

	// Lantai 3: Laboratorium Informatika, Riset, Musholla, Mekanikal & KM
	{
		kode_ruang: 'A10.03.05-06',
		nama_ruang: 'Kamar Mandi Lt. 3 (A10.03.05-06)',
		lantai: 3,
		tipe_ruang: 'fasilitas',
		kapasitas: 8,
		ramah_difabel: false,
		tarif_sewa: 0,
		fasilitas: ['Toilet Mahasiswa', 'Wastafel'],
		kunci_qr: 'qr_a10_03_0506',
		posisi_x: 0,
		posisi_y: 0,
		furniture: 'toilet',
		bounds: { x: -10.5, z: -12.7, w: 3.0, d: 2.6 },
		door: { x: -9.0, z: -12.7, side: 'e' }
	},
	{
		kode_ruang: 'A10.03.07',
		nama_ruang: 'Ruang Mekanikal A10.03.07',
		lantai: 3,
		tipe_ruang: 'fasilitas',
		kapasitas: 4,
		ramah_difabel: false,
		tarif_sewa: 0,
		fasilitas: ['Panel Listrik & AHU', 'Jaringan Fiber Utama'],
		kunci_qr: 'qr_a10_03_07',
		posisi_x: 1,
		posisi_y: 0,
		furniture: 'mechanical',
		bounds: { x: -10.5, z: -10.1, w: 3.0, d: 2.6 },
		door: { x: -9.0, z: -10.1, side: 'e' }
	},
	{
		kode_ruang: 'A10.03.08',
		nama_ruang: 'Musholla A10.03.08',
		lantai: 3,
		tipe_ruang: 'fasilitas',
		kapasitas: 35,
		ramah_difabel: false,
		tarif_sewa: 0,
		fasilitas: ['Karpet Sholat', 'AC', 'Tempat Wudhu', 'Rak Mukena'],
		kunci_qr: 'qr_a10_03_08',
		posisi_x: 2,
		posisi_y: 0,
		furniture: 'musholla',
		bounds: { x: -7.2, z: -11.4, w: 3.6, d: 5.2 },
		door: { x: -7.2, z: -8.8, side: 's' }
	},
	{
		kode_ruang: 'A10.03.09',
		nama_ruang: 'Laboratorium Riset A10.03.09',
		lantai: 3,
		tipe_ruang: 'lab',
		kapasitas: 30,
		ramah_difabel: false,
		tarif_sewa: 300000,
		fasilitas: ['Workstation Riset AI', 'Server Lokal', 'AC', 'Proyektor'],
		kunci_qr: 'qr_a10_03_09',
		posisi_x: 3,
		posisi_y: 0,
		furniture: 'lab-research',
		bounds: { x: -1.4, z: -11.4, w: 8.0, d: 5.2 },
		door: { x: -1.4, z: -8.8, side: 's' }
	},
	{
		kode_ruang: 'A10.03.10-11',
		nama_ruang: 'Lab Multimedia A10.03.10 & 11',
		lantai: 3,
		tipe_ruang: 'lab',
		kapasitas: 44,
		ramah_difabel: false,
		tarif_sewa: 350000,
		fasilitas: ['PC Grafis & Render', 'Green Screen', 'Audio Studio', 'AC'],
		kunci_qr: 'qr_a10_03_1011',
		posisi_x: 4,
		posisi_y: 0,
		furniture: 'lab-multimedia',
		bounds: { x: 7.3, z: -11.4, w: 9.4, d: 5.2 },
		door: { x: 7.3, z: -8.8, side: 's' }
	},
	{
		kode_ruang: 'A10.03.12-13',
		nama_ruang: 'Lab Sistem Informasi A10.03.12 & 13',
		lantai: 3,
		tipe_ruang: 'lab',
		kapasitas: 44,
		ramah_difabel: false,
		tarif_sewa: 350000,
		fasilitas: ['40 PC Praktikum', 'Proyektor Ganda', 'AC', 'LAN Gigabit'],
		kunci_qr: 'qr_a10_03_1213',
		posisi_x: 5,
		posisi_y: 1,
		furniture: 'lab-pc',
		bounds: { x: 9.0, z: -1.3, w: 6.0, d: 7.4 },
		door: { x: 6.0, z: -1.3, side: 'w' }
	},
	{
		kode_ruang: 'A10.03.03-04',
		nama_ruang: 'Lab Rekayasa Perangkat Lunak 03 & 04',
		lantai: 3,
		tipe_ruang: 'lab',
		kapasitas: 48,
		ramah_difabel: false,
		tarif_sewa: 350000,
		fasilitas: ['44 Workstation Dev', 'Smart TV', 'Whiteboard Kaca', 'AC'],
		kunci_qr: 'qr_a10_03_0304',
		posisi_x: 0,
		posisi_y: 2,
		furniture: 'lab-pc',
		bounds: { x: -6.0, z: 11.4, w: 12.0, d: 5.2 },
		door: { x: -6.0, z: 8.8, side: 'n' }
	},
	{
		kode_ruang: 'A10.03.01-02',
		nama_ruang: 'Lab Jaringan Komputer 01 & 02',
		lantai: 3,
		tipe_ruang: 'lab',
		kapasitas: 44,
		ramah_difabel: false,
		tarif_sewa: 350000,
		fasilitas: ['Rak Router Cisco/Mikrotik', '40 PC', 'Switch Terkelola', 'AC'],
		kunci_qr: 'qr_a10_03_0102',
		posisi_x: 1,
		posisi_y: 2,
		furniture: 'lab-network',
		bounds: { x: 6.0, z: 11.4, w: 12.0, d: 5.2 },
		door: { x: 6.0, z: 8.8, side: 'n' }
	},

	// Lantai 4: 6 Ruang Kuliah Reguler (Sayap Selatan) + Auditorium A10.04.020 (Sayap Utara)
	{
		kode_ruang: 'A10.04.01',
		nama_ruang: 'Ruang Kuliah A10.04.01',
		lantai: 4,
		tipe_ruang: 'kelas',
		kapasitas: 45,
		ramah_difabel: false,
		tarif_sewa: 0,
		fasilitas: ['Proyektor', 'AC', 'Whiteboard'],
		kunci_qr: 'qr_a10_04_01',
		posisi_x: 0,
		posisi_y: 2,
		furniture: 'classroom',
		bounds: { x: 10.0, z: 11.4, w: 4.0, d: 5.2 },
		door: { x: 10.0, z: 8.8, side: 'n' }
	},
	{
		kode_ruang: 'A10.04.03',
		nama_ruang: 'Ruang Kuliah A10.04.03',
		lantai: 4,
		tipe_ruang: 'kelas',
		kapasitas: 45,
		ramah_difabel: false,
		tarif_sewa: 0,
		fasilitas: ['Proyektor', 'AC', 'Whiteboard'],
		kunci_qr: 'qr_a10_04_03',
		posisi_x: 1,
		posisi_y: 2,
		furniture: 'classroom',
		bounds: { x: 6.0, z: 11.4, w: 4.0, d: 5.2 },
		door: { x: 6.0, z: 8.8, side: 'n' }
	},
	{
		kode_ruang: 'A10.04.05',
		nama_ruang: 'Ruang Kuliah A10.04.05',
		lantai: 4,
		tipe_ruang: 'kelas',
		kapasitas: 45,
		ramah_difabel: false,
		tarif_sewa: 0,
		fasilitas: ['Proyektor', 'AC', 'Whiteboard'],
		kunci_qr: 'qr_a10_04_05',
		posisi_x: 2,
		posisi_y: 2,
		furniture: 'classroom',
		bounds: { x: 2.0, z: 11.4, w: 4.0, d: 5.2 },
		door: { x: 2.0, z: 8.8, side: 'n' }
	},
	{
		kode_ruang: 'A10.04.07',
		nama_ruang: 'Ruang Kuliah A10.04.07',
		lantai: 4,
		tipe_ruang: 'kelas',
		kapasitas: 45,
		ramah_difabel: false,
		tarif_sewa: 0,
		fasilitas: ['Proyektor', 'AC', 'Whiteboard'],
		kunci_qr: 'qr_a10_04_07',
		posisi_x: 3,
		posisi_y: 2,
		furniture: 'classroom',
		bounds: { x: -2.0, z: 11.4, w: 4.0, d: 5.2 },
		door: { x: -2.0, z: 8.8, side: 'n' }
	},
	{
		kode_ruang: 'A10.04.09',
		nama_ruang: 'Ruang Kuliah A10.04.09',
		lantai: 4,
		tipe_ruang: 'kelas',
		kapasitas: 45,
		ramah_difabel: false,
		tarif_sewa: 0,
		fasilitas: ['Proyektor', 'AC', 'Whiteboard'],
		kunci_qr: 'qr_a10_04_09',
		posisi_x: 4,
		posisi_y: 2,
		furniture: 'classroom',
		bounds: { x: -6.0, z: 11.4, w: 4.0, d: 5.2 },
		door: { x: -6.0, z: 8.8, side: 'n' }
	},
	{
		kode_ruang: 'A10.04.11',
		nama_ruang: 'Ruang Kuliah A10.04.11',
		lantai: 4,
		tipe_ruang: 'kelas',
		kapasitas: 45,
		ramah_difabel: false,
		tarif_sewa: 0,
		fasilitas: ['Proyektor', 'AC', 'Whiteboard'],
		kunci_qr: 'qr_a10_04_11',
		posisi_x: 5,
		posisi_y: 2,
		furniture: 'classroom',
		bounds: { x: -10.0, z: 11.4, w: 4.0, d: 5.2 },
		door: { x: -10.0, z: 8.8, side: 'n' }
	},
	{
		kode_ruang: 'A10.04.020',
		nama_ruang: 'Auditorium Utama A10.04.020',
		lantai: 4,
		tipe_ruang: 'auditorium',
		kapasitas: 200,
		ramah_difabel: true,
		tarif_sewa: 750000,
		fasilitas: [
			'Panggung Seminar',
			'Sound System Line Array',
			'Dual Laser Proyektor',
			'AC Sentral',
			'Akses Lift Kursi Roda'
		],
		kunci_qr: 'qr_a10_04_020',
		posisi_x: 0,
		posisi_y: 0,
		furniture: 'auditorium',
		bounds: { x: 3.5, z: -10.5, w: 17.0, d: 7.0 },
		door: { x: -5.0, z: -10.5, side: 'w' }
	}
];

export const A10_SPEC_BY_CODE: ReadonlyMap<string, A10RoomSpec> = new Map(
	A10_ROOM_SPECS.map((spec) => [spec.kode_ruang, spec])
);

export function getFloorRoomsSpec(floor: FloorKey): A10RoomSpec[] {
	if (floor === 'auditorium') {
		return A10_ROOM_SPECS.filter((r) => r.tipe_ruang === 'auditorium');
	}
	if (floor === '4') {
		// Show both classrooms and the Auditorium on floor 4 so the entire floor plan feels connected.
		return A10_ROOM_SPECS.filter((r) => r.lantai === 4);
	}
	return A10_ROOM_SPECS.filter((r) => String(r.lantai) === floor);
}

export function findRoomAtPosition(floor: FloorKey, x: number, z: number): A10RoomSpec | null {
	const specs = floor === 'auditorium' ? A10_ROOM_SPECS.filter((r) => r.lantai === 4) : getFloorRoomsSpec(floor);
	for (const spec of specs) {
		const halfW = spec.bounds.w / 2;
		const halfD = spec.bounds.d / 2;
		if (
			x >= spec.bounds.x - halfW &&
			x <= spec.bounds.x + halfW &&
			z >= spec.bounds.z - halfD &&
			z <= spec.bounds.z + halfD
		) {
			return spec;
		}
	}
	return null;
}

export function getDefaultSpawnPoint(floor: FloorKey): { x: number; z: number } {
	if (floor === 'auditorium') {
		return { x: -1.5, z: -9.5 };
	}
	return { x: 4.0, z: 0.5 };
}

/** Constrains avatar movement inside the real C-shaped Gedung A10 floor slab (no courtyard drops). */
export function isWalkablePoint(x: number, z: number): boolean {
	const margin = 0.55;
	const inNorth =
		x >= BUILDING_FOOTPRINT.northWing.minX + margin &&
		x <= BUILDING_FOOTPRINT.northWing.maxX - margin &&
		z >= BUILDING_FOOTPRINT.northWing.minZ + margin &&
		z <= BUILDING_FOOTPRINT.northWing.maxZ - margin;
	const inEast =
		x >= BUILDING_FOOTPRINT.eastSpine.minX + margin &&
		x <= BUILDING_FOOTPRINT.eastSpine.maxX - margin &&
		z >= BUILDING_FOOTPRINT.northWing.maxZ - margin &&
		z <= BUILDING_FOOTPRINT.southWing.minZ + margin;
	const inSouth =
		x >= BUILDING_FOOTPRINT.southWing.minX + margin &&
		x <= BUILDING_FOOTPRINT.southWing.maxX - margin &&
		z >= BUILDING_FOOTPRINT.southWing.minZ + margin &&
		z <= BUILDING_FOOTPRINT.southWing.maxZ - margin;
	return inNorth || inEast || inSouth;
}

const WALL_PAD = 0.26;
const DOOR_HALF_GAP = 0.86;

export function getRoomDoorWaypoints(spec: A10RoomSpec): {
	inside: { x: number; z: number };
	outside: { x: number; z: number };
} {
	const { x, z, side } = spec.door;
	if (side === 'n') {
		return { inside: { x, z: z + 0.85 }, outside: { x, z: z - 1.05 } };
	}
	if (side === 's') {
		return { inside: { x, z: z - 0.85 }, outside: { x, z: z + 1.05 } };
	}
	if (side === 'w') {
		return { inside: { x: x + 0.85, z }, outside: { x: x - 1.05, z } };
	}
	return { inside: { x: x - 0.85, z }, outside: { x: x + 1.05, z } };
}

function crossesWall(fromCoord: number, toCoord: number, wallCoord: number): boolean {
	if ((fromCoord - wallCoord) * (toCoord - wallCoord) <= 0 && fromCoord !== toCoord) {
		return true;
	}
	const nextDist = Math.abs(toCoord - wallCoord);
	const prevDist = Math.abs(fromCoord - wallCoord);
	return nextDist < WALL_PAD && nextDist < prevDist;
}

/**
 * Prevents the avatar from walking through room partition walls or jumping directly
 * between adjacent rooms, allowing passage only through actual doorway openings.
 */
export function canMoveBetween(
	floor: FloorKey,
	fromX: number,
	fromZ: number,
	toX: number,
	toZ: number
): boolean {
	if (!isWalkablePoint(toX, toZ)) return false;

	const specs = floor === 'auditorium' ? getFloorRoomsSpec('4') : getFloorRoomsSpec(floor);

	for (const spec of specs) {
		const left = spec.bounds.x - spec.bounds.w / 2;
		const right = spec.bounds.x + spec.bounds.w / 2;
		const top = spec.bounds.z - spec.bounds.d / 2;
		const bottom = spec.bounds.z + spec.bounds.d / 2;

		if (toZ >= top - WALL_PAD && toZ <= bottom + WALL_PAD) {
			if (crossesWall(fromX, toX, left)) {
				if (!(spec.door.side === 'w' && Math.abs(toZ - spec.door.z) <= DOOR_HALF_GAP)) {
					return false;
				}
			}
			if (crossesWall(fromX, toX, right)) {
				if (!(spec.door.side === 'e' && Math.abs(toZ - spec.door.z) <= DOOR_HALF_GAP)) {
					return false;
				}
			}
		}

		if (toX >= left - WALL_PAD && toX <= right + WALL_PAD) {
			if (crossesWall(fromZ, toZ, top)) {
				if (!(spec.door.side === 'n' && Math.abs(toX - spec.door.x) <= DOOR_HALF_GAP)) {
					return false;
				}
			}
			if (crossesWall(fromZ, toZ, bottom)) {
				if (!(spec.door.side === 's' && Math.abs(toX - spec.door.x) <= DOOR_HALF_GAP)) {
					return false;
				}
			}
		}
	}

	const fromRoom = findRoomAtPosition(floor, fromX, fromZ);
	const toRoom = findRoomAtPosition(floor, toX, toZ);
	if (fromRoom && toRoom && fromRoom.kode_ruang !== toRoom.kode_ruang) {
		const nearFromDoor =
			Math.hypot(toX - fromRoom.door.x, toZ - fromRoom.door.z) <= DOOR_HALF_GAP + 0.2;
		const nearToDoor =
			Math.hypot(toX - toRoom.door.x, toZ - toRoom.door.z) <= DOOR_HALF_GAP + 0.2;
		if (!nearFromDoor && !nearToDoor) return false;
	}

	return true;
}
