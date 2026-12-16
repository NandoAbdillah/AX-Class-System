const nodeProcess = /** @type {{ env?: Record<string, string | undefined>, loadEnvFile?: () => void } | undefined} */ (
	/** @type {any} */ (globalThis).process
);

const DEFAULT_MODEL = 'gemini-3.5-flash-lite';
const DEFAULT_FALLBACK_MODELS = ['gemini-3.5-flash', 'gemini-flash-latest'];
const DEFAULT_COOLDOWN_MS = 60_000;
const DEFAULT_AUTH_COOLDOWN_MS = 600_000;
const DEFAULT_TIMEOUT_MS = 15_000;
const MIN_RETRY_AFTER_MS = 5_000;
const MAX_RETRY_AFTER_MS = 300_000;
const TRANSIENT_MAX_COOLDOWN_MS = 15_000;

/**
 * @typedef {Object} GeminiManagerOptions
 * @property {string[]} [keys]
 * @property {string} [model]
 * @property {string[]} [fallbackModels]
 * @property {typeof fetch} [fetchFn]
 * @property {() => number} [nowFn]
 * @property {number} [cooldownMs]
 * @property {number} [authCooldownMs]
 * @property {number} [timeoutMs]
 */

/**
 * @typedef {Object} GeminiTurn
 * @property {'user' | 'assistant'} role
 * @property {string} text
 */

/**
 * @typedef {Object} GeminiGenerateInput
 * @property {string} systemInstruction
 * @property {string} query
 * @property {GeminiTurn[]} [history]
 */

/**
 * @typedef {Object} GeminiReplyResult
 * @property {boolean} ok
 * @property {string} [text]
 * @property {string} [model]
 * @property {number} [keySlot]
 * @property {number} [attempts]
 * @property {string} [errorCode]
 */

/**
 * @param {Record<string, string | undefined> | undefined} env
 */
function hasAnyGeminiKeyEnv(env) {
	if (!env) return false;
	if (typeof env.GEMINI_API_KEYS === 'string' && env.GEMINI_API_KEYS.trim() !== '') return true;
	if (typeof env.GEMINI_API_KEY === 'string' && env.GEMINI_API_KEY.trim() !== '') return true;
	for (let i = 1; i <= 10; i++) {
		const numbered = env[`GEMINI_API_KEY_${i}`];
		if (typeof numbered === 'string' && numbered.trim() !== '') return true;
	}
	return false;
}

function ensureGeminiEnvLoaded() {
	// Load .env whenever Gemini keys are missing, even if DATABASE_URL is already set.
	if (!hasAnyGeminiKeyEnv(nodeProcess?.env)) {
		try {
			nodeProcess?.loadEnvFile?.();
		} catch {
			// Ignore missing .env when environment variables are supplied externally.
		}
	}
}

/**
 * @param {string} value
 */
function isPlaceholderKey(value) {
	const lower = value.toLowerCase();
	return (
		lower.startsWith('your_') ||
		lower.startsWith('your-') ||
		lower.startsWith('replace_') ||
		lower.startsWith('placeholder') ||
		lower === 'changeme' ||
		(lower.startsWith('<') && lower.endsWith('>'))
	);
}

/**
 * Parse and deduplicate Gemini API keys from GEMINI_API_KEYS, GEMINI_API_KEY_1..10, and GEMINI_API_KEY.
 * @param {Record<string, string | undefined>} [env]
 * @returns {string[]}
 */
export function parseGeminiKeys(env = {}) {
	if (!env || typeof env !== 'object') return [];

	/** @type {string[]} */
	const rawEntries = [];

	if (typeof env.GEMINI_API_KEYS === 'string') {
		for (const part of env.GEMINI_API_KEYS.split(/[,;\r\n]+/)) {
			rawEntries.push(part);
		}
	}

	for (let i = 1; i <= 10; i++) {
		const numbered = env[`GEMINI_API_KEY_${i}`];
		if (typeof numbered === 'string') {
			rawEntries.push(numbered);
		}
	}

	if (typeof env.GEMINI_API_KEY === 'string') {
		rawEntries.push(env.GEMINI_API_KEY);
	}

	/** @type {string[]} */
	const keys = [];
	/** @type {Set<string>} */
	const seen = new Set();

	for (const entry of rawEntries) {
		const trimmed = entry.trim();
		if (!trimmed || isPlaceholderKey(trimmed) || seen.has(trimmed)) {
			continue;
		}
		seen.add(trimmed);
		keys.push(trimmed);
	}

	return keys;
}

/**
 * @param {Response} res
 * @param {number} defaultMs
 */
function parseRetryAfterMs(res, defaultMs) {
	const raw = res.headers?.get?.('retry-after');
	if (!raw) return defaultMs;
	const trimmed = raw.trim();
	if (!/^\d+(\.\d+)?$/.test(trimmed)) return defaultMs;
	const ms = Math.round(Number(trimmed) * 1000);
	return Math.min(MAX_RETRY_AFTER_MS, Math.max(MIN_RETRY_AFTER_MS, ms));
}

/**
 * @param {unknown} data
 */
function extractCandidateText(data) {
	if (!data || typeof data !== 'object') return '';
	const candidates = /** @type {{ candidates?: Array<{ content?: { parts?: Array<{ text?: unknown }> } }> }} */ (
		data
	).candidates;
	const parts = candidates?.[0]?.content?.parts;
	if (!Array.isArray(parts)) return '';
	return parts
		.map((part) => (typeof part?.text === 'string' ? part.text : ''))
		.join('')
		.trim();
}

/**
 * Create a Gemini REST client with round-robin key rotation, cooldowns, and model fallback.
 * @param {GeminiManagerOptions} [options]
 */
export function createGeminiClient(options = {}) {
	const keys = Array.isArray(options.keys)
		? [...new Set(options.keys.map((k) => k.trim()).filter((k) => k && !isPlaceholderKey(k)))]
		: [];
	const primaryModel = (options.model || DEFAULT_MODEL).trim() || DEFAULT_MODEL;
	const rawModels = options.fallbackModels?.length
		? [primaryModel, ...options.fallbackModels]
		: [primaryModel, ...DEFAULT_FALLBACK_MODELS];
	const modelChain = [...new Set(rawModels.map((m) => m.trim()).filter(Boolean))];
	const fetchFn = options.fetchFn ?? globalThis.fetch;
	const nowFn = options.nowFn ?? Date.now;
	const cooldownMs = options.cooldownMs ?? DEFAULT_COOLDOWN_MS;
	const authCooldownMs = options.authCooldownMs ?? DEFAULT_AUTH_COOLDOWN_MS;
	const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;

	const cooldownUntil = new Array(keys.length).fill(0);
	let nextIndex = 0;
	let activeModelIdx = 0;

	/**
	 * @param {GeminiGenerateInput} input
	 * @returns {Promise<GeminiReplyResult>}
	 */
	async function generateReply(input) {
		if (keys.length === 0) {
			return { ok: false, attempts: 0, errorCode: 'NO_KEYS' };
		}

		/** @type {Array<{ role: 'user' | 'model', parts: Array<{ text: string }> }>} */
		const contents = [];
		if (Array.isArray(input.history)) {
			for (const turn of input.history) {
				if (!turn || (turn.role !== 'user' && turn.role !== 'assistant')) continue;
				const text = typeof turn.text === 'string' ? turn.text.trim() : '';
				if (!text) continue;
				contents.push({
					role: turn.role === 'assistant' ? 'model' : 'user',
					parts: [{ text }]
				});
			}
		}
		contents.push({
			role: 'user',
			parts: [{ text: input.query }]
		});

		const payload = JSON.stringify({
			systemInstruction: {
				parts: [{ text: input.systemInstruction }]
			},
			contents,
			generationConfig: {
				maxOutputTokens: 160,
				temperature: 0.7
			}
		});

		let attempts = 0;
		let modelIdx = activeModelIdx;

		while (modelIdx < modelChain.length) {
			const model = modelChain[modelIdx];
			/** @type {Set<number>} */
			const triedOnModel = new Set();
			let switchModel = false;

			while (triedOnModel.size < keys.length) {
				const now = nowFn();
				let selectedIdx = -1;

				for (let offset = 0; offset < keys.length; offset++) {
					const candidateIdx = (nextIndex + offset) % keys.length;
					if (!triedOnModel.has(candidateIdx) && cooldownUntil[candidateIdx] <= now) {
						selectedIdx = candidateIdx;
						break;
					}
				}

				if (selectedIdx === -1) {
					return { ok: false, attempts, errorCode: 'ALL_KEYS_EXHAUSTED' };
				}

				triedOnModel.add(selectedIdx);
				nextIndex = (selectedIdx + 1) % keys.length;
				attempts++;

				const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
				const controller = new AbortController();
				const timer = setTimeout(() => controller.abort(), timeoutMs);

				/** @type {Response} */
				let res;
				try {
					res = await fetchFn(url, {
						method: 'POST',
						headers: {
							'Content-Type': 'application/json',
							'x-goog-api-key': keys[selectedIdx]
						},
						body: payload,
						signal: controller.signal
					});
				} catch {
					clearTimeout(timer);
					cooldownUntil[selectedIdx] = nowFn() + Math.min(cooldownMs, TRANSIENT_MAX_COOLDOWN_MS);
					console.warn(`[gemini] keySlot #${selectedIdx + 1} request error on ${model}`);
					continue;
				} finally {
					clearTimeout(timer);
				}

				if (res.status === 404) {
					// Preserve current key slot priority when switching away from an unavailable model.
					nextIndex = selectedIdx;
					console.warn(`[gemini] model ${model} returned 404 on keySlot #${selectedIdx + 1}`);
					switchModel = true;
					break;
				}

				if (res.status === 429) {
					const waitMs = parseRetryAfterMs(res, cooldownMs);
					cooldownUntil[selectedIdx] = nowFn() + waitMs;
					console.warn(`[gemini] keySlot #${selectedIdx + 1} rate-limited (429) on ${model}`);
					continue;
				}

				if (res.status === 401 || res.status === 403) {
					cooldownUntil[selectedIdx] = nowFn() + authCooldownMs;
					console.warn(`[gemini] keySlot #${selectedIdx + 1} unauthorized (${res.status}) on ${model}`);
					continue;
				}

				if (res.status === 400) {
					const errBody = await res.text().catch(() => '');
					if (/API_KEY_INVALID|API key not valid/i.test(errBody)) {
						cooldownUntil[selectedIdx] = nowFn() + authCooldownMs;
						console.warn(`[gemini] keySlot #${selectedIdx + 1} invalid key (400) on ${model}`);
						continue;
					}
					console.warn(`[gemini] bad request (400) on keySlot #${selectedIdx + 1} for ${model}`);
					return { ok: false, attempts, errorCode: 'BAD_REQUEST' };
				}

				if (res.status >= 500) {
					cooldownUntil[selectedIdx] = nowFn() + Math.min(cooldownMs, TRANSIENT_MAX_COOLDOWN_MS);
					console.warn(`[gemini] keySlot #${selectedIdx + 1} server error (${res.status}) on ${model}`);
					continue;
				}

				if (!res.ok) {
					console.warn(`[gemini] unexpected status (${res.status}) on keySlot #${selectedIdx + 1} for ${model}`);
					return { ok: false, attempts, errorCode: 'BAD_REQUEST' };
				}

				const data = await res.json().catch(() => null);
				const text = extractCandidateText(data);
				if (!text) {
					console.warn(`[gemini] empty response payload on keySlot #${selectedIdx + 1} for ${model}`);
					return { ok: false, attempts, errorCode: 'INVALID_RESPONSE' };
				}

				return {
					ok: true,
					text,
					model,
					keySlot: selectedIdx + 1,
					attempts
				};
			}

			if (switchModel) {
				modelIdx++;
				activeModelIdx = modelIdx;
				continue;
			}

			return { ok: false, attempts, errorCode: 'ALL_KEYS_EXHAUSTED' };
		}

		return { ok: false, attempts, errorCode: 'ALL_KEYS_EXHAUSTED' };
	}

	return { generateReply };
}

/** @type {ReturnType<typeof createGeminiClient> | null} */
let defaultClient = null;
let defaultFingerprint = '';

/**
 * Return a lazily initialized singleton Gemini client configured from environment variables.
 */
export function getDefaultGeminiClient() {
	ensureGeminiEnvLoaded();
	const env = nodeProcess?.env ?? {};
	const keys = parseGeminiKeys(env);
	const model = (env.GEMINI_MODEL || DEFAULT_MODEL).trim() || DEFAULT_MODEL;
	const fingerprint = `${model}::${keys.join(',')}`;

	if (!defaultClient || defaultFingerprint !== fingerprint) {
		defaultClient = createGeminiClient({ keys, model });
		defaultFingerprint = fingerprint;
	}

	return defaultClient;
}
