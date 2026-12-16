import { json } from '@sveltejs/kit';
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';
import { selectNeuralVoiceProfile } from '#lib/server/ttsProfile.js';
import { normalizeIndonesianForSpeech } from '#lib/voice/indonesianTextNormalizer.ts';

const MAX_TEXT_CHARS = 600;
const MAX_CACHE_ENTRIES = 48;
/** @type {Map<string, Uint8Array>} */
const audioCache = new Map();

/**
 * @param {string} key
 * @param {Uint8Array} data
 */
function putCache(key, data) {
	if (audioCache.size >= MAX_CACHE_ENTRIES) {
		const oldest = audioCache.keys().next().value;
		if (oldest !== undefined) audioCache.delete(oldest);
	}
	audioCache.set(key, data);
}

export async function POST({ request }) {
	/** @type {Record<string, unknown> | null} */
	let body = null;
	try {
		body = await request.json();
	} catch {
		return json({ ok: false, error: 'Payload tidak valid.' }, { status: 400 });
	}

	const rawText = typeof body?.text === 'string' ? body.text.trim().slice(0, MAX_TEXT_CHARS) : '';
	const normalized = normalizeIndonesianForSpeech(rawText);
	if (!normalized) {
		return json({ ok: false, error: 'Teks suara kosong.' }, { status: 400 });
	}

	const voiceGender = body?.voiceGender === 'male' ? 'male' : 'female';
	const mood =
		body?.mood === 'calm' || body?.mood === 'excited' ? body.mood : 'cheerful';

	const profile = selectNeuralVoiceProfile(voiceGender, mood);
	const cacheKey = `${profile.voice}|${profile.pitch}|${profile.rate}|${normalized}`;
	const cached = audioCache.get(cacheKey);
	if (cached) {
		return new Response(new Uint8Array(cached), {
			status: 200,
			headers: {
				'content-type': 'audio/mpeg',
				'cache-control': 'private, max-age=300',
				'x-tts-voice': profile.voice,
				'x-tts-cache': 'hit'
			}
		});
	}

	const tts = new MsEdgeTTS();
	try {
		await tts.setMetadata(profile.voice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
		const { audioStream } = tts.toStream(normalized, {
			pitch: profile.pitch,
			rate: profile.rate
		});

		/** @type {Buffer[]} */
		const chunks = [];
		for await (const chunk of audioStream) {
			chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
		}

		const merged = Buffer.concat(chunks);
		if (merged.byteLength < 64) {
			return json({ ok: false, error: 'Audio neural kosong.' }, { status: 502 });
		}

		const bytes = new Uint8Array(merged);
		putCache(cacheKey, bytes);

		return new Response(new Uint8Array(bytes), {
			status: 200,
			headers: {
				'content-type': 'audio/mpeg',
				'cache-control': 'private, max-age=300',
				'x-tts-voice': profile.voice,
				'x-tts-cache': 'miss'
			}
		});
	} catch (err) {
		console.warn('[api/tts] Edge Neural TTS gagal:', err instanceof Error ? err.message : err);
		return json({ ok: false, error: 'Layanan suara neural sedang sibuk.' }, { status: 502 });
	} finally {
		try {
			tts.close();
		} catch {
			// Ignore socket teardown warnings.
		}
	}
}
