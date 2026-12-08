import postgres from 'postgres';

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
		ADD COLUMN IF NOT EXISTS posisi_y SMALLINT NOT NULL DEFAULT 1
	`;

	await sql`
		ALTER TABLE pengguna
		ADD COLUMN IF NOT EXISTS xp INTEGER NOT NULL DEFAULT 0,
		ADD COLUMN IF NOT EXISTS avatar_config JSONB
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

	const roomsToEnsure = [
		{
			kode: 'A10-101',
			nama: 'Ruang Kuliah 101',
			lantai: 1,
			kapasitas: 40,
			fasilitas: ['Proyektor', 'AC', 'Whiteboard', 'Jalur Kursi Roda'],
			qr: 'qr_a10_101',
			tipe: 'kelas',
			difabel: true,
			tarif: 0,
			px: 0,
			py: 0
		},
		{
			kode: 'A10-102',
			nama: 'Ruang Kuliah Inklusi 102',
			lantai: 1,
			kapasitas: 38,
			fasilitas: ['Proyektor', 'AC', 'Pintu Lebar Ramp', 'Meja Aksesibel'],
			qr: 'qr_a10_102',
			tipe: 'kelas',
			difabel: true,
			tarif: 0,
			px: 1,
			py: 0
		},
		{
			kode: 'A10-103',
			nama: 'Lab Sistem Digital & IoT',
			lantai: 1,
			kapasitas: 32,
			fasilitas: ['Workstation', 'AC', 'Smart TV', 'Jalur Kursi Roda'],
			qr: 'qr_a10_103',
			tipe: 'lab',
			difabel: true,
			tarif: 250000,
			px: 2,
			py: 0
		},
		{
			kode: 'A10-201',
			nama: 'Lab Pemrograman & RPL',
			lantai: 2,
			kapasitas: 40,
			fasilitas: ['PC High-Spec', 'Proyektor', 'AC', 'LAN Gigabit'],
			qr: 'qr_a10_201',
			tipe: 'lab',
			difabel: false,
			tarif: 300000,
			px: 0,
			py: 0
		},
		{
			kode: 'A10-205',
			nama: 'Lab Basis Data 205',
			lantai: 2,
			kapasitas: 36,
			fasilitas: ['Komputer', 'Proyektor', 'AC'],
			qr: 'qr_a10_205',
			tipe: 'lab',
			difabel: false,
			tarif: 300000,
			px: 1,
			py: 0
		},
		{
			kode: 'A10-206',
			nama: 'Ruang Diskusi & Riset AI',
			lantai: 2,
			kapasitas: 28,
			fasilitas: ['Smartboard', 'AC', 'Colokan Meja'],
			qr: 'qr_a10_206',
			tipe: 'kelas',
			difabel: false,
			tarif: 0,
			px: 2,
			py: 0
		},
		{
			kode: 'A10-301',
			nama: 'Lab Jaringan & Keamanan Siber',
			lantai: 3,
			kapasitas: 36,
			fasilitas: ['Rack Server', 'Proyektor', 'AC'],
			qr: 'qr_a10_301',
			tipe: 'lab',
			difabel: false,
			tarif: 300000,
			px: 0,
			py: 0
		},
		{
			kode: 'A10-303',
			nama: 'Ruang Kuliah 303',
			lantai: 3,
			kapasitas: 45,
			fasilitas: ['Proyektor', 'AC', 'Colokan'],
			qr: 'qr_a10_303',
			tipe: 'kelas',
			difabel: false,
			tarif: 0,
			px: 1,
			py: 0
		},
		{
			kode: 'A10-305',
			nama: 'Studio Multimedia & Game Dev',
			lantai: 3,
			kapasitas: 34,
			fasilitas: ['GPU Workstation', 'Audio Monitor', 'AC'],
			qr: 'qr_a10_305',
			tipe: 'lab',
			difabel: false,
			tarif: 350000,
			px: 2,
			py: 0
		},
		{
			kode: 'A10-401',
			nama: 'Ruang Kuliah 401',
			lantai: 4,
			kapasitas: 45,
			fasilitas: ['Proyektor', 'AC', 'Whiteboard'],
			qr: 'qr_a10_401',
			tipe: 'kelas',
			difabel: false,
			tarif: 0,
			px: 0,
			py: 0
		},
		{
			kode: 'A10-403',
			nama: 'Ruang Kuliah 403',
			lantai: 4,
			kapasitas: 40,
			fasilitas: ['Proyektor', 'AC', 'Colokan'],
			qr: 'qr_a10_403',
			tipe: 'kelas',
			difabel: false,
			tarif: 0,
			px: 1,
			py: 0
		},
		{
			kode: 'A10-AUD',
			nama: 'Auditorium Utama Gedung A10',
			lantai: 4,
			kapasitas: 180,
			fasilitas: ['Panggung Utama', 'Sound System Line Array', 'Dual Laser Proyektor', 'AC Sentral', 'Akses Lift Difabel'],
			qr: 'qr_a10_aud',
			tipe: 'auditorium',
			difabel: true,
			tarif: 750000,
			px: 2,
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
				tipe_ruang = EXCLUDED.tipe_ruang,
				ramah_difabel = EXCLUDED.ramah_difabel,
				tarif_sewa = EXCLUDED.tarif_sewa,
				posisi_x = EXCLUDED.posisi_x,
				posisi_y = EXCLUDED.posisi_y
		`;
	}

	const count = await sql`SELECT count(*)::int AS total FROM ruang WHERE aktif = TRUE`;
	console.log('Migration complete. Active rooms:', count[0].total);
	await sql.end();
}

migrate().catch((err) => {
	console.error('Migration failed:', err);
	process.exit(1);
});
