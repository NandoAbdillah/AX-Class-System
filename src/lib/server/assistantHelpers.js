import { isFacilityAdminRole } from '#lib/roles.js';
import { isRoomBookableForClass } from './validators.js';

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
export function sanitizeHistory(rawHistory) {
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
export function formatTimeWib(value) {
	if (!value) return '-';
	const date = value instanceof Date ? value : new Date(String(value));
	if (Number.isNaN(date.getTime())) return '-';
	return wibTimeFormatter.format(date);
}

/**
 * Strip markdown tokens, em-dashes, and line breaks for natural TTS speech output.
 * @param {string} text
 */
export function cleanSpokenReply(text) {
	return text
		.replace(/\u2014/g, ', ')
		.replace(/[*`#]/g, '')
		.replace(/[ \t]*\n+[ \t]*/g, ' ')
		.replace(/[ \t]{2,}/g, ' ')
		.trim();
}

/**
 * Filter live campus rooms consistently with booking eligibility rules and AI query intent.
 * @param {Array<Record<string, any>>} rooms
 * @param {string} query
 */
export function filterAssistantRooms(rooms, query) {
	const q = String(query ?? '').toLowerCase();
	const floorMatch = q.match(/(?:lantai|lt\.?)\s*([1-4])/);
	const targetFloor = floorMatch ? Number(floorMatch[1]) : null;
	const wantA11y = q.includes('kursi roda') || q.includes('difabel') || q.includes('akses') || q.includes('inklusi');
	const wantAudit = q.includes('auditorium') || q.includes('seminar') || q.includes('acara') || q.includes('sewa');
	const wantLab = q.includes('lab') || q.includes('komputer') || q.includes('pc');
	const wantTopRated =
		q.includes('rating') || q.includes('terbaik') || q.includes('rekomendasi') || q.includes('paling bagus');
	const wantDosen = q.includes('dosen') || targetFloor === 2;
	const wantFacility =
		q.includes('toilet') ||
		q.includes('kamar mandi') ||
		q.includes('wc') ||
		q.includes('gudang') ||
		q.includes('mushola') ||
		q.includes('musholla') ||
		q.includes('lift') ||
		q.includes('fasilitas');
	const capMatch = q.match(/(\d+)\s*(orang|mhs|mahasiswa|kursi)/);
	const minCap = capMatch ? Number(capMatch[1]) : 0;

	let matches = rooms.filter((r) => r.status_ruang === 'kosong');

	if (targetFloor) {
		matches = matches.filter((r) => Number(r.lantai) === targetFloor);
	}

	if (!wantFacility && !wantDosen) {
		matches = matches.filter((r) => isRoomBookableForClass(r));
	} else if (wantFacility) {
		matches = matches.filter((r) => r.tipe_ruang === 'fasilitas');
	} else if (wantDosen && targetFloor !== 2) {
		matches = matches.filter((r) => r.tipe_ruang === 'dosen' || Number(r.lantai) === 2);
	}

	if (wantA11y) matches = matches.filter((r) => r.ramah_difabel);
	if (wantAudit) matches = matches.filter((r) => r.tipe_ruang === 'auditorium' || Number(r.tarif_sewa) > 0);
	if (wantLab) matches = matches.filter((r) => r.tipe_ruang === 'lab');
	if (minCap > 0) matches = matches.filter((r) => Number(r.kapasitas) >= minCap);

	if (wantTopRated) {
		matches = [...matches].sort(
			(a, b) =>
				Number(b.avg_rating ?? 0) - Number(a.avg_rating ?? 0) ||
				Number(b.jumlah_ulasan ?? 0) - Number(a.jumlah_ulasan ?? 0)
		);
	}

	return {
		matches,
		targetFloor,
		wantA11y,
		wantAudit,
		wantTopRated
	};
}

/**
 * Build grounded Gemini system prompt synchronized with DB ratings, booking rules, and user state.
 * @param {Array<Record<string, any>>} rooms
 * @param {Array<Record<string, any>>} todayBookings
 * @param {'female' | 'male' | {
 *   persona?: 'female' | 'male',
 *   user?: Record<string, any> | null,
 *   invoices?: Array<Record<string, any>>,
 *   tickets?: Array<Record<string, any>>
 * }} [options]
 */
export function buildSystemInstruction(rooms, todayBookings, options = 'female') {
	const opts = typeof options === 'string' ? { persona: options } : (options ?? {});
	const persona = opts.persona === 'male' ? 'male' : 'female';
	const user = opts.user ?? null;
	const invoices = Array.isArray(opts.invoices) ? opts.invoices : [];
	const tickets = Array.isArray(opts.tickets) ? opts.tickets : [];

	const roomLines = rooms
		.map((r) => {
			const occupants = Array.isArray(r.occupants) ? r.occupants.length : 0;
			const facilities = Array.isArray(r.fasilitas)
				? r.fasilitas.join(', ')
				: r.fasilitas
					? String(r.fasilitas)
					: 'standar';
			const tariff = Number(r.tarif_sewa) > 0 ? `Rp${Number(r.tarif_sewa)}` : 'gratis untuk kuliah';
			const bookableNote = isRoomBookableForClass(r) ? 'bisa dibooking/disewa' : 'tidak dapat dibooking';
			const ulasanCount = Number(r.jumlah_ulasan ?? 0);
			const ratingText =
				ulasanCount > 0
					? `rating ${Number(r.avg_rating ?? 0)}/5 (${ulasanCount} ulasan)`
					: 'belum ada ulasan';
			return `${r.kode_ruang} (${r.nama_ruang}, tipe ${r.tipe_ruang}, Lantai ${r.lantai}, kapasitas ${r.kapasitas} kursi, status ${r.status_ruang}, ${bookableNote}, ${ratingText}, penghuni aktif ${occupants}, ramah difabel ${r.ramah_difabel ? 'ya' : 'tidak'}, sewa ${tariff}, fasilitas: ${facilities})`;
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

	const unpaidCount = invoices.filter((i) => i.status_bayar === 'menunggu').length;
	const openTicketsCount = tickets.filter((t) => t.status_tiket === 'terbuka').length;
	const userLines = [];
	if (user) {
		userLines.push(
			`Pengguna aktif: ${user.nama_lengkap} (peran ${user.peran}, ${Number(user.xp ?? 0)} XP).`
		);
		if (unpaidCount > 0) {
			userLines.push(`Pengguna memiliki ${unpaidCount} tagihan sewa menunggu pembayaran.`);
		}
		if (isFacilityAdminRole(user.peran) && openTicketsCount > 0) {
			userLines.push(`Terdapat ${openTicketsCount} tiket perbaikan fasilitas berstatus terbuka.`);
		}
	}

	return [
		personaLine,
		'Jawab dalam Bahasa Indonesia lisan yang natural seperti suara orang sungguhan saat mengobrol, bukan teks kaku.',
		'Jawab singkat dan padat dalam 1 sampai 2 kalimat pendek (maksimal 28 kata) tanpa bullet, daftar bernomor, atau emoji.',
		'Jangan pernah merekomendasikan Lantai 2 (ruang dosen) atau area fasilitas (gudang/kamar mandi/mushola) untuk booking kelas atau sewa acara.',
		'Ajak pengguna berinteraksi secara alami bila relevan (misalnya menawarkan memandu ke lantai terkait atau membuka ruangan di denah 3D).',
		'Jangan gunakan simbol markdown seperti *, #, `, atau tanda pisah em-dash.',
		'Gunakan hanya data realtime Gedung A10 berikut dan riwayat percakapan untuk menjawab:',
		...(userLines.length > 0 ? ['', 'Status Pengguna:', ...userLines] : []),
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
export function inferInteractiveIntent(q, targetFloor, wantA11y, wantAudit, suggestions) {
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
	if (
		suggestions.length > 0 &&
		(q.includes('buka') || q.includes('tunjuk') || q.includes('lihat') || q.includes('antar'))
	) {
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
