import { json } from '@sveltejs/kit';
import { getDefaultGeminiClient } from '#lib/server/gemini.js';
import { getCampusSnapshot } from '#lib/server/lyfeeax.js';

const MAX_QUERY_CHARS = 500;
const MAX_HISTORY_TURNS = 6;
const MAX_HISTORY_TEXT_CHARS = 400;

const wibTimeFormatter = new Intl.DateTimeFormat('id-ID', {
	timeZone: 'Asia/Jakarta',
	hour: '2-digit',
	minute: '2-digit',
	hour12: false
});

/**
 * @param {unknown} rawHistory
 * @returns {Array<{ role: 'user' | 'assistant', text: string }>}
 */
function sanitizeHistory(rawHistory) {
	if (!Array.isArray(rawHistory)) return [];
	/** @type {Array<{ role: 'user' | 'assistant', text: string }>} */
	const clean = [];
	for (const item of rawHistory) {
		if (!item || typeof item !== 'object') continue;
		const entry = /** @type {{ role?: unknown, text?: unknown }} */ (item);
		if ((entry.role !== 'user' && entry.role !== 'assistant') || typeof entry.text !== 'string') {
			continue;
		}
		const text = entry.text.trim().slice(0, MAX_HISTORY_TEXT_CHARS);
		if (!text) continue;
		clean.push({ role: entry.role, text });
	}
	return clean.slice(-MAX_HISTORY_TURNS);
}

/**
 * @param {unknown} value
 */
function formatTimeWib(value) {
	if (!value) return '-';
	const date = value instanceof Date ? value : new Date(String(value));
	if (Number.isNaN(date.getTime())) return '-';
	return wibTimeFormatter.format(date);
}

/**
 * @param {string} text
 */
function cleanSpokenReply(text) {
	return text
		.replace(/\u2014/g, ', ')
		.replace(/[*`#]/g, '')
		.replace(/[ \t]*\n+[ \t]*/g, ' ')
		.trim();
}

/**
 * @param {Array<Record<string, any>>} rooms
 * @param {Array<Record<string, any>>} todayBookings
 * @param {'female' | 'male'} [persona]
 */
function buildSystemInstruction(rooms, todayBookings, persona = 'female') {
	const roomLines = rooms
		.map((r) => {
			const occupants = Array.isArray(r.occupants) ? r.occupants.length : 0;
			const facilities = Array.isArray(r.fasilitas)
				? r.fasilitas.join(', ')
				: r.fasilitas
					? String(r.fasilitas)
					: 'standar';
			const tariff = Number(r.tarif_sewa) > 0 ? `Rp${Number(r.tarif_sewa)}` : 'gratis untuk kuliah';
			return `${r.kode_ruang} (${r.nama_ruang}, tipe ${r.tipe_ruang}, Lantai ${r.lantai}, kapasitas ${r.kapasitas} kursi, status ${r.status_ruang}, penghuni aktif ${occupants}, ramah difabel ${r.ramah_difabel ? 'ya' : 'tidak'}, sewa ${tariff}, fasilitas: ${facilities})`;
		})
		.join('\n');

	const bookingLines = todayBookings
		.slice(0, 12)
		.map((b) => {
			const start = formatTimeWib(b.waktu_mulai);
			const end = formatTimeWib(b.waktu_selesai);
			const label = b.nama_matkul || b.catatan || b.jenis || 'kegiatan';
			return `${b.kode_ruang} (${start}-${end} WIB, ${label}, status ${b.status})`;
		})
		.join('\n');

	const personaLine =
		persona === 'male'
			? 'Kamu adalah Axa, teman cowok mahasiswa Teknik Informatika UNESA yang ramah, santai, cerdas, dan siap bantu navigasi Gedung A10.'
			: 'Kamu adalah Lyfee, teman cewek mahasiswa Teknik Informatika UNESA yang ceria, imut, hangat, antusias, dan ramah saat berbicara.';

	return [
		personaLine,
		'Jawab dalam Bahasa Indonesia lisan yang natural seperti suara orang sungguhan saat mengobrol, bukan teks kaku.',
		'Jawab singkat dan padat dalam 1 sampai 2 kalimat pendek (maksimal 28 kata) tanpa bullet, daftar bernomor, atau emoji.',
		'Ajak pengguna berinteraksi secara alami bila relevan (misalnya menawarkan memandu ke lantai terkait atau membuka ruangan di denah 3D).',
		'Jangan gunakan simbol markdown seperti *, #, `, atau tanda pisah em-dash.',
		'Gunakan hanya data realtime Gedung A10 berikut dan riwayat percakapan untuk menjawab:',
		'',
		'Daftar Ruang Gedung A10:',
		roomLines || 'Belum ada data ruang.',
		'',
		'Jadwal dan Peminjaman Terdekat:',
		bookingLines || 'Belum ada jadwal aktif terdekat.'
	].join('\n');
}

/**
 * Derive an interactive UI action & chibi emotion from the user query and matched rooms.
 * @param {string} q
 * @param {number | null} targetFloor
 * @param {boolean} wantA11y
 * @param {boolean} wantAudit
 * @param {Array<Record<string, any>>} suggestions
 */
function inferInteractiveIntent(q, targetFloor, wantA11y, wantAudit, suggestions) {
	if (q.includes('avatar') || q.includes('karakter') || q.includes('ganti baju')) {
		return { emotion: 'winking', action: { type: 'open_avatar_customizer' } };
	}
	if (q.includes('menu aksesibilitas') || q.includes('disleksia') || q.includes('kontras') || q.includes('perbesar teks')) {
		return { emotion: 'focused', action: { type: 'open_a11y_panel' } };
	}
	if (wantA11y) {
		return { emotion: 'happy', action: { type: 'toggle_a11y', enabled: true } };
	}
	if (wantAudit) {
		return { emotion: 'happy', action: { type: 'focus_floor', floor: 'auditorium' } };
	}
	if (q.includes('eksterior') || q.includes('gedung luar') || q.includes('tampak luar')) {
		return { emotion: 'happy', action: { type: 'focus_floor', floor: '3d' } };
	}
	if (suggestions.length > 0 && (q.includes('buka') || q.includes('tunjuk') || q.includes('lihat') || q.includes('antar'))) {
		const top = suggestions[0];
		return {
			emotion: 'happy',
			action: {
				type: 'focus_room',
				kode_ruang: top.kode_ruang,
				lantai: top.lantai,
				tipe_ruang: top.tipe_ruang
			}
		};
	}
	if (targetFloor) {
		return { emotion: 'happy', action: { type: 'focus_floor', floor: String(targetFloor) } };
	}
	return { emotion: suggestions.length > 0 ? 'happy' : 'thinking', action: null };
}

export async function POST({ request, locals }) {
	try {
		/** @type {Record<string, any> | null} */
		let body = null;
		try {
			body = await request.json();
		} catch {
			return json({ ok: false, reply: 'Format permintaan tidak valid.' }, { status: 400 });
		}

		const query = typeof body?.query === 'string' ? body.query.trim().slice(0, MAX_QUERY_CHARS) : '';
		if (!query) {
			return json({ ok: false, reply: 'Tuliskan pertanyaan ruang yang ingin dicari.' }, { status: 400 });
		}

		const history = sanitizeHistory(body?.history);
		const persona = body?.persona === 'male' ? 'male' : 'female';

		const snapshot = await getCampusSnapshot(
			locals.user?.id_pengguna ?? null,
			locals.user?.peran ?? null
		);
		const rooms = snapshot.rooms;
		const q = query.toLowerCase();

		const floorMatch = q.match(/(?:lantai|lt\.?)\s*([1-4])/);
		const targetFloor = floorMatch ? Number(floorMatch[1]) : null;
		const wantA11y = q.includes('kursi roda') || q.includes('difabel') || q.includes('akses') || q.includes('inklusi');
		const wantAudit = q.includes('auditorium') || q.includes('seminar') || q.includes('acara') || q.includes('sewa');
		const wantLab = q.includes('lab') || q.includes('komputer') || q.includes('pc');
		const capMatch = q.match(/(\d+)\s*(orang|mhs|mahasiswa|kursi)/);
		const minCap = capMatch ? Number(capMatch[1]) : 0;

		let matches = rooms.filter((r) => r.status_ruang === 'kosong');
		if (targetFloor) matches = matches.filter((r) => Number(r.lantai) === targetFloor);
		if (wantA11y) matches = matches.filter((r) => r.ramah_difabel);
		if (wantAudit) matches = matches.filter((r) => r.tipe_ruang === 'auditorium' || r.tarif_sewa > 0);
		if (wantLab) matches = matches.filter((r) => r.tipe_ruang === 'lab');
		if (minCap > 0) matches = matches.filter((r) => r.kapasitas >= minCap);

		const suggestions = matches.slice(0, 3).map((r) => ({
			id_ruang: r.id_ruang,
			kode_ruang: r.kode_ruang,
			nama_ruang: r.nama_ruang,
			lantai: r.lantai,
			kapasitas: r.kapasitas,
			tipe_ruang: r.tipe_ruang
		}));

		const intent = inferInteractiveIntent(q, targetFloor, wantA11y, wantAudit, suggestions);
		const systemInstruction = buildSystemInstruction(rooms, snapshot.todayBookings ?? [], persona);
		const aiResult = await getDefaultGeminiClient().generateReply({
			systemInstruction,
			query,
			history
		});

		if (aiResult.ok && aiResult.text) {
			const cleanReply = cleanSpokenReply(aiResult.text);
			if (cleanReply) {
				return json({
					ok: true,
					source: 'gemini',
					reply: cleanReply,
					suggestions,
					emotion: intent.emotion,
					action: intent.action,
					meta: {
						model: aiResult.model,
						keySlot: aiResult.keySlot,
						persona
					}
				});
			}
		}

		let reply = '';
		if (matches.length === 0) {
			const totalOpen = rooms.filter((r) => r.status_ruang === 'kosong').length;
			reply = `Belum ada ruang kosong yang persis cocok dengan filter tersebut. Saat ini ada ${totalOpen} ruang kosong lain di Gedung A10 yang bisa Anda pilih di peta.`;
		} else {
			const listText = matches
				.slice(0, 3)
				.map((r) => `${r.kode_ruang} (${r.nama_ruang}, Lt.${r.lantai}, ${r.kapasitas} kursi)`)
				.join(', ');
			reply = `Ditemukan ${matches.length} ruang kosong yang sesuai dari database Gedung A10: ${listText}. Klik kartu ruang di bawah untuk membukanya langsung di denah.`;
		}

		return json({
			ok: true,
			source: 'database',
			reply,
			suggestions,
			emotion: intent.emotion,
			action: intent.action
		});
	} catch (err) {
		console.error('Asisten ruang gagal memproses:', err);
		return json(
			{ ok: false, reply: 'Gagal memeriksa ketersediaan ruang dari database.' },
			{ status: 500 }
		);
	}
}
