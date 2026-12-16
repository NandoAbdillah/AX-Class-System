import postgres from 'postgres';
import { randomBytes, scryptSync } from 'node:crypto';

function hashPassword(password) {
	const salt = randomBytes(16).toString('hex');
	return `${salt}:${scryptSync(password, salt, 64).toString('hex')}`;
}

process.loadEnvFile?.();

if (!process.env.DATABASE_URL) {
	throw new Error('DATABASE_URL is missing in .env');
}

const sql = postgres(process.env.DATABASE_URL, { ssl: 'require' });

async function migrate() {
	await sql`
		ALTER TABLE ruang
		ADD COLUMN IF NOT EXISTS tipe_ruang VARCHAR(24) NOT NULL DEFAULT 'kelas',
		ADD COLUMN IF NOT EXISTS ramah_difabel BOOLEAN NOT NULL DEFAULT FALSE,
		ADD COLUMN IF NOT EXISTS tarif_sewa INTEGER NOT NULL DEFAULT 0,
		ADD COLUMN IF NOT EXISTS posisi_x SMALLINT NOT NULL DEFAULT 1,
		ADD COLUMN IF NOT EXISTS posisi_y SMALLINT NOT NULL DEFAULT 1,
		ADD COLUMN IF NOT EXISTS keterangan_khusus TEXT NOT NULL DEFAULT ''
	`;

	await sql`
		ALTER TABLE pengguna
		ADD COLUMN IF NOT EXISTS xp INTEGER NOT NULL DEFAULT 0,
		ADD COLUMN IF NOT EXISTS avatar_config JSONB,
		ADD COLUMN IF NOT EXISTS google_id VARCHAR(64),
		ADD COLUMN IF NOT EXISTS is_banned BOOLEAN NOT NULL DEFAULT FALSE,
		ADD COLUMN IF NOT EXISTS alasan_banned TEXT NOT NULL DEFAULT '',
		ADD COLUMN IF NOT EXISTS sudah_walkthrough BOOLEAN NOT NULL DEFAULT FALSE,
		ADD COLUMN IF NOT EXISTS walkthrough_pages JSONB NOT NULL DEFAULT '[]'::jsonb
	`;

	await sql`
		ALTER TABLE kelas_matkul
		ADD COLUMN IF NOT EXISTS angkatan SMALLINT NOT NULL DEFAULT 2025,
		ADD COLUMN IF NOT EXISTS sks SMALLINT NOT NULL DEFAULT 3
	`;

	await sql`
		ALTER TABLE kelas_matkul
		ALTER COLUMN id_dosen DROP NOT NULL
	`;

	await sql`
		ALTER TABLE kelas_matkul
		DROP CONSTRAINT IF EXISTS kelas_matkul_id_dosen_fkey
	`;

	await sql`
		ALTER TABLE kelas_matkul
		ADD CONSTRAINT kelas_matkul_id_dosen_fkey
		FOREIGN KEY (id_dosen) REFERENCES pengguna(id_pengguna) ON DELETE SET NULL
	`;

	await sql`
		UPDATE kelas_matkul
		SET angkatan = substring(nama_kelas from '(202[3-6])')::smallint
		WHERE nama_kelas ~ '202[3-6]'
	`;

	await sql`
		ALTER TABLE pengguna
		ALTER COLUMN password_hash DROP NOT NULL
	`;

	await sql`
		ALTER TABLE pengguna
		DROP CONSTRAINT IF EXISTS pengguna_peran_check
	`;

	await sql`
		ALTER TABLE pengguna
		ADD CONSTRAINT pengguna_peran_check
		CHECK (peran IN ('mahasiswa', 'pj', 'dosen', 'admin', 'superadmin'))
	`;

	await sql`
		CREATE UNIQUE INDEX IF NOT EXISTS idx_pengguna_google_id
		ON pengguna (google_id)
		WHERE google_id IS NOT NULL
	`;

	await sql`
		CREATE TABLE IF NOT EXISTS kehadiran_ruang (
			id_kehadiran SERIAL PRIMARY KEY,
			id_ruang INTEGER NOT NULL REFERENCES ruang(id_ruang) ON DELETE CASCADE,
			id_pengguna INTEGER NOT NULL REFERENCES pengguna(id_pengguna) ON DELETE CASCADE,
			id_peminjaman INTEGER REFERENCES peminjaman(id_peminjaman) ON DELETE SET NULL,
			status_pesan VARCHAR(90) NOT NULL DEFAULT 'Sedang mengikuti perkuliahan',
			waktu_masuk TIMESTAMPTZ NOT NULL DEFAULT now(),
			waktu_keluar TIMESTAMPTZ
		)
	`;

	await sql`
		CREATE TABLE IF NOT EXISTS ax_feed (
			id_post SERIAL PRIMARY KEY,
			id_pengguna INTEGER NOT NULL REFERENCES pengguna(id_pengguna) ON DELETE CASCADE,
			id_ruang INTEGER REFERENCES ruang(id_ruang) ON DELETE SET NULL,
			kategori VARCHAR(24) NOT NULL DEFAULT 'info_ruang'
				CHECK (kategori IN ('info_ruang', 'diskusi', 'showcase', 'cari_tim')),
			isi TEXT NOT NULL,
			dibuat_pada TIMESTAMPTZ NOT NULL DEFAULT now()
		)
	`;

	await sql`
		CREATE TABLE IF NOT EXISTS ulasan_fasilitas (
			id_ulasan SERIAL PRIMARY KEY,
			id_ruang INTEGER NOT NULL REFERENCES ruang(id_ruang) ON DELETE CASCADE,
			id_pengguna INTEGER NOT NULL REFERENCES pengguna(id_pengguna) ON DELETE CASCADE,
			rating SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
			kondisi_ac VARCHAR(24) NOT NULL DEFAULT 'baik',
			kondisi_proyektor VARCHAR(24) NOT NULL DEFAULT 'baik',
			komentar TEXT NOT NULL,
			tiket_perbaikan BOOLEAN NOT NULL DEFAULT FALSE,
			status_tiket VARCHAR(20) NOT NULL DEFAULT 'terbuka'
				CHECK (status_tiket IN ('normal', 'terbuka', 'selesai')),
			dibuat_pada TIMESTAMPTZ NOT NULL DEFAULT now()
		)
	`;

	await sql`
		CREATE TABLE IF NOT EXISTS transaksi_sewa (
			id_transaksi SERIAL PRIMARY KEY,
			kode_invoice VARCHAR(40) UNIQUE NOT NULL,
			id_peminjaman INTEGER REFERENCES peminjaman(id_peminjaman) ON DELETE CASCADE,
			id_ruang INTEGER NOT NULL REFERENCES ruang(id_ruang) ON DELETE CASCADE,
			id_penyewa INTEGER NOT NULL REFERENCES pengguna(id_pengguna) ON DELETE CASCADE,
			nama_acara VARCHAR(120) NOT NULL,
			nominal INTEGER NOT NULL CHECK (nominal >= 0),
			metode_bayar VARCHAR(36) NOT NULL DEFAULT 'QRIS Sandbox',
			status_bayar VARCHAR(20) NOT NULL DEFAULT 'menunggu'
				CHECK (status_bayar IN ('menunggu', 'lunas', 'dibatalkan')),
			dibayar_pada TIMESTAMPTZ,
			dibuat_pada TIMESTAMPTZ NOT NULL DEFAULT now()
		)
	`;

	await sql`
		CREATE TABLE IF NOT EXISTS riwayat_xp (
			id_xp SERIAL PRIMARY KEY,
			id_pengguna INTEGER NOT NULL REFERENCES pengguna(id_pengguna) ON DELETE CASCADE,
			aksi VARCHAR(64) NOT NULL,
			poin INTEGER NOT NULL,
			dibuat_pada TIMESTAMPTZ NOT NULL DEFAULT now()
		)
	`;

	await sql`
		CREATE TABLE IF NOT EXISTS kode_otp (
			id_otp SERIAL PRIMARY KEY,
			id_pengguna INTEGER NOT NULL REFERENCES pengguna(id_pengguna) ON DELETE CASCADE,
			tujuan VARCHAR(32) NOT NULL DEFAULT 'reset_password',
			kode_hash VARCHAR(64) NOT NULL,
			jumlah_percobaan SMALLINT NOT NULL DEFAULT 0,
			berlaku_sampai TIMESTAMPTZ NOT NULL,
			digunakan_pada TIMESTAMPTZ,
			dibuat_pada TIMESTAMPTZ NOT NULL DEFAULT now()
		)
	`;

	const legacyCodes = [
		'A10-101',
		'A10-102',
		'A10-103',
		'A10-201',
		'A10-205',
		'A10-206',
		'A10-301',
		'A10-303',
		'A10-305',
		'A10-401',
		'A10-403',
		'A10-AUD'
	];

	await sql`
		UPDATE ruang
		SET aktif = FALSE
		WHERE kode_ruang = ANY(${legacyCodes})
	`;

	const roomsToEnsure = [
		// Lantai 1 (14 rooms)
		{
			kode: 'A10.01.13',
			nama: 'Ruang Kuliah A10.01.13',
			lantai: 1,
			kapasitas: 40,
			fasilitas: ['Proyektor', 'AC', 'Whiteboard', 'Akses Kursi Roda'],
			qr: 'qr_a10_01_13',
			tipe: 'kelas',
			difabel: true,
			tarif: 0,
			px: 0,
			py: 0
		},
		{
			kode: 'A10.01.14',
			nama: 'Ruang Kuliah A10.01.14',
			lantai: 1,
			kapasitas: 40,
			fasilitas: ['Proyektor', 'AC', 'Whiteboard', 'Akses Kursi Roda'],
			qr: 'qr_a10_01_14',
			tipe: 'kelas',
			difabel: true,
			tarif: 0,
			px: 1,
			py: 0
		},
		{
			kode: 'A10.01.15',
			nama: 'Ruang Kuliah A10.01.15',
			lantai: 1,
			kapasitas: 40,
			fasilitas: ['Proyektor', 'AC', 'Whiteboard', 'Akses Kursi Roda'],
			qr: 'qr_a10_01_15',
			tipe: 'kelas',
			difabel: true,
			tarif: 0,
			px: 2,
			py: 0
		},
		{
			kode: 'A10.01.16',
			nama: 'Ruang Kuliah A10.01.16',
			lantai: 1,
			kapasitas: 40,
			fasilitas: ['Proyektor', 'AC', 'Whiteboard', 'Akses Kursi Roda'],
			qr: 'qr_a10_01_16',
			tipe: 'kelas',
			difabel: true,
			tarif: 0,
			px: 3,
			py: 0
		},
		{
			kode: 'A10.01.17',
			nama: 'Smart Classroom Sekunder A10.01.17',
			lantai: 1,
			kapasitas: 44,
			fasilitas: ['Smart TV Interaktif', 'Konferensi Kamera', 'AC', 'Akses Kursi Roda'],
			qr: 'qr_a10_01_17',
			tipe: 'kelas',
			difabel: true,
			tarif: 0,
			px: 4,
			py: 0
		},
		{
			kode: 'A10.01.18',
			nama: 'Ruang Kuliah A10.01.18',
			lantai: 1,
			kapasitas: 38,
			fasilitas: ['Proyektor', 'AC', 'Audio Kelas', 'Akses Kursi Roda'],
			qr: 'qr_a10_01_18',
			tipe: 'kelas',
			difabel: true,
			tarif: 0,
			px: 5,
			py: 1
		},
		{
			kode: 'A10.01.19',
			nama: 'Smart Classroom Utama A10.01.19',
			lantai: 1,
			kapasitas: 50,
			fasilitas: ['Dual Smartboard', 'Kamera Hybrid', 'Sound System', 'Akses Kursi Roda'],
			qr: 'qr_a10_01_19',
			tipe: 'kelas',
			difabel: true,
			tarif: 250000,
			px: 6,
			py: 1
		},
		{
			kode: 'A10.01.01',
			nama: 'Ruang Kuliah A10.01.01',
			lantai: 1,
			kapasitas: 40,
			fasilitas: ['Proyektor', 'AC', 'Whiteboard', 'Akses Kursi Roda'],
			qr: 'qr_a10_01_01',
			tipe: 'kelas',
			difabel: true,
			tarif: 0,
			px: 0,
			py: 2
		},
		{
			kode: 'A10.01.02',
			nama: 'Ruang Kuliah A10.01.02',
			lantai: 1,
			kapasitas: 40,
			fasilitas: ['Proyektor', 'AC', 'Whiteboard', 'Akses Kursi Roda'],
			qr: 'qr_a10_01_02',
			tipe: 'kelas',
			difabel: true,
			tarif: 0,
			px: 1,
			py: 2
		},
		{
			kode: 'A10.01.03',
			nama: 'Ruang Kuliah A10.01.03',
			lantai: 1,
			kapasitas: 40,
			fasilitas: ['Proyektor', 'AC', 'Whiteboard', 'Akses Kursi Roda'],
			qr: 'qr_a10_01_03',
			tipe: 'kelas',
			difabel: true,
			tarif: 0,
			px: 2,
			py: 2
		},
		{
			kode: 'A10.01.04',
			nama: 'Ruang Kuliah A10.01.04',
			lantai: 1,
			kapasitas: 42,
			fasilitas: ['Proyektor', 'AC', 'Whiteboard', 'Akses Kursi Roda'],
			qr: 'qr_a10_01_04',
			tipe: 'kelas',
			difabel: true,
			tarif: 0,
			px: 3,
			py: 2
		},
		{
			kode: 'A10.01.05',
			nama: 'Gudang A10.01.05',
			lantai: 1,
			kapasitas: 10,
			fasilitas: ['Rak Inventaris', 'Kunci Akses Pengurus'],
			qr: 'qr_a10_01_05',
			tipe: 'fasilitas',
			difabel: true,
			tarif: 0,
			px: 4,
			py: 2
		},
		{
			kode: 'A10.01.06',
			nama: 'Sekretariat A10.01.06',
			lantai: 1,
			kapasitas: 24,
			fasilitas: ['Meja Rapat Sekretariat', 'AC', 'Stopkontak', 'Whiteboard'],
			qr: 'qr_a10_01_06',
			tipe: 'fasilitas',
			difabel: true,
			tarif: 0,
			px: 5,
			py: 2
		},
		{
			kode: 'A10.01.07',
			nama: 'Biro A10.01.07',
			lantai: 1,
			kapasitas: 16,
			fasilitas: ['Meja Kerja Biro', 'Lemari Arsip', 'AC', 'Akses Kursi Roda'],
			qr: 'qr_a10_01_07',
			tipe: 'fasilitas',
			difabel: true,
			tarif: 0,
			px: 6,
			py: 2
		},
		{
			kode: 'A10.01.08',
			nama: 'Coworking & CI A10.01.08',
			lantai: 1,
			kapasitas: 36,
			fasilitas: ['Meja Kolaborasi', 'Wi-Fi Kampus', 'AC', 'Akses Kursi Roda'],
			qr: 'qr_a10_01_08',
			tipe: 'fasilitas',
			difabel: true,
			tarif: 0,
			px: 7,
			py: 2
		},

		// Lantai 2 (3 zones Ruang Dosen)
		{
			kode: 'A10.02.01',
			nama: 'Ruang Sidang',
			lantai: 2,
			kapasitas: 36,
			fasilitas: ['Meja Sidang Skripsi', 'Smart TV', 'AC', 'Sound System'],
			qr: 'qr_a10_02_01',
			tipe: 'dosen',
			difabel: false,
			tarif: 0,
			px: 0,
			py: 2
		},
		{
			kode: 'A10.02.02',
			nama: 'Ruang Tata Usaha (TU)',
			lantai: 2,
			kapasitas: 24,
			fasilitas: ['Layanan Administrasi TU', 'Arsip Akademik', 'AC'],
			qr: 'qr_a10_02_02',
			tipe: 'dosen',
			difabel: false,
			tarif: 0,
			px: 1,
			py: 1
		},
		{
			kode: 'A10.02.03',
			nama: 'Ruang Dosen TI & Ruang Bimbingan',
			lantai: 2,
			kapasitas: 28,
			fasilitas: ['Meja Dosen TI', 'Rak Arsip', 'AC', 'Whiteboard'],
			qr: 'qr_a10_02_03',
			tipe: 'dosen',
			difabel: false,
			tarif: 0,
			px: 2,
			py: 0
		},

		// Lantai 3 (8 rooms)
		{
			kode: 'A10.03.05-06',
			nama: 'Kamar Mandi Lt. 3 (A10.03.05-06)',
			lantai: 3,
			kapasitas: 8,
			fasilitas: ['Toilet Mahasiswa', 'Wastafel'],
			qr: 'qr_a10_03_0506',
			tipe: 'fasilitas',
			difabel: false,
			tarif: 0,
			px: 0,
			py: 0
		},
		{
			kode: 'A10.03.07',
			nama: 'Ruang Mekanikal A10.03.07',
			lantai: 3,
			kapasitas: 4,
			fasilitas: ['Panel Listrik & AHU', 'Jaringan Fiber Utama'],
			qr: 'qr_a10_03_07',
			tipe: 'fasilitas',
			difabel: false,
			tarif: 0,
			px: 1,
			py: 0
		},
		{
			kode: 'A10.03.08',
			nama: 'Musholla A10.03.08',
			lantai: 3,
			kapasitas: 35,
			fasilitas: ['Karpet Sholat', 'AC', 'Tempat Wudhu', 'Rak Mukena'],
			qr: 'qr_a10_03_08',
			tipe: 'fasilitas',
			difabel: false,
			tarif: 0,
			px: 2,
			py: 0
		},
		{
			kode: 'A10.03.09',
			nama: 'Laboratorium Riset A10.03.09',
			lantai: 3,
			kapasitas: 30,
			fasilitas: ['Workstation Riset AI', 'Server Lokal', 'AC', 'Proyektor'],
			qr: 'qr_a10_03_09',
			tipe: 'lab',
			difabel: false,
			tarif: 300000,
			px: 3,
			py: 0
		},
		{
			kode: 'A10.03.10-11',
			nama: 'Lab Multimedia A10.03.10 & 11',
			lantai: 3,
			kapasitas: 44,
			fasilitas: ['PC Grafis & Render', 'Green Screen', 'Audio Studio', 'AC'],
			qr: 'qr_a10_03_1011',
			tipe: 'lab',
			difabel: false,
			tarif: 350000,
			px: 4,
			py: 0
		},
		{
			kode: 'A10.03.12-13',
			nama: 'Lab Sistem Informasi A10.03.12 & 13',
			lantai: 3,
			kapasitas: 56,
			fasilitas: ['40 PC Praktikum', 'Proyektor Ganda', 'AC', 'LAN Gigabit'],
			qr: 'qr_a10_03_1213',
			tipe: 'lab',
			difabel: false,
			tarif: 350000,
			px: 5,
			py: 1
		},
		{
			kode: 'A10.03.03-04',
			nama: 'Lab Rekayasa Perangkat Lunak 03 & 04',
			lantai: 3,
			kapasitas: 48,
			fasilitas: ['44 Workstation Dev', 'Smart TV', 'Whiteboard Kaca', 'AC'],
			qr: 'qr_a10_03_0304',
			tipe: 'lab',
			difabel: false,
			tarif: 350000,
			px: 0,
			py: 2
		},
		{
			kode: 'A10.03.01-02',
			nama: 'Lab Jaringan Komputer 01 & 02',
			lantai: 3,
			kapasitas: 44,
			fasilitas: ['Rak Router Cisco/Mikrotik', '40 PC', 'Switch Terkelola', 'AC'],
			qr: 'qr_a10_03_0102',
			tipe: 'lab',
			difabel: false,
			tarif: 350000,
			px: 1,
			py: 2
		},

		// Lantai 4 + Auditorium (7 rooms)
		{
			kode: 'A10.04.01',
			nama: 'Ruang Kuliah A10.04.01',
			lantai: 4,
			kapasitas: 45,
			fasilitas: ['Proyektor', 'AC', 'Whiteboard'],
			qr: 'qr_a10_04_01',
			tipe: 'kelas',
			difabel: false,
			tarif: 0,
			px: 0,
			py: 2
		},
		{
			kode: 'A10.04.03',
			nama: 'Ruang Kuliah A10.04.03',
			lantai: 4,
			kapasitas: 45,
			fasilitas: ['Proyektor', 'AC', 'Whiteboard'],
			qr: 'qr_a10_04_03',
			tipe: 'kelas',
			difabel: false,
			tarif: 0,
			px: 1,
			py: 2
		},
		{
			kode: 'A10.04.05',
			nama: 'Ruang Kuliah A10.04.05',
			lantai: 4,
			kapasitas: 45,
			fasilitas: ['Proyektor', 'AC', 'Whiteboard'],
			qr: 'qr_a10_04_05',
			tipe: 'kelas',
			difabel: false,
			tarif: 0,
			px: 2,
			py: 2
		},
		{
			kode: 'A10.04.07',
			nama: 'Ruang Kuliah A10.04.07',
			lantai: 4,
			kapasitas: 45,
			fasilitas: ['Proyektor', 'AC', 'Whiteboard'],
			qr: 'qr_a10_04_07',
			tipe: 'kelas',
			difabel: false,
			tarif: 0,
			px: 3,
			py: 2
		},
		{
			kode: 'A10.04.09',
			nama: 'Ruang Kuliah A10.04.09',
			lantai: 4,
			kapasitas: 45,
			fasilitas: ['Proyektor', 'AC', 'Whiteboard'],
			qr: 'qr_a10_04_09',
			tipe: 'kelas',
			difabel: false,
			tarif: 0,
			px: 4,
			py: 2
		},
		{
			kode: 'A10.04.11',
			nama: 'Ruang Kuliah A10.04.11',
			lantai: 4,
			kapasitas: 45,
			fasilitas: ['Proyektor', 'AC', 'Whiteboard'],
			qr: 'qr_a10_04_11',
			tipe: 'kelas',
			difabel: false,
			tarif: 0,
			px: 5,
			py: 2
		},
		{
			kode: 'A10.04.020',
			nama: 'Auditorium Utama A10.04.020',
			lantai: 4,
			kapasitas: 200,
			fasilitas: [
				'Panggung Seminar',
				'Sound System Line Array',
				'Dual Laser Proyektor',
				'AC Sentral',
				'Akses Lift Kursi Roda'
			],
			qr: 'qr_a10_04_020',
			tipe: 'auditorium',
			difabel: true,
			tarif: 750000,
			px: 6,
			py: 0
		}
	];

	for (const r of roomsToEnsure) {
		await sql`
			INSERT INTO ruang (
				gedung, kode_ruang, nama_ruang, lantai, kapasitas, fasilitas,
				kunci_qr, aktif, tipe_ruang, ramah_difabel, tarif_sewa, posisi_x, posisi_y
			)
			VALUES (
				'A10', ${r.kode}, ${r.nama}, ${r.lantai}, ${r.kapasitas}, ${r.fasilitas},
				${r.qr}, TRUE, ${r.tipe}, ${r.difabel}, ${r.tarif}, ${r.px}, ${r.py}
			)
			ON CONFLICT (kode_ruang) DO UPDATE SET
				nama_ruang = EXCLUDED.nama_ruang,
				lantai = EXCLUDED.lantai,
				kapasitas = EXCLUDED.kapasitas,
				fasilitas = EXCLUDED.fasilitas,
				kunci_qr = EXCLUDED.kunci_qr,
				aktif = TRUE,
				tipe_ruang = EXCLUDED.tipe_ruang,
				ramah_difabel = EXCLUDED.ramah_difabel,
				tarif_sewa = EXCLUDED.tarif_sewa,
				posisi_x = EXCLUDED.posisi_x,
				posisi_y = EXCLUDED.posisi_y
		`;
	}

	const superadminHash = hashPassword('superadmin123');
	await sql`
		INSERT INTO pengguna (nama_lengkap, email, password_hash, peran, prodi, xp)
		VALUES ('Superadmin A10', 'superadmin@unesa.ac.id', ${superadminHash}, 'superadmin', 'Teknik Informatika', 500)
		ON CONFLICT (email) DO NOTHING
	`;

	const count = await sql`SELECT count(*)::int AS total FROM ruang WHERE aktif = TRUE`;
	console.log('Migration complete. Active rooms:', count[0].total);
	await sql.end();
}

migrate().catch((err) => {
	console.error('Migration failed:', err);
	process.exit(1);
});
