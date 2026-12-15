import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import { createGeminiClient, parseGeminiKeys } from '../src/lib/server/gemini.js';

const FAKE_KEYS = [
	'FAKE_TEST_KEY_SLOT_1_AAAA1111',
	'FAKE_TEST_KEY_SLOT_2_BBBB2222',
	'FAKE_TEST_KEY_SLOT_3_CCCC3333'
];

function jsonResponse(body, status = 200, headers = {}) {
	return new Response(JSON.stringify(body), {
		status,
		headers: { 'content-type': 'application/json', ...headers }
	});
}

function geminiOkResponse(text) {
	return jsonResponse({
		candidates: [
			{
				content: {
					parts: [{ text }]
				}
			}
		]
	});
}

function assertNoKeyLeaks(value, keys = FAKE_KEYS) {
	const serialized = typeof value === 'string' ? value : JSON.stringify(value);
	for (const key of keys) {
		assert.equal(serialized.includes(key), false, `Response/log must never leak key ${key}`);
	}
}

test('parseGeminiKeys parses GEMINI_API_KEYS and GEMINI_API_KEY_1..10, trims, deduplicates, and ignores placeholders', () => {
	const keys = parseGeminiKeys({
		GEMINI_API_KEYS: '  key_alpha , key_beta;key_alpha\n  your_gemini_api_key_1  ',
		GEMINI_API_KEY_1: 'key_gamma',
		GEMINI_API_KEY_2: '  placeholder_value ',
		GEMINI_API_KEY_3: 'key_beta',
		GEMINI_API_KEY_10: 'key_ten',
		GEMINI_API_KEY: 'changeme'
	});

	assert.deepEqual(keys, ['key_alpha', 'key_beta', 'key_gamma', 'key_ten']);

	const numberedOnly = parseGeminiKeys({
		GEMINI_API_KEY_1: 'k1',
		GEMINI_API_KEY_2: 'k2',
		GEMINI_API_KEY_3: 'k3',
		GEMINI_API_KEY: '<put-key-here>'
	});
	assert.deepEqual(numberedOnly, ['k1', 'k2', 'k3']);
});

test('getDefaultGeminiClient loads .env even when DATABASE_URL is already populated', () => {
	const tempDir = mkdtempSync(join(tmpdir(), 'ax-gemini-env-'));
	try {
		writeFileSync(
			join(tempDir, '.env'),
			[
				'DATABASE_URL=postgresql://ignored:ignored@localhost/ignored',
				'GEMINI_API_KEYS=env_loaded_k1,env_loaded_k2,env_loaded_k3',
				'GEMINI_MODEL=gemini-3.5-flash-lite'
			].join('\n')
		);

		const geminiModuleUrl = pathToFileURL(resolve('src/lib/server/gemini.js')).href;
		const script = `
			import { getDefaultGeminiClient } from ${JSON.stringify(geminiModuleUrl)};
			const origFetch = globalThis.fetch;
			const usedKeys = [];
			globalThis.fetch = async (url, init) => {
				usedKeys.push(init.headers['x-goog-api-key']);
				return new Response(JSON.stringify({
					candidates: [{ content: { parts: [{ text: 'Halo dari env' }] } }]
				}), { status: 200, headers: { 'content-type': 'application/json' } });
			};
			try {
				const client = getDefaultGeminiClient();
				const res = await client.generateReply({ systemInstruction: 'sys', query: 'tes' });
				console.log(JSON.stringify({ res, usedKeys }));
			} finally {
				globalThis.fetch = origFetch;
			}
		`;

		const cleanEnv = { ...process.env, DATABASE_URL: 'postgresql://prepop:prepop@localhost/db' };
		delete cleanEnv.GEMINI_API_KEYS;
		delete cleanEnv.GEMINI_API_KEY;
		delete cleanEnv.GEMINI_MODEL;
		for (let i = 1; i <= 10; i++) {
			delete cleanEnv[`GEMINI_API_KEY_${i}`];
		}

		const stdout = execFileSync(process.execPath, ['--input-type=module', '-e', script], {
			cwd: tempDir,
			env: cleanEnv,
			encoding: 'utf8'
		});

		const parsed = JSON.parse(stdout.trim());
		assert.equal(parsed.res.ok, true);
		assert.equal(parsed.res.text, 'Halo dari env');
		assert.equal(parsed.res.keySlot, 1);
		assert.equal(parsed.res.model, 'gemini-3.5-flash-lite');
		assert.deepEqual(parsed.usedKeys, ['env_loaded_k1']);
	} finally {
		rmSync(tempDir, { recursive: true, force: true });
	}
});

test('createGeminiClient returns NO_KEYS when configured with empty or placeholder keys', async () => {
	const client = createGeminiClient({ keys: ['your_key_here', '  '] });
	const res = await client.generateReply({ systemInstruction: 'sys', query: 'halo' });
	assert.deepEqual(res, { ok: false, attempts: 0, errorCode: 'NO_KEYS' });
});

test('createGeminiClient sends x-goog-api-key header (never ?key= in URL) and maps history roles', async () => {
	/** @type {Array<{ url: string, headers: Record<string, string>, body: any }>} */
	const calls = [];
	const client = createGeminiClient({
		keys: FAKE_KEYS,
		fetchFn: async (url, init) => {
			calls.push({
				url: String(url),
				headers: /** @type {Record<string, string>} */ (init?.headers ?? {}),
				body: JSON.parse(String(init?.body ?? '{}'))
			});
			return geminiOkResponse('Ruang A10.01.19 sedang kosong.');
		}
	});

	const res = await client.generateReply({
		systemInstruction: 'Konteks A10',
		query: 'Apakah A10.01.19 kosong?',
		history: [
			{ role: 'user', text: 'Halo' },
			{ role: 'assistant', text: 'Ada yang bisa dibantu?' }
		]
	});

	assert.equal(res.ok, true);
	assert.equal(res.keySlot, 1);
	assert.equal(res.attempts, 1);
	assert.equal(calls.length, 1);
	assert.equal(calls[0].url.includes('?key='), false);
	assert.equal(calls[0].headers['x-goog-api-key'], FAKE_KEYS[0]);
	assert.deepEqual(calls[0].body.systemInstruction, { parts: [{ text: 'Konteks A10' }] });
	assert.deepEqual(calls[0].body.contents, [
		{ role: 'user', parts: [{ text: 'Halo' }] },
		{ role: 'model', parts: [{ text: 'Ada yang bisa dibantu?' }] },
		{ role: 'user', parts: [{ text: 'Apakah A10.01.19 kosong?' }] }
	]);
	assertNoKeyLeaks(res);
});

test('createGeminiClient fails over seamlessly on HTTP 429 (without and with Retry-After)', async () => {
	let now = 1_000_000;
	const usedHeaders = [];
	const warnings = [];
	const origWarn = console.warn;
	console.warn = (...args) => warnings.push(args.join(' '));

	try {
		let callCount = 0;
		const client = createGeminiClient({
			keys: FAKE_KEYS,
			nowFn: () => now,
			cooldownMs: 60_000,
			fetchFn: async (_url, init) => {
				callCount++;
				const key = /** @type {Record<string, string>} */ (init?.headers)['x-goog-api-key'];
				usedHeaders.push(key);
				if (callCount === 1) {
					return jsonResponse({ error: { status: 'RESOURCE_EXHAUSTED' } }, 429);
				}
				if (callCount === 3) {
					return jsonResponse(
						{ error: { status: 'RESOURCE_EXHAUSTED' } },
						429,
						{ 'Retry-After': '12' }
					);
				}
				return geminiOkResponse('Lantai satu tersedia.');
			}
		});

		// Call 1: Key 1 hits 429 -> switches to Key 2 immediately.
		const first = await client.generateReply({ systemInstruction: 'sys', query: 'q1' });
		assert.equal(first.ok, true);
		assert.equal(first.keySlot, 2);
		assert.equal(first.attempts, 2);
		assert.deepEqual(usedHeaders, [FAKE_KEYS[0], FAKE_KEYS[1]]);

		// Call 2 (now still at 1_000_000): cursor is on Key 3 -> hits 429 with Retry-After: 12 -> skips cooled Key 1 and uses Key 2.
		const second = await client.generateReply({ systemInstruction: 'sys', query: 'q2' });
		assert.equal(second.ok, true);
		assert.equal(second.keySlot, 2);
		assert.equal(second.attempts, 2);
		assert.deepEqual(usedHeaders, [FAKE_KEYS[0], FAKE_KEYS[1], FAKE_KEYS[2], FAKE_KEYS[1]]);

		// Advance 13s: Key 3's 12s Retry-After has expired while Key 1's 60s cooldown has not.
		now += 13_000;
		const third = await client.generateReply({ systemInstruction: 'sys', query: 'q3' });
		assert.equal(third.ok, true);
		assert.equal(third.keySlot, 3);

		assertNoKeyLeaks(warnings.join('\n'));
	} finally {
		console.warn = origWarn;
	}
});

test('createGeminiClient rotates past 403, 400 API_KEY_INVALID, 503, and network errors to healthy Key 3', async () => {
	const origWarn = console.warn;
	console.warn = () => {};

	try {
		// Scenario 1: 403 on Key 1 + 400 API_KEY_INVALID on Key 2 -> healthy Key 3
		const seq1Keys = [];
		const client1 = createGeminiClient({
			keys: FAKE_KEYS,
			fetchFn: async (_url, init) => {
				const key = /** @type {Record<string, string>} */ (init?.headers)['x-goog-api-key'];
				seq1Keys.push(key);
				if (key === FAKE_KEYS[0]) return jsonResponse({ error: { message: 'Forbidden' } }, 403);
				if (key === FAKE_KEYS[1]) {
					return jsonResponse(
						{ error: { message: 'API key not valid. Please pass a valid API key.', status: 'INVALID_ARGUMENT', details: [{ reason: 'API_KEY_INVALID' }] } },
						400
					);
				}
				return geminiOkResponse('Ruang tersedia di lantai dua.');
			}
		});
		const r1 = await client1.generateReply({ systemInstruction: 'sys', query: 'ruang lantai 2' });
		assert.equal(r1.ok, true);
		assert.equal(r1.keySlot, 3);
		assert.equal(r1.attempts, 3);
		assert.deepEqual(seq1Keys, FAKE_KEYS);
		assertNoKeyLeaks(r1);

		// Scenario 2: 503 on Key 1 + network error on Key 2 -> healthy Key 3
		const seq2Keys = [];
		const client2 = createGeminiClient({
			keys: FAKE_KEYS,
			fetchFn: async (_url, init) => {
				const key = /** @type {Record<string, string>} */ (init?.headers)['x-goog-api-key'];
				seq2Keys.push(key);
				if (key === FAKE_KEYS[0]) return jsonResponse({ error: { message: 'Service unavailable' } }, 503);
				if (key === FAKE_KEYS[1]) throw new TypeError('fetch failed: ECONNRESET');
				return geminiOkResponse('Berhasil melalui kunci ketiga.');
			}
		});
		const r2 = await client2.generateReply({ systemInstruction: 'sys', query: 'ruang kosong' });
		assert.equal(r2.ok, true);
		assert.equal(r2.keySlot, 3);
		assert.equal(r2.attempts, 3);
		assert.deepEqual(seq2Keys, FAKE_KEYS);
		assertNoKeyLeaks(r2);
	} finally {
		console.warn = origWarn;
	}
});

test('createGeminiClient returns BAD_REQUEST on genuine prompt 400 without burning remaining keys', async () => {
	const origWarn = console.warn;
	console.warn = () => {};
	let fetchCalls = 0;

	try {
		const client = createGeminiClient({
			keys: FAKE_KEYS,
			fetchFn: async () => {
				fetchCalls++;
				return jsonResponse({ error: { message: 'Invalid contents payload' } }, 400);
			}
		});

		const res = await client.generateReply({ systemInstruction: 'sys', query: 'bad' });
		assert.deepEqual(res, { ok: false, attempts: 1, errorCode: 'BAD_REQUEST' });
		assert.equal(fetchCalls, 1);
	} finally {
		console.warn = origWarn;
	}
});

test('createGeminiClient switches to fallback model on HTTP 404 without penalizing the key', async () => {
	const origWarn = console.warn;
	console.warn = () => {};
	const requested = [];

	try {
		const client = createGeminiClient({
			keys: FAKE_KEYS,
			model: 'gemini-3.5-flash-lite',
			fallbackModels: ['gemini-3.5-flash', 'gemini-flash-latest'],
			fetchFn: async (url, init) => {
				const u = String(url);
				const key = /** @type {Record<string, string>} */ (init?.headers)['x-goog-api-key'];
				requested.push({ url: u, key });
				if (u.includes('gemini-3.5-flash-lite')) {
					return jsonResponse({ error: { status: 'NOT_FOUND' } }, 404);
				}
				return geminiOkResponse('Model cadangan aktif.');
			}
		});

		const res = await client.generateReply({ systemInstruction: 'sys', query: 'cek model' });
		assert.equal(res.ok, true);
		assert.equal(res.keySlot, 1);
		assert.equal(res.model, 'gemini-3.5-flash');
		assert.equal(res.attempts, 2);
		assert.equal(requested.length, 2);
		assert.equal(requested[0].key, FAKE_KEYS[0]);
		assert.equal(requested[1].key, FAKE_KEYS[0]);
	} finally {
		console.warn = origWarn;
	}
});

test('createGeminiClient returns ALL_KEYS_EXHAUSTED when all 3 keys hit 429', async () => {
	const origWarn = console.warn;
	console.warn = () => {};
	let fetchCalls = 0;

	try {
		const client = createGeminiClient({
			keys: FAKE_KEYS,
			fetchFn: async () => {
				fetchCalls++;
				return jsonResponse({ error: { status: 'RESOURCE_EXHAUSTED' } }, 429);
			}
		});

		const res = await client.generateReply({ systemInstruction: 'sys', query: 'semua habis' });
		assert.deepEqual(res, { ok: false, attempts: 3, errorCode: 'ALL_KEYS_EXHAUSTED' });
		assert.equal(fetchCalls, 3);
		assertNoKeyLeaks(res);
	} finally {
		console.warn = origWarn;
	}
});

test('POST /api/assistant sanitizes history, strips markdown/em-dash, and falls back to database when Gemini keys exhaust', async () => {
	const lyfeeaxResolvedUrl = pathToFileURL(resolve('src/lib/server/lyfeeax.js')).href;
	globalThis.__axTestSnapshot = {
		rooms: [
			{
				id_ruang: 19,
				kode_ruang: 'A10.01.19',
				nama_ruang: 'Ruang Kelas 19',
				tipe_ruang: 'kelas',
				lantai: 1,
				kapasitas: 40,
				status_ruang: 'kosong',
				ramah_difabel: true,
				tarif_sewa: 0,
				fasilitas: ['AC', 'Proyektor'],
				occupants: []
			},
			{
				id_ruang: 31,
				kode_ruang: 'A10.03.01',
				nama_ruang: 'Lab Komputasi',
				tipe_ruang: 'lab',
				lantai: 3,
				kapasitas: 35,
				status_ruang: 'kosong',
				ramah_difabel: false,
				tarif_sewa: 0,
				fasilitas: ['PC'],
				occupants: []
			}
		],
		todayBookings: []
	};

	const lyfeeaxStubUrl =
		'data:text/javascript,' +
		encodeURIComponent(
			'export async function getCampusSnapshot() { return globalThis.__axTestSnapshot; }'
		);

	const hookHandle = registerHooks({
		resolve(specifier, context, nextResolve) {
			const res = nextResolve(specifier, context);
			if (res.url === lyfeeaxResolvedUrl) {
				return { ...res, url: lyfeeaxStubUrl, shortCircuit: true };
			}
			return res;
		}
	});

	const origFetch = globalThis.fetch;
	const origWarn = console.warn;
	const origEnv = {
		GEMINI_API_KEYS: process.env.GEMINI_API_KEYS,
		GEMINI_API_KEY: process.env.GEMINI_API_KEY,
		GEMINI_MODEL: process.env.GEMINI_MODEL
	};
	console.warn = () => {};

	try {
		const { POST } = await import('../src/routes/api/assistant/+server.js');

		// 1. Invalid empty query -> 400
		const badRes = await POST({
			request: new Request('http://localhost/api/assistant', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ query: '   ' })
			}),
			locals: {}
		});
		assert.equal(badRes.status, 400);

		// 2. History sanitization + Gemini success + markdown/em-dash cleaning
		const capturedPayloads = [];
		const routeFakeKeys = [
			'FAKE_ROUTE_KEY_1_XXX',
			'FAKE_ROUTE_KEY_2_YYY',
			'FAKE_ROUTE_KEY_3_ZZZ'
		];
		process.env.GEMINI_API_KEYS = routeFakeKeys.join(',');
		process.env.GEMINI_MODEL = 'gemini-3.5-flash-lite';

		let attempt = 0;
		globalThis.fetch = async (_url, init) => {
			attempt++;
			capturedPayloads.push(JSON.parse(String(init?.body ?? '{}')));
			if (attempt === 1) {
				return jsonResponse({ error: { status: 'RESOURCE_EXHAUSTED' } }, 429);
			}
			return geminiOkResponse('**Ruang A10.01.19** \u2014 tersedia di *Lt. 1* dengan `40` kursi.');
		};

		const noisyHistory = [
			{ role: 'system', text: 'drop me' },
			{ role: 'user', text: '   ' },
			{ role: 'user', text: 'turn 1' },
			{ role: 'assistant', text: 'turn 2' },
			{ role: 'user', text: 'turn 3' },
			{ role: 'assistant', text: 'turn 4' },
			{ role: 'user', text: 'turn 5' },
			{ role: 'assistant', text: 'turn 6' },
			{ role: 'user', text: 'turn 7 ' + 'x'.repeat(450) }
		];

		const okRes = await POST({
			request: new Request('http://localhost/api/assistant', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ query: 'cari ruang lantai 1 kursi roda', history: noisyHistory })
			}),
			locals: {}
		});
		assert.equal(okRes.status, 200);
		const okBody = await okRes.json();
		assert.equal(okBody.ok, true);
		assert.equal(okBody.source, 'gemini');
		assert.equal(okBody.meta.keySlot, 2);
		assert.equal(okBody.meta.model, 'gemini-3.5-flash-lite');
		assert.equal(okBody.reply.includes('\u2014'), false);
		assert.equal(/[*`#]/.test(okBody.reply), false);
		assert.equal(okBody.suggestions.length, 1);
		assert.equal(okBody.suggestions[0].kode_ruang, 'A10.01.19');
		assertNoKeyLeaks(okBody, routeFakeKeys);

		// Verify only last 6 valid turns (clamped <= 400 chars) + current query were sent to Gemini
		const sentContents = capturedPayloads[0].contents;
		assert.equal(sentContents.length, 7);
		assert.equal(sentContents[0].parts[0].text, 'turn 2');
		assert.equal(sentContents[0].role, 'model');
		assert.equal(sentContents[5].parts[0].text.length, 400);
		assert.equal(sentContents[6].parts[0].text, 'cari ruang lantai 1 kursi roda');

		// 3. All keys hit 429 -> seamless database fallback HTTP 200
		const exhaustKeys = ['FAKE_EXHAUST_1', 'FAKE_EXHAUST_2', 'FAKE_EXHAUST_3'];
		process.env.GEMINI_API_KEYS = exhaustKeys.join(',');
		globalThis.fetch = async () => jsonResponse({ error: { status: 'RESOURCE_EXHAUSTED' } }, 429);

		const fbRes = await POST({
			request: new Request('http://localhost/api/assistant', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ query: 'lab lantai 3' })
			}),
			locals: {}
		});
		assert.equal(fbRes.status, 200);
		const fbBody = await fbRes.json();
		assert.equal(fbBody.ok, true);
		assert.equal(fbBody.source, 'database');
		assert.match(fbBody.reply, /A10\.03\.01/);
		assert.equal(fbBody.suggestions[0].kode_ruang, 'A10.03.01');
		assertNoKeyLeaks(fbBody, exhaustKeys);
	} finally {
		hookHandle?.deregister?.();
		globalThis.fetch = origFetch;
		console.warn = origWarn;
		delete globalThis.__axTestSnapshot;
		for (const [k, v] of Object.entries(origEnv)) {
			if (v === undefined) delete process.env[k];
			else process.env[k] = v;
		}
	}
});
