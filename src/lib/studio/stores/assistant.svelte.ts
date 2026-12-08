/**
 * A10-BOT assistant finite state machine (singleton).
 *
 * One shared performer for the whole studio: the global dock, the Animation
 * Lab stage, and the sprite preview all read the same reactive state.
 *
 * Lifecycle:
 *   const detach = assistant.attach();   // subscribe to the shared rAF clock
 *   ...                                  // components read state directly
 *   detach();                            // ref-counted; last detach unsubscribes
 *
 * Every timer is dt-driven from the shared rAF clock (`rafLoop`), never
 * `setInterval`, so hiding the tab or calling `pause()` freezes progression.
 * `destroy()` is the hard teardown for a full studio unmount.
 */
import type { AssistantState } from '../types';
import { subscribeFrame } from '../engine/rafLoop';
import { playSfx } from '../engine/sfx';
import { STATE_CAPTIONS } from '../data/dialogue';
import { studio } from './studio.svelte.ts';

export type AssistantSpeaker = 'A10-BOT' | 'SYS' | 'DEV';

export interface AssistantClip {
	/** Number of sprite frames in the loop. */
	frames: number;
	/** Playback rate for the loop. */
	fps: number;
}

/** Frame count + fps per state: the single timing source for store and sprites. */
export const ASSISTANT_CLIPS: Record<AssistantState, AssistantClip> = {
	IDLE_BREATHE: { frames: 8, fps: 8 },
	IDLE_BLINK: { frames: 4, fps: 12 },
	REACT_EQUIP: { frames: 6, fps: 12 },
	THINK_ANALYZE: { frames: 8, fps: 6 },
	TALK_TYPEWRITER: { frames: 6, fps: 10 },
	WAVE_GREET: { frames: 8, fps: 8 },
	CELEBRATE_SUCCESS: { frames: 10, fps: 10 },
	WALK_PATROL: { frames: 8, fps: 8 }
};

export const ASSISTANT_STATES = Object.keys(ASSISTANT_CLIPS) as AssistantState[];

/** How many clip loops a timed one-shot plays before returning to idle. */
const ONE_SHOT_LOOPS: Partial<Record<AssistantState, number>> = {
	IDLE_BLINK: 1,
	REACT_EQUIP: 1,
	WAVE_GREET: 2,
	CELEBRATE_SUCCESS: 2
};

const TYPE_MS = 24; // base per-character delay
const TYPE_JITTER = 0.25; // ±25% → 18–30 ms/char
const TALK_HOLD_MS = 1000; // pause after the last character
const BLINK_MIN_MS = 3000;
const BLINK_RANGE_MS = 2000;
const BLINK_MS = 120;
const PATROL_RATE = 0.0045; // phase per ms
const MIN_SPEED = 0.5;
const MAX_SPEED = 2;

class AssistantStore {
	/** Current FSM state. */
	state = $state<AssistantState>('IDLE_BREATHE');
	/** Full current line (typed text is derived from it). */
	line = $state(studio.assistantLine);
	/** Who is speaking in the dialogue box. */
	speaker = $state<AssistantSpeaker>('A10-BOT');
	/** Text revealed so far while TALK_TYPEWRITER is active. */
	typed = $state('');
	/** Playback multiplier, clamped to 0.5–2. */
	speed = $state(1);
	/** Stepped (pixel) vs smooth interpolation for the avatar CSS. */
	stepped = $state(true);
	/** When true the clock stops advancing. */
	paused = $state(false);
	/** Current sprite frame index within the active clip. */
	frame = $state(0);
	/** Blink lid visibility (idle loop and IDLE_BLINK). */
	blinking = $state(false);
	/** Alternates per typed character for the mouth flap. */
	mouthOpen = $state(false);
	/** -1..1 ping-pong position while WALK_PATROL. */
	patrolX = $state(0);

	/** Sprite frames in the active clip. */
	frameCount = $derived(ASSISTANT_CLIPS[this.state].frames);
	/** Playback rate of the active clip. */
	fps = $derived(ASSISTANT_CLIPS[this.state].fps);
	/** What the dialogue box and dock should render right now. */
	displayLine = $derived(this.state === 'TALK_TYPEWRITER' ? this.typed : this.line);
	/** True once the typewriter has revealed the whole line. */
	typeDone = $derived(this.typed.length >= this.line.length);
	/** Thought bubble visibility. */
	thinking = $derived(this.state === 'THINK_ANALYZE');

	private frameElapsed = 0;
	private stateElapsed = 0;
	private holdElapsed = 0;
	private typeAcc = 0;
	private typeIndex = 0;
	private blinkCountdown = BLINK_MIN_MS;
	private blinkElapsed = 0;
	private patrolPhase = 0;
	private consumers = 0;
	private unsubscribe: (() => void) | null = null;
	private lastEquipTick = 0;

	/**
	 * Enter a state. `line` (optional) replaces the current line and resets the
	 * speaker to A10-BOT; without it the previous line is kept.
	 */
	play(state: AssistantState, line?: string): void {
		this.state = state;
		this.frame = 0;
		this.frameElapsed = 0;
		this.stateElapsed = 0;
		this.holdElapsed = 0;
		this.patrolPhase = 0;
		this.mouthOpen = false;
		this.blinking = state === 'IDLE_BLINK';
		if (state !== 'WALK_PATROL') this.patrolX = 0;
		if (line !== undefined) {
			this.line = line;
			this.speaker = 'A10-BOT';
		}
		if (state === 'TALK_TYPEWRITER') {
			this.typeIndex = 0;
			this.typeAcc = 0;
			this.typed = '';
		} else {
			this.typed = this.line;
		}
		if (state === 'IDLE_BREATHE') this.blinkCountdown = BLINK_MIN_MS / 2;
		if (!this.paused) {
			playSfx(
				state === 'CELEBRATE_SUCCESS'
					? 'success'
					: state === 'WAVE_GREET' || state === 'WALK_PATROL'
						? 'whoosh'
						: 'click'
			);
		}
		studio.setAssistantState(state, line ?? this.line);
	}

	/** Speak `text` with the typewriter; `speaker` tags the nameplate. */
	say(text: string, speaker: AssistantSpeaker = 'A10-BOT'): void {
		this.play('TALK_TYPEWRITER', text);
		this.speaker = speaker;
	}

	/** Clamp and apply the playback multiplier (0.5–2). */
	setSpeed(mult: number): void {
		this.speed = Math.min(MAX_SPEED, Math.max(MIN_SPEED, Math.round(mult * 10) / 10));
	}

	/** Stepped pixel timing (true) vs linear (false). */
	setStepped(on: boolean): void {
		this.stepped = on;
	}

	/** Freeze the clock (text and frames stop). */
	pause(): void {
		this.paused = true;
	}

	/** Resume after `pause()`. */
	resume(): void {
		this.paused = false;
	}

	/** Jump to a frame and hold it (implies pause). Clamped to the clip. */
	scrub(frame: number): void {
		this.paused = true;
		this.frame = Math.min(this.frameCount - 1, Math.max(0, Math.round(frame)));
	}

	/**
	 * Subscribe to the shared clock. Ref-counted: every component calls this on
	 * mount and invokes the returned cleanup on destroy.
	 */
	attach(): () => void {
		this.consumers += 1;
		if (this.consumers === 1) {
			this.lastEquipTick = studio.equipTick;
			this.unsubscribe = subscribeFrame((dt) => this.tick(dt));
		}
		let active = true;
		return () => {
			if (!active) return;
			active = false;
			this.consumers = Math.max(0, this.consumers - 1);
			if (this.consumers === 0) {
				this.unsubscribe?.();
				this.unsubscribe = null;
			}
		};
	}

	/** Hard teardown: detaches the clock and resets the performer. */
	destroy(): void {
		this.unsubscribe?.();
		this.unsubscribe = null;
		this.consumers = 0;
		this.paused = false;
		this.blinking = false;
		this.mouthOpen = false;
		this.patrolX = 0;
		this.frame = 0;
		this.typed = this.line;
		this.state = 'IDLE_BREATHE';
		studio.setAssistantState('IDLE_BREATHE');
	}

	private tick(dtMs: number): void {
		if (this.consumers === 0) return;

		// Equip feedback is owned by the studio store: react to every tick change.
		if (studio.equipTick !== this.lastEquipTick) {
			this.lastEquipTick = studio.equipTick;
			if (!this.paused && this.state !== 'TALK_TYPEWRITER') {
				this.play('REACT_EQUIP', STATE_CAPTIONS.REACT_EQUIP);
			}
		}

		if (this.paused) return;
		const dt = dtMs * this.speed;
		if (dt <= 0) return;

		this.advanceClip(dt);
		switch (this.state) {
			case 'IDLE_BREATHE':
			case 'WALK_PATROL':
				this.advanceBlink(dt);
				if (this.state === 'WALK_PATROL' && !studio.reducedMotion) {
					this.patrolPhase += dt * PATROL_RATE;
					this.patrolX = Math.sin(this.patrolPhase);
				}
				break;
			case 'TALK_TYPEWRITER':
				this.advanceTyping(dt);
				break;
			case 'THINK_ANALYZE':
				break;
			default:
				this.advanceOneShot(dt);
		}
	}

	private advanceClip(dt: number): void {
		const frameMs = 1000 / this.fps;
		this.frameElapsed += dt;
		while (this.frameElapsed >= frameMs) {
			this.frameElapsed -= frameMs;
			this.frame = (this.frame + 1) % this.frameCount;
		}
	}

	private advanceBlink(dt: number): void {
		if (studio.reducedMotion) {
			this.blinking = false;
			return;
		}
		if (this.blinking) {
			this.blinkElapsed += dt;
			if (this.blinkElapsed >= BLINK_MS) {
				this.blinking = false;
				this.blinkElapsed = 0;
				this.blinkCountdown = BLINK_MIN_MS + Math.random() * BLINK_RANGE_MS;
			}
			return;
		}
		this.blinkCountdown -= dt;
		if (this.blinkCountdown <= 0) {
			this.blinking = true;
			this.blinkElapsed = 0;
		}
	}

	private advanceTyping(dt: number): void {
		if (this.typeIndex < this.line.length) {
			this.typeAcc += dt;
			let delay = TYPE_MS * (1 - TYPE_JITTER + Math.random() * TYPE_JITTER * 2);
			while (this.typeIndex < this.line.length && this.typeAcc >= delay) {
				this.typeAcc -= delay;
				this.typeIndex += 1;
				this.typed = this.line.slice(0, this.typeIndex);
				this.mouthOpen = !this.mouthOpen;
				if (this.typeIndex % 2 === 0 && this.line[this.typeIndex - 1]?.trim()) playSfx('type');
				delay = TYPE_MS * (1 - TYPE_JITTER + Math.random() * TYPE_JITTER * 2);
			}
			return;
		}
		this.mouthOpen = false;
		this.holdElapsed += dt;
		if (this.holdElapsed >= TALK_HOLD_MS) this.returnToIdle();
	}

	private advanceOneShot(dt: number): void {
		const loops = ONE_SHOT_LOOPS[this.state] ?? 1;
		const duration = (this.frameCount / this.fps) * 1000 * loops;
		this.stateElapsed += dt;
		if (this.stateElapsed >= duration) this.returnToIdle();
	}

	/** Quiet return to the default loop (no sfx, line preserved). */
	private returnToIdle(): void {
		this.state = 'IDLE_BREATHE';
		this.frame = 0;
		this.frameElapsed = 0;
		this.stateElapsed = 0;
		this.holdElapsed = 0;
		this.typed = this.line;
		this.blinking = false;
		this.mouthOpen = false;
		this.patrolX = 0;
		studio.setAssistantState('IDLE_BREATHE');
	}
}

/** Shared A10-BOT performer. */
export const assistant = new AssistantStore();
