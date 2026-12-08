/**
 * Tiny Web Audio 8-bit synth. Muted by default; the AudioContext is created
 * lazily on the first user gesture (enabling SFX or playing a sound).
 */
export type SfxName = 'click' | 'equip' | 'success' | 'error' | 'type' | 'whoosh';

interface ToneOptions {
	freq: number;
	endFreq?: number;
	duration: number;
	type: OscillatorType;
	volume: number;
	delay?: number;
}

let enabled = false;
let audioContext: AudioContext | null = null;

function ensureContext(): AudioContext | null {
	if (typeof window === 'undefined') return null;
	if (!audioContext) {
		const AudioCtor =
			window.AudioContext ??
			(window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
		if (!AudioCtor) return null;
		audioContext = new AudioCtor();
	}
	if (audioContext.state === 'suspended') {
		audioContext.resume().catch((error) => console.warn('A10 Studio: audio resume failed', error));
	}
	return audioContext;
}

function tone(context: AudioContext, options: ToneOptions): void {
	const start = context.currentTime + (options.delay ?? 0);
	const end = start + options.duration;
	const oscillator = context.createOscillator();
	const gain = context.createGain();

	oscillator.type = options.type;
	oscillator.frequency.setValueAtTime(options.freq, start);
	if (options.endFreq !== undefined) {
		oscillator.frequency.exponentialRampToValueAtTime(Math.max(options.endFreq, 1), end);
	}

	// Short ramps avoid clicks at note boundaries.
	gain.gain.setValueAtTime(0.0001, start);
	gain.gain.exponentialRampToValueAtTime(options.volume, start + 0.01);
	gain.gain.exponentialRampToValueAtTime(0.0001, end);

	oscillator.connect(gain).connect(context.destination);
	oscillator.start(start);
	oscillator.stop(end + 0.02);
	oscillator.onended = () => {
		oscillator.disconnect();
		gain.disconnect();
	};
}

const SFX: Record<SfxName, (context: AudioContext) => void> = {
	click: (context) => tone(context, { freq: 880, duration: 0.05, type: 'square', volume: 0.04 }),
	equip: (context) => {
		tone(context, { freq: 440, endFreq: 660, duration: 0.08, type: 'square', volume: 0.05 });
		tone(context, {
			freq: 660,
			endFreq: 990,
			duration: 0.1,
			type: 'triangle',
			volume: 0.04,
			delay: 0.06
		});
	},
	success: (context) => {
		[523, 659, 784, 1047].forEach((freq, index) =>
			tone(context, { freq, duration: 0.09, type: 'square', volume: 0.045, delay: index * 0.07 })
		);
	},
	error: (context) => tone(context, { freq: 220, endFreq: 110, duration: 0.18, type: 'square', volume: 0.05 }),
	type: (context) => tone(context, { freq: 1200, duration: 0.015, type: 'square', volume: 0.02 }),
	whoosh: (context) => tone(context, { freq: 200, endFreq: 900, duration: 0.14, type: 'triangle', volume: 0.035 })
};

export function setSfxEnabled(on: boolean): void {
	enabled = on;
	if (on) ensureContext();
}

export function playSfx(name: SfxName): void {
	if (!enabled) return;
	const context = ensureContext();
	if (!context) return;
	try {
		SFX[name](context);
	} catch (error) {
		console.warn('A10 Studio: SFX synthesis failed', error);
	}
}
