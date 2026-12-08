/**
 * A10-BOT dialogue bank: state captions, command responses, and idle barks.
 *
 * Facts about Gedung A10 stay general and safe (no floor counts, capacity, or
 * schedules are invented here). Dynamic commands keep their live results in
 * the Lab console; the `response` strings below are the intro/answer lines.
 */
import type { AssistantState } from '../types';

/** One line per FSM state; the Lab and dock use these as captions. */
export const STATE_CAPTIONS: Record<AssistantState, string> = {
	IDLE_BREATHE: 'A10-BOT standby: napas piksel stabil, antrean perintah kosong.',
	IDLE_BLINK: 'Kedip cepat: buffer mata disegarkan, tidak ada frame yang hilang.',
	REACT_EQUIP: 'Item baru terpasang! Layer avatar di-resolve ulang dan sprite di-reload.',
	THINK_ANALYZE:
		'Mode analisis: memilah kompleksitas, menimbang trade-off, lalu memilih jalur paling sederhana.',
	TALK_TYPEWRITER: 'Kanal suara aktif: satu karakter per tick, mulut piksel ikut berdenyut.',
	WAVE_GREET: 'Sapaan dari A10-BOT. Selamat datang di Sprite & Animation Lab!',
	CELEBRATE_SUCCESS: 'Build hijau: semua test lulus, tidak ada warning baru.',
	WALK_PATROL: 'Patroli koridor A10: ping-pong kiri-kanan sampai ada perintah baru.'
};

export interface DialogueCommand {
	name: string;
	description: string;
	/** Intro line; the Lab console appends live results for dynamic commands. */
	response: string;
}

export const COMMANDS: DialogueCommand[] = [
	{
		name: '/check-rig',
		description: 'Validasi tiap layer avatar ke manifest + cek HTTP HEAD.',
		response:
			'Rig check jalan: tiap layer di-resolve, dicocokkan ke manifest, lalu di-ping lewat HTTP HEAD.'
	},
	{
		name: '/export-sprite',
		description: 'Render sprite strip PNG dari state aktif.',
		response:
			'Merender sprite strip dari state aktif: tiap frame digambar di canvas transparan, lalu diunduh sebagai PNG.'
	},
	{
		name: '/campus-info',
		description: 'Info singkat Gedung A10 dan Informatika UNESA.',
		response:
			'Gedung A10 adalah markas Teknik Informatika UNESA di Kampus Ketintang, Surabaya. Kelas, praktikum, dan diskusi proyek berjalan berdampingan di sini; studio piksel ini salah satu sudutnya.'
	},
	{
		name: '/random-pose',
		description: 'Putar roda pose: satu state acak dimainkan.',
		response: 'Roda pose diputar...'
	}
];

/** Commands offered by autocomplete, including the meta `/help`. */
export const COMMAND_HINTS: { name: string; description: string }[] = [
	...COMMANDS.map(({ name, description }) => ({ name, description })),
	{ name: '/help', description: 'Tampilkan daftar command.' }
];

export const HELP_RESPONSE = [
	'Daftar command A10-BOT:',
	...COMMAND_HINTS.map((hint) => `  ${hint.name.padEnd(14)} ${hint.description}`)
].join('\n');

const commandByName = new Map(COMMANDS.map((command) => [command.name, command]));

/** Static part of a command reply; unknown commands get a `/help` hint. */
export function commandResponse(name: string): string {
	if (name === '/help') return HELP_RESPONSE;
	return (
		commandByName.get(name)?.response ??
		`Command "${name}" tidak dikenal. Coba /help untuk daftar command.`
	);
}

export const IDLE_BARKS: string[] = [
	'Tip: ketik "/" di console untuk lihat command yang tersedia.',
	'Semua layer di-resolve dari manifest yang sama. Tidak ada path duplikat.',
	'Frame stabil. Kalau animasi terasa aneh, cek speed dan stepped mode.',
	'Gedung A10 ramai sore ini. Antrean praktikum panjang, tapi server tetap dingin.',
	'Sprite strip itu atlas horizontal: satu baris, N frame, transparan.',
	'Kalau layout bergeser, itu tanda kamu menganimasikan width/height, bukan transform.',
	'Reduced motion bukan mode rusak: pose dibekukan, teks tetap jalan.',
	'A10-BOT standby. Kopi: opsional. Baterai: tak terbatas.'
];

/** Pick an idle bark; pass a seeded rng for deterministic tests. */
export function pickIdleBark(rng: () => number = Math.random): string {
	return IDLE_BARKS[Math.min(IDLE_BARKS.length - 1, Math.floor(rng() * IDLE_BARKS.length))];
}
