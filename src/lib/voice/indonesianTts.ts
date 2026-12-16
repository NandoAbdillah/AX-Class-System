import { normalizeIndonesianForSpeech } from './indonesianTextNormalizer';

export type TtsStatus = 'idle' | 'loading-model' | 'synthesizing' | 'speaking' | 'error';

export type VoiceGender = 'female' | 'male';
export type VoiceMood = 'cheerful' | 'calm' | 'excited';

export interface TtsProgress {
	stage: 'phonemizer' | 'model' | 'ort' | 'synthesizing';
	loadedBytes?: number;
	totalBytes?: number;
	percent?: number;
}

export interface TtsSpeakOptions {
	messageId?: number;
	voiceGender?: VoiceGender;
	mood?: VoiceMood;
	onStateChange?: (status: TtsStatus, detail?: string) => void;
	onProgress?: (progress: TtsProgress) => void;
	onAudioReady?: (wavBuffer: ArrayBuffer, sampleRate: number) => void;
	onLevel?: (rms: number) => void;
}

export interface SynthesizedAudio {
	samples: Float32Array;
	sampleRate: number;
	wavBuffer: ArrayBuffer;
}

export interface IndonesianTtsController {
	unlockAudio(): void;
	prefetch(text: string, options?: Pick<TtsSpeakOptions, 'voiceGender' | 'mood'>): Promise<void>;
	preload(onProgress?: (progress: TtsProgress) => void): Promise<void>;
	synthesize(text: string, options?: TtsSpeakOptions): Promise<SynthesizedAudio>;
	speak(text: string, options?: TtsSpeakOptions): Promise<void>;
	stop(): void;
	isSupported(): boolean;
	getStatus(): TtsStatus;
}

interface PiperVoiceConfig {
	audio?: {
		sample_rate?: number;
	};
	espeak?: {
		voice?: string;
	};
	inference?: {
		noise_scale?: number;
		length_scale?: number;
		noise_w?: number;
	};
	num_speakers?: number;
	phoneme_id_map?: Record<string, number[]>;
}

interface PiperPhonemizeModule {
	callMain(args: string[]): number;
}

interface PiperPhonemizeResult {
	phoneme_ids?: number[];
	phonemes?: string[];
}

const MODEL_FILE = 'id_ID-news_tts-medium.onnx';
const CONFIG_FILE = 'id_ID-news_tts-medium.onnx.json';

const LOCAL_MODEL_URL = `/tts/models/${MODEL_FILE}`;
const LOCAL_CONFIG_URL = `/tts/models/${CONFIG_FILE}`;
const REMOTE_BASE = 'https://huggingface.co/rhasspy/piper-voices/resolve/main/id/id_ID/news_tts/medium';
const REMOTE_MODEL_URL = `${REMOTE_BASE}/${MODEL_FILE}`;
const REMOTE_CONFIG_URL = `${REMOTE_BASE}/${CONFIG_FILE}`;

const OPFS_DIR_NAME = 'lyfeeax-piper';
const CACHE_STORAGE_NAME = 'lyfeeax-tts-v1';
const CACHE_KEY_PREFIX = '/tts/cache/';
const WASM_BASE = '/tts/wasm/';
const DEFAULT_SAMPLE_RATE = 22050;

const memoryCache = new Map<string, ArrayBuffer>();

export function encodeWavPcm16(samples: Float32Array, sampleRate: number): ArrayBuffer {
	const dataByteLength = samples.length * 2;
	const buffer = new ArrayBuffer(44 + dataByteLength);
	const view = new DataView(buffer);

	writeAscii(view, 0, 'RIFF');
	view.setUint32(4, 36 + dataByteLength, true);
	writeAscii(view, 8, 'WAVE');
	writeAscii(view, 12, 'fmt ');
	view.setUint32(16, 16, true);
	view.setUint16(20, 1, true);
	view.setUint16(22, 1, true);
	view.setUint32(24, sampleRate, true);
	view.setUint32(28, sampleRate * 2, true);
	view.setUint16(32, 2, true);
	view.setUint16(34, 16, true);
	writeAscii(view, 36, 'data');
	view.setUint32(40, dataByteLength, true);

	let offset = 44;
	for (let i = 0; i < samples.length; i += 1) {
		const clamped = Math.max(-1, Math.min(1, samples[i]));
		const int16 = clamped < 0 ? Math.round(clamped * 0x8000) : Math.round(clamped * 0x7fff);
		view.setInt16(offset, int16, true);
		offset += 2;
	}

	return buffer;
}

function writeAscii(view: DataView, offset: number, text: string): void {
	for (let i = 0; i < text.length; i += 1) {
		view.setUint8(offset + i, text.charCodeAt(i));
	}
}

function yieldFrame(): Promise<void> {
	if (typeof requestAnimationFrame === 'function') {
		return new Promise((resolve) => requestAnimationFrame(() => resolve()));
	}
	return new Promise((resolve) => setTimeout(resolve, 0));
}

function isHtmlResponse(res: Response): boolean {
	const contentType = (res.headers.get('content-type') || '').toLowerCase();
	return contentType.includes('text/html');
}

async function readFromOpfs(key: string): Promise<ArrayBuffer | null> {
	try {
		if (typeof navigator === 'undefined' || !navigator.storage?.getDirectory) return null;
		const root = await navigator.storage.getDirectory();
		const dir = await root.getDirectoryHandle(OPFS_DIR_NAME, { create: false });
		const fileHandle = await dir.getFileHandle(key, { create: false });
		const file = await fileHandle.getFile();
		const buf = await file.arrayBuffer();
		return buf.byteLength > 0 ? buf : null;
	} catch {
		return null;
	}
}

async function writeToOpfs(key: string, buffer: ArrayBuffer): Promise<void> {
	try {
		if (typeof navigator === 'undefined' || !navigator.storage?.getDirectory) return;
		const root = await navigator.storage.getDirectory();
		const dir = await root.getDirectoryHandle(OPFS_DIR_NAME, { create: true });
		const fileHandle = await dir.getFileHandle(key, { create: true });
		const writable = await fileHandle.createWritable();
		await writable.write(buffer);
		await writable.close();
	} catch {
		// Ignore storage quota or private-mode OPFS failures and fall back to Cache API / RAM.
	}
}

async function readFromCacheStorage(key: string): Promise<ArrayBuffer | null> {
	try {
		if (typeof caches === 'undefined') return null;
		const cache = await caches.open(CACHE_STORAGE_NAME);
		const match = await cache.match(`${CACHE_KEY_PREFIX}${key}`);
		if (!match) return null;
		const buf = await match.arrayBuffer();
		return buf.byteLength > 0 ? buf : null;
	} catch {
		return null;
	}
}

async function writeToCacheStorage(key: string, buffer: ArrayBuffer, contentType: string): Promise<void> {
	try {
		if (typeof caches === 'undefined') return;
		const cache = await caches.open(CACHE_STORAGE_NAME);
		await cache.put(
			`${CACHE_KEY_PREFIX}${key}`,
			new Response(buffer.slice(0), {
				headers: { 'content-type': contentType }
			})
		);
	} catch {
		// Ignore non-secure origin or CacheStorage quota failures.
	}
}

async function readCachedAsset(key: string): Promise<ArrayBuffer | null> {
	const inRam = memoryCache.get(key);
	if (inRam && inRam.byteLength > 0) return inRam;

	const opfs = await readFromOpfs(key);
	if (opfs) {
		memoryCache.set(key, opfs);
		return opfs;
	}

	const cached = await readFromCacheStorage(key);
	if (cached) {
		memoryCache.set(key, cached);
		return cached;
	}

	return null;
}

async function writeCachedAsset(key: string, buffer: ArrayBuffer, contentType: string): Promise<void> {
	memoryCache.set(key, buffer);
	await writeToOpfs(key, buffer);
	await writeToCacheStorage(key, buffer, contentType);
}

async function readResponseWithProgress(
	res: Response,
	onProgress?: (loadedBytes: number, totalBytes?: number) => void
): Promise<ArrayBuffer> {
	const totalHeader = Number(res.headers.get('content-length'));
	const totalBytes = Number.isFinite(totalHeader) && totalHeader > 0 ? totalHeader : undefined;

	if (!res.body || !onProgress) {
		const buf = await res.arrayBuffer();
		onProgress?.(buf.byteLength, totalBytes ?? buf.byteLength);
		return buf;
	}

	const reader = res.body.getReader();
	const chunks: Uint8Array[] = [];
	let loadedBytes = 0;

	while (true) {
		const { done, value } = await reader.read();
		if (done) break;
		if (value && value.byteLength > 0) {
			chunks.push(value);
			loadedBytes += value.byteLength;
			onProgress(loadedBytes, totalBytes);
		}
	}

	const merged = new Uint8Array(loadedBytes);
	let offset = 0;
	for (const chunk of chunks) {
		merged.set(chunk, offset);
		offset += chunk.byteLength;
	}
	return merged.buffer;
}

async function fetchAssetWithFallback(
	key: string,
	localUrl: string,
	remoteUrl: string,
	contentType: string,
	validate: (buf: ArrayBuffer) => boolean,
	onProgress?: (loadedBytes: number, totalBytes?: number) => void
): Promise<ArrayBuffer> {
	const cached = await readCachedAsset(key);
	if (cached && validate(cached)) {
		onProgress?.(cached.byteLength, cached.byteLength);
		return cached;
	}

	for (const url of [localUrl, remoteUrl]) {
		try {
			const res = await fetch(url);
			if (!res.ok || isHtmlResponse(res)) continue;
			const buf = await readResponseWithProgress(res, onProgress);
			if (!validate(buf)) continue;
			await writeCachedAsset(key, buf, contentType);
			return buf;
		} catch {
			// Fall through to remote Hugging Face primary URL when local override is absent.
		}
	}

	throw new Error(`Gagal mengunduh aset suara Indonesia (${key}).`);
}

function mapPhonemesToIds(
	parsed: PiperPhonemizeResult,
	phonemeIdMap?: Record<string, number[]>
): number[] {
	if (phonemeIdMap && Array.isArray(parsed.phonemes) && parsed.phonemes.length > 0) {
		const bos = phonemeIdMap['^'] ?? [1];
		const eos = phonemeIdMap['$'] ?? [2];
		const pad = phonemeIdMap['_'] ?? [0];
		const ids: number[] = [...bos, ...pad];
		for (const phoneme of parsed.phonemes) {
			const mapped = phonemeIdMap[phoneme];
			if (mapped && mapped.length > 0) {
				ids.push(...mapped, ...pad);
			}
		}
		ids.push(...eos);
		return ids;
	}
	return Array.isArray(parsed.phoneme_ids) ? parsed.phoneme_ids : [];
}

function concatSamples(chunks: Float32Array[], sampleRate: number): Float32Array {
	if (chunks.length === 0) return new Float32Array(0);
	if (chunks.length === 1) return chunks[0];

	const pauseSamples = Math.floor(sampleRate * 0.12);
	const totalLength = chunks.reduce((sum, chunk, idx) => {
		return sum + chunk.length + (idx < chunks.length - 1 ? pauseSamples : 0);
	}, 0);

	const merged = new Float32Array(totalLength);
	let offset = 0;
	for (let i = 0; i < chunks.length; i += 1) {
		merged.set(chunks[i], offset);
		offset += chunks[i].length;
		if (i < chunks.length - 1) {
			offset += pauseSamples;
		}
	}
	return merged;
}

function isNotAllowedError(error: unknown): boolean {
	if (!error || typeof error !== 'object') return false;
	const err = error as { name?: string; message?: string };
	if (err.name === 'NotAllowedError') return true;
	return typeof err.message === 'string' && err.message.toLowerCase().includes('notallowed');
}

async function resumeWithTimeout(ctx: AudioContext, timeoutMs = 250): Promise<void> {
	let timer: ReturnType<typeof setTimeout> | undefined;
	try {
		await Promise.race([
			ctx.resume(),
			new Promise<void>((resolve) => {
				timer = setTimeout(resolve, timeoutMs);
			})
		]);
	} finally {
		if (timer !== undefined) clearTimeout(timer);
	}
}

export function createIndonesianTts(): IndonesianTtsController {
	if (typeof window === 'undefined') {
		return {
			unlockAudio() {},
			async prefetch() {},
			async preload() {},
			async synthesize() {
				throw new Error('TTS hanya didukung di browser.');
			},
			async speak() {},
			stop() {},
			isSupported() {
				return false;
			},
			getStatus() {
				return 'idle';
			}
		};
	}

	let status: TtsStatus = 'idle';
	let utteranceSeq = 0;
	let stoppedSeq = -1;
	let audioContext: AudioContext | null = null;
	let activeSource: AudioBufferSourceNode | null = null;
	let activeAudioEl: HTMLAudioElement | null = null;
	let activeObjectUrl: string | null = null;
	let resolvePlayback: (() => void) | null = null;
	let activeStateChange: ((status: TtsStatus, detail?: string) => void) | undefined;
	let levelRaf = 0;
	let activeOnLevel: ((rms: number) => void) | undefined;
	let synthesisChain: Promise<unknown> = Promise.resolve();

	type OrtModule = typeof import('onnxruntime-web/wasm');
	let ortModule: OrtModule | null = null;
	let session: import('onnxruntime-web/wasm').InferenceSession | null = null;
	let voiceConfig: PiperVoiceConfig | null = null;
	let phonemizer: PiperPhonemizeModule | null = null;
	let phonemizeStdout: string[] = [];
	let loadPromise: Promise<void> | null = null;
	const progressListeners = new Set<(progress: TtsProgress) => void>();
	const NEURAL_CACHE_LIMIT = 24;
	const neuralMp3Cache = new Map<string, ArrayBuffer>();
	const neuralInFlight = new Map<string, Promise<ArrayBuffer | null>>();

	function getCachedNeuralMp3(key: string): ArrayBuffer | null {
		const hit = neuralMp3Cache.get(key);
		if (!hit) return null;
		neuralMp3Cache.delete(key);
		neuralMp3Cache.set(key, hit);
		return hit;
	}

	function setCachedNeuralMp3(key: string, bytes: ArrayBuffer): void {
		if (neuralMp3Cache.has(key)) {
			neuralMp3Cache.delete(key);
		} else if (neuralMp3Cache.size >= NEURAL_CACHE_LIMIT) {
			const oldest = neuralMp3Cache.keys().next().value;
			if (oldest !== undefined) neuralMp3Cache.delete(oldest);
		}
		neuralMp3Cache.set(key, bytes);
	}

	async function fetchNeuralMp3(
		normalized: string,
		voiceGender: VoiceGender,
		mood: VoiceMood
	): Promise<ArrayBuffer | null> {
		const cacheKey = `${voiceGender}|${mood}|${normalized}`;
		const cached = getCachedNeuralMp3(cacheKey);
		if (cached) return cached;

		const existing = neuralInFlight.get(cacheKey);
		if (existing) return existing;

		const pending = (async () => {
			try {
				const res = await fetch('/api/tts', {
					method: 'POST',
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify({
						text: normalized,
						voiceGender,
						mood
					})
				});
				if (!res.ok) return null;
				const mp3Bytes = await res.arrayBuffer();
				if (mp3Bytes.byteLength < 64) return null;
				setCachedNeuralMp3(cacheKey, mp3Bytes);
				return mp3Bytes;
			} catch {
				return null;
			} finally {
				neuralInFlight.delete(cacheKey);
			}
		})();

		neuralInFlight.set(cacheKey, pending);
		return pending;
	}

	function notifyProgress(progress: TtsProgress): void {
		for (const listener of progressListeners) {
			listener(progress);
		}
	}

	function setStatus(next: TtsStatus, onStateChange?: (s: TtsStatus, detail?: string) => void, detail?: string): void {
		status = next;
		onStateChange?.(next, detail);
	}

	function getAudioCtor(): typeof AudioContext | null {
		const win = window as Window & { webkitAudioContext?: typeof AudioContext };
		return window.AudioContext ?? win.webkitAudioContext ?? null;
	}

	function ensureAudioContext(): AudioContext | null {
		if (!audioContext) {
			const Ctor = getAudioCtor();
			if (!Ctor) return null;
			audioContext = new Ctor();
		}
		return audioContext;
	}

	function unlockAudio(): void {
		try {
			const ctx = ensureAudioContext();
			if (ctx && ctx.state === 'suspended') {
				ctx.resume().catch(() => {});
			}
		} catch {
			// AudioContext construction may wait until a later user gesture.
		}
	}

	function stopLevelMeter(): void {
		if (levelRaf) {
			cancelAnimationFrame(levelRaf);
			levelRaf = 0;
		}
		if (activeOnLevel) {
			activeOnLevel(0);
			activeOnLevel = undefined;
		}
	}

	function stopActivePlayback(): void {
		stopLevelMeter();
		if (activeSource) {
			try {
				activeSource.onended = null;
				activeSource.stop();
			} catch {
				// Source may already be stopped.
			}
			try {
				activeSource.disconnect();
			} catch {
				// Ignore disconnect errors.
			}
			activeSource = null;
		}

		if (activeAudioEl) {
			try {
				activeAudioEl.onended = null;
				activeAudioEl.onerror = null;
				activeAudioEl.pause();
				activeAudioEl.removeAttribute('src');
				activeAudioEl.load();
			} catch {
				// Ignore teardown errors.
			}
			activeAudioEl = null;
		}

		if (activeObjectUrl) {
			URL.revokeObjectURL(activeObjectUrl);
			activeObjectUrl = null;
		}

		if (resolvePlayback) {
			const done = resolvePlayback;
			resolvePlayback = null;
			done();
		}
	}

	function stop(): void {
		utteranceSeq += 1;
		stoppedSeq = utteranceSeq;
		stopActivePlayback();
		const notify = activeStateChange;
		activeStateChange = undefined;
		if (status === 'speaking' || status === 'synthesizing' || status === 'loading-model') {
			setStatus('idle', notify);
		}
	}

	function enqueueSynthesis<T>(task: () => Promise<T>): Promise<T> {
		const next = synthesisChain.then(task, task);
		synthesisChain = next.catch(() => {});
		return next;
	}

	async function ensureLoaded(onProgress?: (progress: TtsProgress) => void): Promise<void> {
		if (onProgress) progressListeners.add(onProgress);
		if (session && voiceConfig && phonemizer && ortModule) {
			if (onProgress) progressListeners.delete(onProgress);
			return;
		}

		if (!loadPromise) {
			loadPromise = (async () => {
				try {
					notifyProgress({ stage: 'phonemizer', percent: 5 });
					await yieldFrame();

					const phonemizeModuleUrl = `${WASM_BASE}piper_phonemize.mjs`;
					const { createPiperPhonemize } = (await import(/* @vite-ignore */ phonemizeModuleUrl)) as {
						createPiperPhonemize: (arg: Record<string, unknown>) => Promise<PiperPhonemizeModule>;
					};

					phonemizer = await createPiperPhonemize({
						locateFile: (file: string) => `${WASM_BASE}${file}`,
						print: (line: string) => {
							phonemizeStdout.push(line);
						},
						printErr: () => {}
					});
					notifyProgress({ stage: 'phonemizer', percent: 20 });

					const configBuffer = await fetchAssetWithFallback(
						CONFIG_FILE,
						LOCAL_CONFIG_URL,
						REMOTE_CONFIG_URL,
						'application/json',
						(buf) => {
							try {
								const parsed = JSON.parse(new TextDecoder().decode(buf)) as PiperVoiceConfig;
								return Boolean(parsed && typeof parsed.phoneme_id_map === 'object');
							} catch {
								return false;
							}
						}
					);
					voiceConfig = JSON.parse(new TextDecoder().decode(configBuffer)) as PiperVoiceConfig;

					const modelBuffer = await fetchAssetWithFallback(
						MODEL_FILE,
						LOCAL_MODEL_URL,
						REMOTE_MODEL_URL,
						'application/octet-stream',
						(buf) => buf.byteLength > 1024,
						(loadedBytes, totalBytes) => {
							const ratio = totalBytes && totalBytes > 0 ? loadedBytes / totalBytes : undefined;
							const percent = ratio !== undefined ? Math.min(90, Math.round(20 + ratio * 70)) : undefined;
							notifyProgress({ stage: 'model', loadedBytes, totalBytes, percent });
						}
					);

					notifyProgress({ stage: 'ort', percent: 92 });
					await yieldFrame();

					const ort = await import('onnxruntime-web/wasm');
					ort.env.wasm.proxy = false;
					ort.env.wasm.numThreads = 1;
					ort.env.wasm.wasmPaths = WASM_BASE;
					ortModule = ort;

					session = await ort.InferenceSession.create(new Uint8Array(modelBuffer), {
						executionProviders: ['wasm']
					});

					notifyProgress({ stage: 'ort', percent: 100 });
				} catch (error) {
					loadPromise = null;
					throw error;
				}
			})();
		}

		try {
			await loadPromise;
		} finally {
			if (onProgress) progressListeners.delete(onProgress);
			if (progressListeners.size === 0 && !session) {
				loadPromise = null;
			}
		}
	}

	async function runSynthesis(
		text: string,
		options?: TtsSpeakOptions,
		isCancelled?: () => boolean
	): Promise<SynthesizedAudio | null> {
		if (isCancelled?.()) return null;

		const normalized = normalizeIndonesianForSpeech(text);
		if (!normalized) {
			const empty = new Float32Array(0);
			return {
				samples: empty,
				sampleRate: DEFAULT_SAMPLE_RATE,
				wavBuffer: encodeWavPcm16(empty, DEFAULT_SAMPLE_RATE)
			};
		}

		if (!session || !voiceConfig || !phonemizer || !ortModule) {
			setStatus('loading-model', options?.onStateChange);
			await ensureLoaded(options?.onProgress);
		}

		if (isCancelled?.()) return null;
		if (!session || !voiceConfig || !phonemizer || !ortModule) {
			throw new Error('Model suara Piper gagal dimuat.');
		}

		setStatus('synthesizing', options?.onStateChange);
		options?.onProgress?.({ stage: 'synthesizing', percent: 100 });
		await yieldFrame();
		if (isCancelled?.()) return null;

		phonemizeStdout = [];
		phonemizer.callMain([
			'-l',
			voiceConfig.espeak?.voice || 'id',
			'--espeak_data',
			'/espeak-ng-data',
			'--input',
			JSON.stringify([{ text: normalized }])
		]);

		const lines = phonemizeStdout.map((line) => line.trim()).filter(Boolean);
		const sampleRate = voiceConfig.audio?.sample_rate ?? DEFAULT_SAMPLE_RATE;
		const noiseScale = voiceConfig.inference?.noise_scale ?? 0.5;
		const lengthScale = voiceConfig.inference?.length_scale ?? 1;
		const noiseW = voiceConfig.inference?.noise_w ?? 0.333;
		const scalesTensor = new ortModule.Tensor('float32', Float32Array.from([noiseScale, lengthScale, noiseW]), [3]);

		const audioChunks: Float32Array[] = [];
		for (const line of lines) {
			if (isCancelled?.()) return null;
			const parsed = JSON.parse(line) as PiperPhonemizeResult;
			const phonemeIds = mapPhonemesToIds(parsed, voiceConfig.phoneme_id_map);
			if (phonemeIds.length === 0) continue;

			const inputTensor = new ortModule.Tensor(
				'int64',
				BigInt64Array.from(phonemeIds, (id) => BigInt(id)),
				[1, phonemeIds.length]
			);
			const lengthTensor = new ortModule.Tensor('int64', BigInt64Array.from([BigInt(phonemeIds.length)]), [1]);

			const feeds: Record<string, import('onnxruntime-web/wasm').Tensor> = {
				input: inputTensor,
				input_lengths: lengthTensor,
				scales: scalesTensor
			};
			if ((voiceConfig.num_speakers ?? 1) > 1) {
				feeds.sid = new ortModule.Tensor('int64', BigInt64Array.from([0n]), [1]);
			}

			const outputs = await session.run(feeds);
			if (isCancelled?.()) return null;
			const outputTensor = outputs.output ?? Object.values(outputs)[0];
			if (outputTensor?.data instanceof Float32Array) {
				audioChunks.push(new Float32Array(outputTensor.data));
			}
		}

		if (isCancelled?.()) return null;
		const samples = concatSamples(audioChunks, sampleRate);
		const wavBuffer = encodeWavPcm16(samples, sampleRate);
		options?.onAudioReady?.(wavBuffer, sampleRate);

		return { samples, sampleRate, wavBuffer };
	}

	async function synthesizeNeuralServer(
		text: string,
		options: TtsSpeakOptions | undefined,
		isCancelled: () => boolean
	): Promise<{ audioBuffer?: AudioBuffer; mp3Bytes?: ArrayBuffer } | null> {
		const normalized = normalizeIndonesianForSpeech(text);
		if (!normalized || isCancelled()) return null;

		const mp3Bytes = await fetchNeuralMp3(
			normalized,
			options?.voiceGender ?? 'female',
			options?.mood ?? 'cheerful'
		);
		if (!mp3Bytes || isCancelled()) return null;

		const ctx = ensureAudioContext();
		if (ctx) {
			try {
				const decoded = await ctx.decodeAudioData(mp3Bytes.slice(0));
				if (!isCancelled()) {
					if (options?.onAudioReady) {
						const mono = new Float32Array(decoded.getChannelData(0));
						options.onAudioReady(encodeWavPcm16(mono, decoded.sampleRate), decoded.sampleRate);
					}
					return { audioBuffer: decoded, mp3Bytes };
				}
			} catch {
				// Fall back to direct HTMLAudioElement MP3 playback below.
			}
		}
		return { mp3Bytes };
	}

	async function playMp3Element(
		mp3Bytes: ArrayBuffer,
		seq: number,
		onStateChange?: (status: TtsStatus, detail?: string) => void
	): Promise<void> {
		if (seq !== utteranceSeq) return;
		const blob = new Blob([mp3Bytes], { type: 'audio/mpeg' });
		const url = URL.createObjectURL(blob);
		const audio = new Audio(url);
		activeAudioEl = audio;
		activeObjectUrl = url;

		try {
			await audio.play();
		} catch (error) {
			stopActivePlayback();
			if (isNotAllowedError(error)) {
				setStatus('error', onStateChange, 'AUTOPLAY_BLOCKED');
				return;
			}
			throw error;
		}

		if (seq !== utteranceSeq) {
			stopActivePlayback();
			return;
		}

		setStatus('speaking', onStateChange);
		await new Promise<void>((resolve) => {
			resolvePlayback = resolve;
			const finish = () => {
				if (activeAudioEl === audio) {
					stopActivePlayback();
				}
				resolve();
			};
			audio.onended = finish;
			audio.onerror = finish;
		});

		if (seq === utteranceSeq && status === 'speaking') {
			setStatus('idle', onStateChange);
		}
	}

	async function playDecodedBuffer(
		audioBuffer: AudioBuffer,
		seq: number,
		onStateChange?: (status: TtsStatus, detail?: string) => void,
		options?: { playbackRate?: number; onLevel?: (rms: number) => void }
	): Promise<boolean> {
		if (seq !== utteranceSeq || audioBuffer.length === 0) return false;
		const rate = options?.playbackRate ?? 1;
		const ctx = ensureAudioContext();
		if (!ctx) return false;

		try {
			if (ctx.state === 'suspended') {
				await resumeWithTimeout(ctx, 250);
			}
		} catch (error) {
			if (isNotAllowedError(error)) {
				setStatus('error', onStateChange, 'AUTOPLAY_BLOCKED');
				return true;
			}
		}

		if (seq !== utteranceSeq) return true;
		if (ctx.state !== 'running') {
			setStatus('error', onStateChange, 'AUTOPLAY_BLOCKED');
			return true;
		}

		const source = ctx.createBufferSource();
		source.buffer = audioBuffer;
		source.playbackRate.value = rate;

		if (options?.onLevel && typeof ctx.createAnalyser === 'function') {
			const analyser = ctx.createAnalyser();
			analyser.fftSize = 128;
			source.connect(analyser);
			analyser.connect(ctx.destination);
			const timeData = new Uint8Array(analyser.fftSize);
			activeOnLevel = options.onLevel;
			const sampleLevel = () => {
				if (seq !== utteranceSeq || activeSource !== source) return;
				analyser.getByteTimeDomainData(timeData);
				let sum = 0;
				for (let i = 0; i < timeData.length; i += 1) {
					const v = (timeData[i] - 128) / 128;
					sum += v * v;
				}
				const rms = Math.min(1, Math.sqrt(sum / timeData.length) * 3.2);
				options.onLevel?.(rms);
				levelRaf = requestAnimationFrame(sampleLevel);
			};
			levelRaf = requestAnimationFrame(sampleLevel);
		} else {
			source.connect(ctx.destination);
		}

		activeSource = source;
		setStatus('speaking', onStateChange);

		await new Promise<void>((resolve) => {
			resolvePlayback = resolve;
			source.onended = () => {
				stopLevelMeter();
				if (activeSource === source) {
					try {
						source.disconnect();
					} catch {
						// Ignore disconnect errors.
					}
					activeSource = null;
				}
				if (resolvePlayback === resolve) {
					resolvePlayback = null;
				}
				resolve();
			};
			source.start(0);
		});

		if (seq === utteranceSeq && status === 'speaking') {
			setStatus('idle', onStateChange);
		}
		return true;
	}

	async function playAudioBuffer(
		samples: Float32Array,
		sampleRate: number,
		wavBuffer: ArrayBuffer,
		seq: number,
		onStateChange?: (status: TtsStatus, detail?: string) => void,
		options?: { playbackRate?: number; onLevel?: (rms: number) => void }
	): Promise<void> {
		if (seq !== utteranceSeq || samples.length === 0) return;
		const rate = options?.playbackRate ?? 1;

		const ctx = ensureAudioContext();
		if (ctx) {
			const audioBuffer = ctx.createBuffer(1, samples.length, sampleRate);
			audioBuffer.getChannelData(0).set(samples);
			await playDecodedBuffer(audioBuffer, seq, onStateChange, options);
			return;
		}

		const blob = new Blob([wavBuffer], { type: 'audio/wav' });
		const url = URL.createObjectURL(blob);
		const audio = new Audio(url);
		audio.playbackRate = rate;
		activeAudioEl = audio;
		activeObjectUrl = url;

		try {
			await audio.play();
		} catch (error) {
			stopActivePlayback();
			if (isNotAllowedError(error)) {
				setStatus('error', onStateChange, 'AUTOPLAY_BLOCKED');
				return;
			}
			throw error;
		}

		if (seq !== utteranceSeq) {
			stopActivePlayback();
			return;
		}

		setStatus('speaking', onStateChange);
		await new Promise<void>((resolve) => {
			resolvePlayback = resolve;
			const finish = () => {
				if (activeAudioEl === audio) {
					stopActivePlayback();
				}
				resolve();
			};
			audio.onended = finish;
			audio.onerror = finish;
		});

		if (seq === utteranceSeq && status === 'speaking') {
			setStatus('idle', onStateChange);
		}
	}

	return {
		unlockAudio,
		async prefetch(text: string, options?: Pick<TtsSpeakOptions, 'voiceGender' | 'mood'>): Promise<void> {
			const normalized = normalizeIndonesianForSpeech(text);
			if (!normalized) return;
			await fetchNeuralMp3(normalized, options?.voiceGender ?? 'female', options?.mood ?? 'cheerful');
		},
		async preload(onProgress?: (progress: TtsProgress) => void): Promise<void> {
			if (session && voiceConfig && phonemizer && ortModule) return;
			status = 'loading-model';
			try {
				await ensureLoaded(onProgress);
				if (status === 'loading-model') status = 'idle';
			} catch (error) {
				status = 'error';
				throw error;
			}
		},
		async synthesize(text: string, options?: TtsSpeakOptions): Promise<SynthesizedAudio> {
			try {
				const result = await enqueueSynthesis(() => runSynthesis(text, options));
				if (!result) {
					throw new Error('Sintesis suara dibatalkan.');
				}
				if (status === 'synthesizing' || status === 'loading-model') {
					setStatus('idle', options?.onStateChange);
				}
				return result;
			} catch (error) {
				const detail = error instanceof Error ? error.message : 'Sintesis suara gagal.';
				setStatus('error', options?.onStateChange, detail);
				throw error;
			}
		},
		async speak(text: string, options?: TtsSpeakOptions): Promise<void> {
			const seq = ++utteranceSeq;
			const isCancelled = () => seq !== utteranceSeq;
			stopActivePlayback();
			activeStateChange = options?.onStateChange;

			try {
				setStatus('synthesizing', options?.onStateChange);
				try {
					const neural = await synthesizeNeuralServer(text, options, isCancelled);
					if (isCancelled()) return;
					if (neural?.audioBuffer) {
						await playDecodedBuffer(neural.audioBuffer, seq, options?.onStateChange, {
							playbackRate: 1,
							onLevel: options?.onLevel
						});
						return;
					}
					if (neural?.mp3Bytes) {
						await playMp3Element(neural.mp3Bytes, seq, options?.onStateChange);
						return;
					}
				} catch {
					// Fall back to local Piper VITS WASM when /api/tts is unavailable offline.
				}

				if (isCancelled()) return;
				const synthesized = await enqueueSynthesis(() => runSynthesis(text, options, isCancelled));
				if (!synthesized || isCancelled()) {
					if (utteranceSeq === stoppedSeq && status !== 'idle') {
						status = 'idle';
					} else if (seq === utteranceSeq && status !== 'idle') {
						setStatus('idle', options?.onStateChange);
					}
					return;
				}
				const piperRate = options?.voiceGender === 'male' ? 1 : 1.1;
				await playAudioBuffer(
					synthesized.samples,
					synthesized.sampleRate,
					synthesized.wavBuffer,
					seq,
					options?.onStateChange,
					{ playbackRate: piperRate, onLevel: options?.onLevel }
				);
			} catch (error) {
				if (isCancelled()) {
					if (utteranceSeq === stoppedSeq && status !== 'idle') {
						status = 'idle';
					}
					return;
				}
				const detail = isNotAllowedError(error)
					? 'AUTOPLAY_BLOCKED'
					: error instanceof Error
						? error.message
						: 'Pemutaran suara gagal.';
				setStatus('error', options?.onStateChange, detail);
			} finally {
				if (seq === utteranceSeq) {
					activeStateChange = undefined;
				}
			}
		},
		stop,
		isSupported(): boolean {
			return typeof WebAssembly === 'object' && typeof fetch === 'function';
		},
		getStatus(): TtsStatus {
			return status;
		}
	};
}
