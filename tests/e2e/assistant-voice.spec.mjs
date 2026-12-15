import { test, expect } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

const WAV_ARTIFACT_PATH =
	'C:\\Users\\VICTUS\\.gemini\\antigravity\\brain\\13b71e17-a7bc-47ce-a3e7-715b537e7dbf\\scratch\\.agents\\teamwork\\teamwork_orchestrator_1\\sample-assistant-reply.wav';

const FORBIDDEN_TTS_DOMAINS = [
	['translate', 'google', 'com'].join('.'),
	'ttsmp3.com',
	'voicerss.org',
	'responsivevoice.org',
	'api.streamelements.com'
];

function analyzeWav(bytes) {
	const buf = Buffer.from(bytes);
	expect(buf.byteLength).toBeGreaterThan(44);
	expect(buf.subarray(0, 4).toString('ascii')).toBe('RIFF');
	expect(buf.subarray(8, 12).toString('ascii')).toBe('WAVE');
	expect(buf.subarray(12, 16).toString('ascii')).toBe('fmt ');
	expect(buf.subarray(36, 40).toString('ascii')).toBe('data');

	const channels = buf.readUInt16LE(22);
	const sampleRate = buf.readUInt32LE(24);
	const bitsPerSample = buf.readUInt16LE(34);
	const dataByteLength = buf.readUInt32LE(40);
	const numSamples = Math.floor(dataByteLength / 2);
	const durationSec = numSamples / sampleRate;

	let sumSq = 0;
	for (let offset = 44; offset + 1 < 44 + dataByteLength; offset += 2) {
		const sample = buf.readInt16LE(offset) / 32768;
		sumSq += sample * sample;
	}
	const rms = numSamples > 0 ? Math.sqrt(sumSq / numSamples) : 0;

	return {
		buf,
		channels,
		sampleRate,
		bitsPerSample,
		dataByteLength,
		numSamples,
		durationSec,
		rms
	};
}

test.describe('LyfeeAX Assistant Two-Way Indonesian Voice E2E', () => {
	test('typed query produces Indonesian reply, loads local Piper WASM assets, synthesizes valid 22050Hz WAV with zero Google Translate calls, and exports WAV artifact', async ({
		page
	}) => {
		const consoleErrors = [];
		const pageErrors = [];
		const forbiddenRequests = [];
		const notFoundPaths = [];
		const wasmStatuses = new Map();
		let assistantApiResponse = null;

		page.on('console', (msg) => {
			if (msg.type() === 'error') {
				consoleErrors.push(msg.text());
			}
		});
		page.on('pageerror', (err) => {
			pageErrors.push(err.message);
		});
		page.on('request', (req) => {
			const url = req.url().toLowerCase();
			for (const domain of FORBIDDEN_TTS_DOMAINS) {
				if (url.includes(domain)) {
					forbiddenRequests.push(req.url());
				}
			}
		});
		page.on('response', async (res) => {
			const url = res.url();
			const pathname = new URL(url).pathname;
			if (res.status() === 404) {
				notFoundPaths.push(pathname);
			}
			if (url.includes('/tts/wasm/')) {
				wasmStatuses.set(pathname, res.status());
			}
			if (url.endsWith('/api/assistant') && res.request().method() === 'POST') {
				try {
					assistantApiResponse = {
						status: res.status(),
						body: await res.json()
					};
				} catch {
					assistantApiResponse = { status: res.status(), body: null };
				}
			}
		});

		await page.addInitScript(() => {
			window.__axCapturedAudio = [];
			window.addEventListener('lyfeeax:tts-audio', (ev) => {
				const detail = ev?.detail;
				if (detail?.wavBuffer instanceof ArrayBuffer) {
					window.__axCapturedAudio.push({
						messageId: detail.messageId,
						sampleRate: detail.sampleRate,
						bytes: Array.from(new Uint8Array(detail.wavBuffer))
					});
				}
			});
		});

		await page.goto('/studio', { waitUntil: 'domcontentloaded' });

		const fab = page.getByRole('button', { name: 'Cari Ruang Cepat' });
		await expect(fab).toBeVisible();
		await fab.click();

		const drawer = page.getByRole('region', { name: 'Asisten Pencari Ruang Gedung A10' });
		await expect(drawer).toBeVisible();

		await page.getByRole('button', { name: 'Ruang kosong Lantai 1 ramah kursi roda' }).click();

		await expect.poll(() => assistantApiResponse?.status ?? 0, { timeout: 30_000 }).toBe(200);
		expect(assistantApiResponse?.body?.ok).toBe(true);
		expect(typeof assistantApiResponse?.body?.reply).toBe('string');
		expect(assistantApiResponse?.body?.reply.length).toBeGreaterThan(10);

		await expect
			.poll(
				async () =>
					page.evaluate(() => (window.__axCapturedAudio ? window.__axCapturedAudio.length : 0)),
				{ timeout: 150_000 }
			)
			.toBeGreaterThanOrEqual(1);

		const captured = await page.evaluate(() => window.__axCapturedAudio[0]);
		expect(captured.sampleRate).toBe(22050);

		const wav = analyzeWav(captured.bytes);
		expect(wav.channels).toBe(1);
		expect(wav.sampleRate).toBe(22050);
		expect(wav.bitsPerSample).toBe(16);
		expect(wav.durationSec).toBeGreaterThan(0.5);
		expect(wav.rms).toBeGreaterThan(0.005);

		mkdirSync(dirname(WAV_ARTIFACT_PATH), { recursive: true });
		writeFileSync(WAV_ARTIFACT_PATH, wav.buf);

		expect(forbiddenRequests).toEqual([]);
		expect(wasmStatuses.get('/tts/wasm/piper_phonemize.mjs')).toBe(200);
		expect(wasmStatuses.get('/tts/wasm/piper_phonemize.wasm')).toBe(200);
		expect(wasmStatuses.get('/tts/wasm/piper_phonemize.data')).toBe(200);

		const hasOrtMjs = Array.from(wasmStatuses.entries()).some(
			([path, status]) => path.startsWith('/tts/wasm/ort-wasm-simd-threaded') && path.endsWith('.mjs') && status === 200
		);
		const hasOrtWasm = Array.from(wasmStatuses.entries()).some(
			([path, status]) => path.startsWith('/tts/wasm/ort-wasm-simd-threaded') && path.endsWith('.wasm') && status === 200
		);
		expect(hasOrtMjs).toBe(true);
		expect(hasOrtWasm).toBe(true);

		await expect(drawer.locator('.voice-alert[role="alert"]')).toHaveCount(0);
		// Only optional local model probes (/tts/models/*) may return 404 before remote Hugging Face fallback.
		const unexpectedNotFound = notFoundPaths.filter((p) => !p.startsWith('/tts/models/'));
		expect(unexpectedNotFound).toEqual([]);
		const unexpectedConsoleErrors = consoleErrors.filter(
			(text) =>
				!(
					text.includes('404 (Not Found)') &&
					notFoundPaths.length > 0 &&
					unexpectedNotFound.length === 0
				)
		);
		expect(unexpectedConsoleErrors).toEqual([]);
		expect(pageErrors).toEqual([]);

		console.log(
			`[E2E WAV METRICS] source=${assistantApiResponse.body.source} bytes=${wav.buf.byteLength} sampleRate=${wav.sampleRate} durationSec=${wav.durationSec.toFixed(2)} rms=${wav.rms.toFixed(4)} reply=${JSON.stringify(assistantApiResponse.body.reply)}`
		);
	});

	test('SpeechRecognition id-ID interim & final flow submits query, speaks reply, and interrupts active TTS on barge-in', async ({
		page
	}) => {
		const consoleErrors = [];
		const pageErrors = [];
		const notFoundPaths = [];
		page.on('console', (msg) => {
			if (msg.type() === 'error') consoleErrors.push(msg.text());
		});
		page.on('pageerror', (err) => pageErrors.push(err.message));
		page.on('response', (res) => {
			if (res.status() === 404) {
				notFoundPaths.push(new URL(res.url()).pathname);
			}
		});

		await page.addInitScript(() => {
			window.__axCapturedAudio = [];
			window.__mockSttSessions = [];

			window.addEventListener('lyfeeax:tts-audio', (ev) => {
				const detail = ev?.detail;
				if (detail?.wavBuffer instanceof ArrayBuffer) {
					window.__axCapturedAudio.push({
						messageId: detail.messageId,
						sampleRate: detail.sampleRate,
						bytes: detail.wavBuffer.byteLength
					});
				}
			});

			class MockSpeechRecognition {
				constructor() {
					this.lang = '';
					this.interimResults = false;
					this.continuous = false;
					this.maxAlternatives = 1;
					this.onstart = null;
					this.onresult = null;
					this.onerror = null;
					this.onend = null;
					this._aborted = false;
					this._idx = window.__mockSttSessions.length;
					window.__mockSttSessions.push({ lang: '', interimResults: false });
				}
				start() {
					const rec = window.__mockSttSessions[this._idx];
					rec.lang = this.lang;
					rec.interimResults = this.interimResults;
					queueMicrotask(() => {
						if (this._aborted) return;
						this.onstart?.(new Event('start'));
						if (this._idx === 0) {
							setTimeout(() => {
								if (this._aborted) return;
								const interimAlt = { transcript: 'Ruang kosong lantai', confidence: 0.9 };
								const interimResult = Object.assign([interimAlt], {
									isFinal: false,
									length: 1,
									item: (i) => (i === 0 ? interimAlt : null)
								});
								this.onresult?.({
									resultIndex: 0,
									results: Object.assign([interimResult], {
										length: 1,
										item: (i) => (i === 0 ? interimResult : null)
									})
								});
							}, 80);

							setTimeout(() => {
								if (this._aborted) return;
								const finalAlt = { transcript: 'Ruang kosong lantai 1', confidence: 0.98 };
								const finalResult = Object.assign([finalAlt], {
									isFinal: true,
									length: 1,
									item: (i) => (i === 0 ? finalAlt : null)
								});
								this.onresult?.({
									resultIndex: 0,
									results: Object.assign([finalResult], {
										length: 1,
										item: (i) => (i === 0 ? finalResult : null)
									})
								});
								this.onend?.(new Event('end'));
							}, 280);
						}
					});
				}
				stop() {
					this.onend?.(new Event('end'));
				}
				abort() {
					this._aborted = true;
					this.onerror?.({ error: 'aborted' });
					this.onend?.(new Event('end'));
				}
			}

			window.SpeechRecognition = MockSpeechRecognition;
			window.webkitSpeechRecognition = MockSpeechRecognition;
		});

		await page.goto('/studio', { waitUntil: 'domcontentloaded' });
		await page.getByRole('button', { name: 'Cari Ruang Cepat' }).click();

		const drawer = page.getByRole('region', { name: 'Asisten Pencari Ruang Gedung A10' });
		const micBtn = drawer.getByRole('button', { name: 'Bicara dengan mikrofon' });
		await micBtn.click();

		// Verify interim transcript banner appears
		await expect(drawer.locator('.voice-banner--listening')).toContainText('Ruang kosong lantai');

		// Verify final transcript submits to assistant and triggers audio synthesis
		await expect(drawer.locator('.msg.is-user')).toContainText('Ruang kosong lantai 1');
		await expect
			.poll(() => page.evaluate(() => window.__axCapturedAudio.length), { timeout: 150_000 })
			.toBeGreaterThanOrEqual(1);

		const sttConfig = await page.evaluate(() => window.__mockSttSessions[0]);
		expect(sttConfig.lang).toBe('id-ID');
		expect(sttConfig.interimResults).toBe(true);

		// Barge-in test: verify active TTS controls are visible while speaking, then click Mic to interrupt immediately.
		const stopVoiceBtn = drawer.getByRole('button', { name: 'Hentikan Suara' });
		await expect(stopVoiceBtn).toBeVisible({ timeout: 15_000 });

		await drawer.getByRole('button', { name: 'Bicara dengan mikrofon' }).click();
		await expect(stopVoiceBtn).toHaveCount(0);
		await expect(drawer.getByRole('button', { name: 'Selesai merekam suara' })).toBeVisible();
		await expect(drawer.locator('.voice-alert[role="alert"]')).toHaveCount(0);

		const unexpectedNotFound = notFoundPaths.filter((p) => !p.startsWith('/tts/models/'));
		expect(unexpectedNotFound).toEqual([]);
		const unexpectedConsoleErrors = consoleErrors.filter(
			(text) =>
				!(
					text.includes('404 (Not Found)') &&
					notFoundPaths.length > 0 &&
					unexpectedNotFound.length === 0
				)
		);
		expect(unexpectedConsoleErrors).toEqual([]);
		expect(pageErrors).toEqual([]);
	});

	test('shows clear Indonesian error banner when microphone permission is denied (not-allowed)', async ({
		page
	}) => {
		await page.addInitScript(() => {
			class DeniedSpeechRecognition {
				start() {
					queueMicrotask(() => {
						this.onerror?.({ error: 'not-allowed' });
						this.onend?.(new Event('end'));
					});
				}
				stop() {}
				abort() {}
			}
			window.SpeechRecognition = DeniedSpeechRecognition;
			window.webkitSpeechRecognition = DeniedSpeechRecognition;
		});

		await page.goto('/studio', { waitUntil: 'domcontentloaded' });
		await page.getByRole('button', { name: 'Cari Ruang Cepat' }).click();

		const drawer = page.getByRole('region', { name: 'Asisten Pencari Ruang Gedung A10' });
		await drawer.getByRole('button', { name: 'Bicara dengan mikrofon' }).click();

		const alert = drawer.locator('.voice-alert[role="alert"]');
		await expect(alert).toBeVisible();
		await expect(alert).toContainText('Izin mikrofon ditolak');
	});

	test('shows clear Indonesian error banner when browser does not support SpeechRecognition', async ({
		page
	}) => {
		await page.addInitScript(() => {
			delete window.SpeechRecognition;
			delete window.webkitSpeechRecognition;
		});

		await page.goto('/studio', { waitUntil: 'domcontentloaded' });
		await page.getByRole('button', { name: 'Cari Ruang Cepat' }).click();

		const drawer = page.getByRole('region', { name: 'Asisten Pencari Ruang Gedung A10' });
		await drawer.getByRole('button', { name: 'Bicara dengan mikrofon' }).click();

		const alert = drawer.locator('.voice-alert[role="alert"]');
		await expect(alert).toBeVisible();
		await expect(alert).toContainText('belum mendukung input suara mikrofon');
	});

	test('closing drawer while POST /api/assistant is in flight prevents TTS playback when response arrives', async ({
		page
	}) => {
		let markInFlight;
		const apiInFlight = new Promise((resolve) => {
			markInFlight = resolve;
		});
		let releaseApi;
		const waitForRelease = new Promise((resolve) => {
			releaseApi = resolve;
		});

		await page.route('**/api/assistant', async (route) => {
			markInFlight();
			await waitForRelease;
			await route.fulfill({
				status: 200,
				contentType: 'application/json',
				body: JSON.stringify({
					ok: true,
					source: 'database',
					reply: 'Ruang A10.01.01 tersedia di Lantai 1.',
					suggestions: []
				})
			});
		});

		await page.addInitScript(() => {
			window.__axAudioEvents = 0;
			window.addEventListener('lyfeeax:tts-audio', () => {
				window.__axAudioEvents += 1;
			});
		});

		await page.goto('/studio', { waitUntil: 'domcontentloaded' });
		await page.getByRole('button', { name: 'Cari Ruang Cepat' }).click();

		const drawer = page.getByRole('region', { name: 'Asisten Pencari Ruang Gedung A10' });
		await expect(drawer).toBeVisible();

		await drawer.getByRole('button', { name: 'Ruang kosong Lantai 1 ramah kursi roda' }).click();
		await apiInFlight;

		// Close drawer via Escape before /api/assistant resolves.
		await page.keyboard.press('Escape');
		await expect(drawer).toHaveCount(0);

		releaseApi();
		await page.waitForTimeout(800);

		const audioCountAfterClose = await page.evaluate(() => window.__axAudioEvents);
		expect(audioCountAfterClose).toBe(0);

		// Re-open drawer to verify reply rendered without triggering TTS playback.
		await page.getByRole('button', { name: 'Cari Ruang Cepat' }).click();
		await expect(drawer).toBeVisible();
		await expect(drawer.locator('.msg')).toContainText(['Ruang A10.01.01 tersedia di Lantai 1.']);
		await expect(drawer.getByRole('button', { name: 'Hentikan Suara' })).toHaveCount(0);
		expect(await page.evaluate(() => window.__axAudioEvents)).toBe(0);
	});
});
