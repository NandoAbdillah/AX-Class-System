import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

import { normalizeIndonesianForSpeech } from '../src/lib/voice/indonesianTextNormalizer.ts';

// Resolve extensionless sibling TS import inside indonesianTts.ts for Node native ESM.
const tsResolverHook = registerHooks({
	resolve(specifier, context, nextResolve) {
		if (specifier === './indonesianTextNormalizer') {
			return nextResolve('./indonesianTextNormalizer.ts', context);
		}
		return nextResolve(specifier, context);
	}
});

const { createIndonesianTts, encodeWavPcm16 } = await import('../src/lib/voice/indonesianTts.ts');
tsResolverHook.deregister();

test('normalizeIndonesianForSpeech expands room codes, currency, floors, abbreviations, and strips markdown', () => {
	const cases = [
		{
			name: 'structured room code A10.01.19',
			input: 'A10.01.19',
			expected: 'A 10, nol satu, sembilan belas'
		},
		{
			name: '3-digit and hyphenated room codes A10.04.020, A10.03.05-06, A10.04.101, A10.04.019',
			input: 'Auditorium A10.04.020, lab A10.03.05-06, ruang A10.04.101, dan A10.04.019',
			expected:
				'Auditorium A 10, nol empat, nol dua puluh, lab A 10, nol tiga, nol lima sampai nol enam, ruang A 10, nol empat, seratus satu, dan A 10, nol empat, nol sembilan belas'
		},
		{
			name: 'structured room codes with tens and teens',
			input: 'A10.02.10 dan A10.03.11 serta A10.01.25',
			expected: 'A 10, nol dua, sepuluh dan A 10, nol tiga, sebelas serta A 10, nol satu, dua puluh lima'
		},
		{
			name: 'currency with thousand dots and optional Rp.',
			input: 'Tarif sewa Rp750.000 atau Rp 250000 dan Rp. 1.250.000,00',
			expected: 'Tarif sewa 750000 rupiah atau 250000 rupiah dan 1250000 rupiah'
		},
		{
			name: 'floor abbreviations',
			input: 'Di Lt. 3 dan Lt 2 sebelah Lt.1',
			expected: 'Di Lantai 3 dan Lantai 2 sebelah Lantai 1'
		},
		{
			name: 'campus acronyms TU, TI, QR, mhs with word boundaries',
			input: 'mhs prodi TI melapor ke TU lewat QR tanpa mengubah tujuan atau tidak',
			expected: 'mahasiswa prodi Teknik Informatika melapor ke Tata Usaha lewat Q R tanpa mengubah tujuan atau tidak'
		},
		{
			name: 'markdown formatting and em-dash removal',
			input: '### Info **Ruang** *Utama* `A10` \u2014 [Denah](https://example.com) siap dipakai.',
			expected: 'Info Ruang Utama A 10, Denah siap dipakai.'
		}
	];

	for (const tc of cases) {
		assert.equal(normalizeIndonesianForSpeech(tc.input), tc.expected, tc.name);
	}
	assert.equal(normalizeIndonesianForSpeech(''), '');
});

test('encodeWavPcm16 produces a valid 22050 Hz mono 16-bit RIFF/WAVE header and clamped PCM data', () => {
	const samples = Float32Array.from([-1.5, -1, 0, 0.5, 1.5]);
	const sampleRate = 22050;
	const wav = encodeWavPcm16(samples, sampleRate);
	const view = new DataView(wav);
	const ascii = (offset, len) =>
		String.fromCharCode(...new Uint8Array(wav, offset, len));

	assert.equal(wav.byteLength, 44 + samples.length * 2);
	assert.equal(ascii(0, 4), 'RIFF');
	assert.equal(view.getUint32(4, true), 36 + samples.length * 2);
	assert.equal(ascii(8, 4), 'WAVE');
	assert.equal(ascii(12, 4), 'fmt ');
	assert.equal(view.getUint32(16, true), 16); // PCM subchunk size
	assert.equal(view.getUint16(20, true), 1); // PCM format
	assert.equal(view.getUint16(22, true), 1); // mono
	assert.equal(view.getUint32(24, true), 22050); // sampleRate
	assert.equal(view.getUint32(28, true), 22050 * 2); // byteRate
	assert.equal(view.getUint16(32, true), 2); // blockAlign
	assert.equal(view.getUint16(34, true), 16); // bitsPerSample
	assert.equal(ascii(36, 4), 'data');
	assert.equal(view.getUint32(40, true), samples.length * 2);

	// Clamped PCM16 sample values
	assert.equal(view.getInt16(44, true), -32768);
	assert.equal(view.getInt16(46, true), -32768);
	assert.equal(view.getInt16(48, true), 0);
	assert.equal(view.getInt16(50, true), 16384);
	assert.equal(view.getInt16(52, true), 32767);
});

test('createIndonesianTts is SSR-safe in Node when window is undefined', async () => {
	const tts = createIndonesianTts();
	assert.equal(tts.isSupported(), false);
	assert.equal(tts.getStatus(), 'idle');
	tts.unlockAudio();
	tts.stop();
	await tts.preload();
	await tts.speak('Halo UNESA');
	await assert.rejects(() => tts.synthesize('Halo'), /browser/);
});
