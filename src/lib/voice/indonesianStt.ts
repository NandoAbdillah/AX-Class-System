export type SttState = 'idle' | 'listening' | 'error' | 'unsupported';

export type SttErrorCode =
	| 'unsupported'
	| 'permission-denied'
	| 'no-speech'
	| 'audio-capture'
	| 'network'
	| 'aborted'
	| 'unknown';

export interface SttCallbacks {
	onStateChange?: (state: SttState) => void;
	onInterim?: (transcript: string) => void;
	onFinal?: (transcript: string) => void;
	onError?: (code: SttErrorCode, messageId: string) => void;
}

export interface IndonesianSttController {
	isSupported(): boolean;
	start(callbacks: SttCallbacks): boolean;
	stop(): void;
	abort(): void;
}

interface SpeechRecognitionAlternativeLike {
	readonly transcript: string;
	readonly confidence: number;
}

interface SpeechRecognitionResultLike {
	readonly isFinal: boolean;
	readonly length: number;
	item(index: number): SpeechRecognitionAlternativeLike;
	[index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionResultListLike {
	readonly length: number;
	item(index: number): SpeechRecognitionResultLike;
	[index: number]: SpeechRecognitionResultLike;
}

interface SpeechRecognitionEventLike extends Event {
	readonly resultIndex: number;
	readonly results: SpeechRecognitionResultListLike;
}

interface SpeechRecognitionErrorEventLike extends Event {
	readonly error: string;
	readonly message?: string;
}

interface SpeechRecognitionLike extends EventTarget {
	lang: string;
	interimResults: boolean;
	continuous: boolean;
	maxAlternatives: number;
	onstart: ((this: SpeechRecognitionLike, ev: Event) => unknown) | null;
	onresult: ((this: SpeechRecognitionLike, ev: SpeechRecognitionEventLike) => unknown) | null;
	onerror: ((this: SpeechRecognitionLike, ev: SpeechRecognitionErrorEventLike) => unknown) | null;
	onend: ((this: SpeechRecognitionLike, ev: Event) => unknown) | null;
	start(): void;
	stop(): void;
	abort(): void;
}

interface SpeechRecognitionConstructorLike {
	new (): SpeechRecognitionLike;
}

interface WindowWithSpeechRecognition extends Window {
	SpeechRecognition?: SpeechRecognitionConstructorLike;
	webkitSpeechRecognition?: SpeechRecognitionConstructorLike;
}

const UNSUPPORTED_MESSAGE =
	'Browser ini belum mendukung input suara mikrofon. Gunakan Chrome atau Edge, atau ketik pertanyaan Anda.';

function getSpeechRecognitionCtor(): SpeechRecognitionConstructorLike | null {
	if (typeof window === 'undefined') return null;
	const win = window as WindowWithSpeechRecognition;
	return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

function mapRecognitionError(rawError: string): { code: SttErrorCode; message: string } {
	switch (rawError) {
		case 'not-allowed':
		case 'service-not-allowed':
			return {
				code: 'permission-denied',
				message:
					'Izin mikrofon ditolak. Aktifkan akses mikrofon di pengaturan browser atau ketik pertanyaan Anda.'
			};
		case 'no-speech':
			return {
				code: 'no-speech',
				message: 'Suara tidak terdengar. Dekatkan mikrofon lalu tekan Bicara untuk mencoba lagi.'
			};
		case 'audio-capture':
			return {
				code: 'audio-capture',
				message:
					'Mikrofon tidak terdeteksi atau sedang digunakan aplikasi lain. Periksa perangkat audio Anda.'
			};
		case 'network':
			return {
				code: 'network',
				message:
					'Layanan pengenalan suara membutuhkan koneksi internet. Periksa jaringan atau ketik pertanyaan Anda.'
			};
		case 'aborted':
			return {
				code: 'aborted',
				message: 'Perekaman suara dibatalkan. Tekan Bicara untuk mengulangi.'
			};
		default:
			return {
				code: 'unknown',
				message: 'Gagal memproses suara dari mikrofon. Silakan coba lagi atau ketik pertanyaan Anda.'
			};
	}
}

export function createIndonesianStt(): IndonesianSttController {
	if (typeof window === 'undefined') {
		return {
			isSupported() {
				return false;
			},
			start(callbacks) {
				callbacks.onStateChange?.('unsupported');
				callbacks.onError?.('unsupported', UNSUPPORTED_MESSAGE);
				return false;
			},
			stop() {},
			abort() {}
		};
	}

	let activeRecognition: SpeechRecognitionLike | null = null;
	let activeCallbacks: SttCallbacks = {};
	let sessionId = 0;
	let userStopped = false;
	let userAborted = false;
	let finalEmitted = false;
	let errored = false;
	let latestTranscript = '';

	function detachRecognition(instance: SpeechRecognitionLike | null): void {
		if (!instance) return;
		instance.onstart = null;
		instance.onresult = null;
		instance.onerror = null;
		instance.onend = null;
	}

	function teardownActive(mode: 'stop' | 'abort'): void {
		const instance = activeRecognition;
		if (!instance) return;

		if (mode === 'abort') {
			userAborted = true;
			sessionId += 1;
			detachRecognition(instance);
			activeRecognition = null;
			try {
				instance.abort();
			} catch {
				// Recognition may already be inactive.
			}
			activeCallbacks.onStateChange?.('idle');
			return;
		}

		userStopped = true;
		try {
			instance.stop();
		} catch {
			detachRecognition(instance);
			activeRecognition = null;
			activeCallbacks.onStateChange?.('idle');
		}
	}

	return {
		isSupported(): boolean {
			return getSpeechRecognitionCtor() !== null;
		},

		start(callbacks: SttCallbacks): boolean {
			const Ctor = getSpeechRecognitionCtor();
			if (!Ctor) {
				callbacks.onStateChange?.('unsupported');
				callbacks.onError?.('unsupported', UNSUPPORTED_MESSAGE);
				return false;
			}

			if (activeRecognition) {
				teardownActive('abort');
			}

			const currentSession = ++sessionId;
			activeCallbacks = callbacks;
			userStopped = false;
			userAborted = false;
			finalEmitted = false;
			errored = false;
			latestTranscript = '';

			let recognition: SpeechRecognitionLike;
			try {
				recognition = new Ctor();
			} catch {
				callbacks.onStateChange?.('error');
				callbacks.onError?.(
					'unknown',
					'Tidak dapat mengaktifkan mikrofon di browser ini. Ketik pertanyaan Anda pada kolom tersedia.'
				);
				return false;
			}

			recognition.lang = 'id-ID';
			recognition.interimResults = true;
			recognition.continuous = false;
			recognition.maxAlternatives = 1;
			activeRecognition = recognition;

			recognition.onstart = () => {
				if (currentSession !== sessionId) return;
				activeCallbacks.onStateChange?.('listening');
			};

			recognition.onresult = (event) => {
				if (currentSession !== sessionId || userAborted) return;

				const finalParts: string[] = [];
				const interimParts: string[] = [];

				for (let i = 0; i < event.results.length; i += 1) {
					const result = event.results[i];
					const alt = result?.[0];
					const text = typeof alt?.transcript === 'string' ? alt.transcript : '';
					if (!text) continue;
					if (result.isFinal) {
						finalParts.push(text);
					} else {
						interimParts.push(text);
					}
				}

				const finalText = finalParts.join(' ').trim();
				const combinedText = [...finalParts, ...interimParts].join(' ').trim();
				if (combinedText) {
					latestTranscript = combinedText;
				}

				if (finalText && !finalEmitted) {
					finalEmitted = true;
					activeCallbacks.onFinal?.(finalText);
					return;
				}

				if (combinedText && !finalEmitted) {
					activeCallbacks.onInterim?.(combinedText);
				}
			};

			recognition.onerror = (event) => {
				if (currentSession !== sessionId) return;
				const rawError = typeof event?.error === 'string' ? event.error : 'unknown';

				// Suppress error alerts when user intentionally stops or cancels capture.
				if (
					(userAborted && rawError === 'aborted') ||
					(userStopped && (rawError === 'aborted' || rawError === 'no-speech'))
				) {
					errored = false;
					if (activeRecognition === recognition) {
						detachRecognition(recognition);
						activeRecognition = null;
					}
					activeCallbacks.onStateChange?.('idle');
					return;
				}

				errored = true;
				if (activeRecognition === recognition) {
					detachRecognition(recognition);
					activeRecognition = null;
				}
				const mapped = mapRecognitionError(rawError);
				activeCallbacks.onStateChange?.('error');
				activeCallbacks.onError?.(mapped.code, mapped.message);
			};

			recognition.onend = () => {
				if (currentSession !== sessionId) return;
				if (activeRecognition === recognition) {
					detachRecognition(recognition);
					activeRecognition = null;
				}
				if (userStopped && !finalEmitted && !errored && latestTranscript) {
					finalEmitted = true;
					activeCallbacks.onFinal?.(latestTranscript);
				}
				if (!errored) {
					activeCallbacks.onStateChange?.('idle');
				}
			};

			try {
				callbacks.onStateChange?.('listening');
				recognition.start();
				return true;
			} catch {
				detachRecognition(recognition);
				activeRecognition = null;
				errored = true;
				callbacks.onStateChange?.('error');
				callbacks.onError?.(
					'unknown',
					'Gagal memulai perekaman suara. Pastikan izin mikrofon aktif atau coba lagi.'
				);
				return false;
			}
		},

		stop(): void {
			if (!activeRecognition) {
				activeCallbacks.onStateChange?.('idle');
				return;
			}
			teardownActive('stop');
		},

		abort(): void {
			if (!activeRecognition) {
				activeCallbacks.onStateChange?.('idle');
				return;
			}
			teardownActive('abort');
		}
	};
}
