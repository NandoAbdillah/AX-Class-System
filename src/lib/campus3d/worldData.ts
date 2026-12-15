import type { CampusNpc, CampusZone, CollectibleToken, Vec2 } from './types';

export const MAP_SCALE = 1.7;
export const BUILDING_TARGET_SPAN = 20 * MAP_SCALE;
export const WORLD_HALF_EXTENT = 18.2 * MAP_SCALE;
export const PLAYER_RADIUS = 0.55;
export const PLAYER_HEIGHT = 2.05;
export const PLAYER_START: Vec2 = { x: 0.4 * MAP_SCALE, z: 13.4 * MAP_SCALE };

export const WALK_SPEED = 4.4;
export const SPRINT_SPEED = 7.0;
export const JUMP_VELOCITY = 6.8;
export const GRAVITY = 19.5;

export const CAMPUS_ZONES: CampusZone[] = [
	{
		id: 'pintu-utama',
		code: 'L1 · LOBI',
		label: 'Pintu Utama',
		title: 'Pintu Utama A10',
		subtitle: 'Gerbang Depan & Jalur Inklusi Lantai 1',
		description:
			'Akses utama Gedung A10 Teknik Informatika UNESA. Dilengkapi jalur landai ramah kursi roda menuju ruang kelas lantai dasar dan lift utama.',
		position: { x: 0.4 * MAP_SCALE, z: 11.8 * MAP_SCALE },
		radius: 2.6,
		floorParam: '1',
		color: '#b54010',
		xp: 25
	},
	{
		id: 'taman-tengah',
		code: 'A10 · PLAZA',
		label: 'Courtyard',
		title: 'Taman Tengah (Courtyard)',
		subtitle: 'Pelataran Terbuka di Jantung Gedung U',
		description:
			'Ruang terbuka di tengah bentuk U Gedung A10 tempat mahasiswa berdiskusi santai, menunggu pergantian kelas, dan mencari tim proyek.',
		position: { x: 0.2 * MAP_SCALE, z: -2.2 * MAP_SCALE },
		radius: 2.8,
		floorParam: '1',
		color: '#137547',
		xp: 30
	},
	{
		id: 'sayap-timur',
		code: 'L2-L3 · LAB',
		label: 'Sayap Lab',
		title: 'Sayap Informatika & Lab',
		subtitle: 'Laboratorium RPL, Basis Data, Jaringan & Game Dev',
		description:
			'Sayap timur Gedung A10 yang menampung laboratorium komputer, ruang praktikum terstruktur, dan studio pengembangan perangkat lunak.',
		position: { x: 12.6 * MAP_SCALE, z: 1.5 * MAP_SCALE },
		radius: 2.6,
		floorParam: '2',
		color: '#173f8a',
		xp: 25
	},
	{
		id: 'sayap-barat',
		code: 'L1 · INKLUSI',
		label: 'Sayap Barat',
		title: 'Sayap Barat & Jalur Lift',
		subtitle: 'Aksesibilitas Lift Utama & Kelas Dasar',
		description:
			'Koridor barat yang terhubung langsung ke inti lift dan tangga utama untuk menjangkau kelas di lantai 2 hingga lantai 4.',
		position: { x: -12.6 * MAP_SCALE, z: 1.2 * MAP_SCALE },
		radius: 2.6,
		floorParam: '1',
		color: '#0369a1',
		xp: 25
	},
	{
		id: 'plaza-utara',
		code: 'A10 · UTARA',
		label: 'Gerbang Utara',
		title: 'Gerbang Utara & Atap Terakota',
		subtitle: 'Titik Pandang Arsitektur & Kelas Lantai 4',
		description:
			'Sisi utara yang membuka akses langsung ke courtyard dalam sekaligus menampilkan siluet empat puncak atap terakota khas Gedung A10.',
		position: { x: 0.2 * MAP_SCALE, z: -12.6 * MAP_SCALE },
		radius: 2.7,
		floorParam: '4',
		color: '#b54010',
		xp: 25
	},
	{
		id: 'auditorium-hub',
		code: 'AUD · A10',
		label: 'Auditorium',
		title: 'Akses Auditorium & Agenda',
		subtitle: 'Ruang Seminar, Kuliah Tamu & Sewa Acara',
		description:
			'Titik akses menuju Auditorium utama Gedung A10 untuk seminar nasional, pameran karya mahasiswa, dan kegiatan resmi jurusan.',
		position: { x: 11.4 * MAP_SCALE, z: 11.2 * MAP_SCALE },
		radius: 2.6,
		floorParam: 'auditorium',
		color: '#9a4406',
		xp: 30
	}
];

export const COLLECTIBLE_TOKENS: CollectibleToken[] = [
	{ id: 'tok-front-w', label: 'Token Plaza Barat', position: { x: -6.5 * MAP_SCALE, z: 13.2 * MAP_SCALE }, xp: 15 },
	{ id: 'tok-front-e', label: 'Token Plaza Timur', position: { x: 7.2 * MAP_SCALE, z: 13.0 * MAP_SCALE }, xp: 15 },
	{ id: 'tok-east-mid', label: 'Token Koridor Lab', position: { x: 13.4 * MAP_SCALE, z: -5.5 * MAP_SCALE }, xp: 15 },
	{ id: 'tok-west-mid', label: 'Token Koridor Inklusi', position: { x: -13.4 * MAP_SCALE, z: -5.2 * MAP_SCALE }, xp: 15 },
	{ id: 'tok-north-e', label: 'Token Taman Utara Timur', position: { x: 8.8 * MAP_SCALE, z: -13.2 * MAP_SCALE }, xp: 15 },
	{ id: 'tok-north-w', label: 'Token Taman Utara Barat', position: { x: -8.8 * MAP_SCALE, z: -13.2 * MAP_SCALE }, xp: 15 },
	{ id: 'tok-court-n', label: 'Token Gerbang Courtyard', position: { x: 0.2 * MAP_SCALE, z: -7.6 * MAP_SCALE }, xp: 15 },
	{ id: 'tok-court-c', label: 'Token Inti A10', position: { x: 0.2 * MAP_SCALE, z: 2.2 * MAP_SCALE }, xp: 15 }
];

export const CAMPUS_NPCS: CampusNpc[] = [
	{
		id: 'npc-raka',
		name: 'Raka',
		role: 'Asisten Lab Informatika',
		position: { x: -4.2 * MAP_SCALE, z: 12.6 * MAP_SCALE },
		yaw: 0.4,
		radius: 2.2,
		avatar: {
			gender: 'male',
			outfit: 'almamater',
			expression: 'neutral',
			hairStyle: 'natural',
			glasses: 'none',
			accessory: 'lanyard',
			prop: 'laptop'
		},
		lines: [
			'Selamat datang di Gedung A10! Gunakan tombol WASD atau klik langsung lantai plaza untuk berjalan keliling.',
			'Tahan Shift sambil bergerak untuk berlari, tekan Spasi untuk melompat, dan tekan E saat dekat zona atau teman kampus.',
			'Ada 8 Token AX tersebar di sekitar gedung dan di dalam courtyard tengah. Coba kumpulkan semuanya!'
		]
	},
	{
		id: 'npc-nisa',
		name: 'Nisa',
		role: 'Mahasiswi Informatika 24',
		position: { x: 11.8 * MAP_SCALE, z: 6.2 * MAP_SCALE },
		yaw: -Math.PI / 2,
		radius: 2.2,
		avatar: {
			gender: 'female',
			outfit: 'informatics-pdh',
			expression: 'happy',
			hairStyle: 'natural',
			glasses: 'slim-black',
			accessory: 'none',
			prop: 'none'
		},
		lines: [
			'Halo! Sayap timur ini jalur tercepat menuju Lab RPL dan Basis Data di lantai 2 dan 3.',
			'Kamu bisa ganti avatar Cowok atau Cewek beserta seragam PDH, Almamater, atau Casual langsung dari panel kiri bawah!'
		]
	},
	{
		id: 'npc-dina',
		name: 'Dina',
		role: 'Panitia Acara Auditorium',
		position: { x: -1.4 * MAP_SCALE, z: -6.2 * MAP_SCALE },
		yaw: 0.2,
		radius: 2.2,
		avatar: {
			gender: 'female',
			outfit: 'casual',
			expression: 'thinking',
			hairStyle: 'natural',
			glasses: 'none',
			accessory: 'headset',
			prop: 'coffee'
		},
		lines: [
			'Keren kan bagian dalam courtyard Gedung A10? Dari sisi utara kamu bisa masuk lurus ke pelataran tengah.',
			'Petunjuk rahasia: ada Token Inti A10 di dekat fasad dalam selatan courtyard!'
		]
	}
];
