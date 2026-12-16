import test from 'node:test';
import assert from 'node:assert/strict';

import {
	buildSystemInstruction,
	cleanSpokenReply,
	filterAssistantRooms,
	inferInteractiveIntent,
	sanitizeHistory
} from '../src/lib/server/assistantHelpers.js';

const SAMPLE_ROOMS = [
	{
		id_ruang: 1,
		kode_ruang: 'A10.01.05',
		nama_ruang: 'Gudang Lt. 1',
		tipe_ruang: 'fasilitas',
		lantai: 1,
		kapasitas: 8,
		status_ruang: 'kosong',
		ramah_difabel: true,
		tarif_sewa: 0,
		avg_rating: 0,
		jumlah_ulasan: 0,
		fasilitas: ['Penyimpanan'],
		occupants: []
	},
	{
		id_ruang: 2,
		kode_ruang: 'A10.01.19',
		nama_ruang: 'Smart Classroom Utama A10.01.19',
		tipe_ruang: 'kelas',
		lantai: 1,
		kapasitas: 50,
		status_ruang: 'kosong',
		ramah_difabel: true,
		tarif_sewa: 250000,
		avg_rating: 4.9,
		jumlah_ulasan: 12,
		fasilitas: ['Dual Smartboard', 'AC'],
		occupants: []
	},
	{
		id_ruang: 3,
		kode_ruang: 'A10.01.13',
		nama_ruang: 'Ruang Kuliah A10.01.13',
		tipe_ruang: 'kelas',
		lantai: 1,
		kapasitas: 40,
		status_ruang: 'kosong',
		ramah_difabel: true,
		tarif_sewa: 0,
		avg_rating: 4.2,
		jumlah_ulasan: 5,
		fasilitas: ['Proyektor', 'AC'],
		occupants: []
	},
	{
		id_ruang: 4,
		kode_ruang: 'A10.02.01',
		nama_ruang: 'Ruang Dosen TI',
		tipe_ruang: 'dosen',
		lantai: 2,
		kapasitas: 20,
		status_ruang: 'kosong',
		ramah_difabel: false,
		tarif_sewa: 0,
		avg_rating: 0,
		jumlah_ulasan: 0,
		fasilitas: ['Meja Kerja'],
		occupants: []
	},
	{
		id_ruang: 5,
		kode_ruang: 'A10.03.05',
		nama_ruang: 'Kamar Mandi Lt. 3',
		tipe_ruang: 'fasilitas',
		lantai: 3,
		kapasitas: 6,
		status_ruang: 'kosong',
		ramah_difabel: false,
		tarif_sewa: 0,
		avg_rating: 0,
		jumlah_ulasan: 0,
		fasilitas: ['Sanitasi'],
		occupants: []
	},
	{
		id_ruang: 6,
		kode_ruang: 'A10.03.01',
		nama_ruang: 'Lab Komputasi',
		tipe_ruang: 'lab',
		lantai: 3,
		kapasitas: 35,
		status_ruang: 'kosong',
		ramah_difabel: false,
		tarif_sewa: 0,
		avg_rating: 4.7,
		jumlah_ulasan: 8,
		fasilitas: ['PC High-Spec'],
		occupants: []
	},
	{
		id_ruang: 7,
		kode_ruang: 'A10.04.20',
		nama_ruang: 'Auditorium Gedung A10',
		tipe_ruang: 'auditorium',
		lantai: 4,
		kapasitas: 180,
		status_ruang: 'kosong',
		ramah_difabel: false,
		tarif_sewa: 2500000,
		avg_rating: 4.8,
		jumlah_ulasan: 15,
		fasilitas: ['LED Videotron', 'Sound System'],
		occupants: []
	}
];

test('filterAssistantRooms excludes Lantai 2 dosen and fasilitas rooms (Gudang/Toilet) for general class queries', () => {
	const l1 = filterAssistantRooms(SAMPLE_ROOMS, 'carikan kelas kosong lantai 1');
	assert.equal(
		l1.matches.some((r) => r.tipe_ruang === 'fasilitas' || r.lantai === 2),
		false
	);
	assert.deepEqual(
		l1.matches.map((r) => r.kode_ruang),
		['A10.01.19', 'A10.01.13']
	);

	const general = filterAssistantRooms(SAMPLE_ROOMS, 'ada ruang kosong apa saja?');
	assert.equal(
		general.matches.some((r) => r.kode_ruang === 'A10.02.01' || r.kode_ruang === 'A10.03.05'),
		false
	);
});

test('filterAssistantRooms surfaces dosen or fasilitas rooms when explicitly requested', () => {
	const dosen = filterAssistantRooms(SAMPLE_ROOMS, 'dimana ruang dosen lantai 2?');
	assert.equal(dosen.matches.some((r) => r.kode_ruang === 'A10.02.01'), true);

	const toilet = filterAssistantRooms(SAMPLE_ROOMS, 'dimana kamar mandi lantai 3?');
	assert.equal(toilet.matches.some((r) => r.kode_ruang === 'A10.03.05'), true);
});

test('filterAssistantRooms sorts by highest rating when user asks for top-rated or recommended rooms', () => {
	const rated = filterAssistantRooms(SAMPLE_ROOMS, 'rekomendasi ruang rating terbaik di gedung a10');
	assert.equal(rated.wantTopRated, true);
	assert.equal(rated.matches[0].kode_ruang, 'A10.01.19');
	assert.equal(rated.matches[1].kode_ruang, 'A10.04.20');
});

test('buildSystemInstruction includes live ratings, booking eligibility, user context, and zero em-dashes', () => {
	const instruction = buildSystemInstruction(SAMPLE_ROOMS, [], {
		persona: 'female',
		user: { nama_lengkap: 'Siti Mahasiswa', peran: 'mahasiswa', xp: 95 },
		invoices: [{ status_bayar: 'menunggu' }, { status_bayar: 'lunas' }],
		tickets: [{ status_tiket: 'terbuka' }]
	});

	assert.equal(instruction.includes('\u2014'), false);
	assert.match(instruction, /rating 4\.9\/5 \(12 ulasan\)/);
	assert.match(instruction, /tidak dapat dibooking/);
	assert.match(instruction, /Siti Mahasiswa/);
	assert.match(instruction, /95 XP/);
	assert.match(instruction, /1 tagihan sewa menunggu pembayaran/);
});

test('inferInteractiveIntent detects rating, rental, a11y, floor, and room navigation cleanly', () => {
	const topIntent = inferInteractiveIntent('rekomendasi ruang terbaik', null, false, false, [
		SAMPLE_ROOMS[1]
	]);
	assert.equal(topIntent.emotion, 'happy');

	const auditIntent = inferInteractiveIntent('mau sewa auditorium', null, false, true, [
		SAMPLE_ROOMS[6]
	]);
	assert.deepEqual(auditIntent.action, { type: 'focus_floor', floor: 'auditorium' });

	const clean = cleanSpokenReply('**Halo** \u2014 `A10.01.19` kosong.\nSilakan cek!');
	assert.equal(clean, 'Halo , A10.01.19 kosong. Silakan cek!');

	const hist = sanitizeHistory([
		{ role: 'invalid', text: 'drop' },
		{ role: 'user', text: 'halo' }
	]);
	assert.deepEqual(hist, [{ role: 'user', text: 'halo' }]);
});
