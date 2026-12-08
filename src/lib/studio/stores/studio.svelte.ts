import type { AssistantState, AvatarConfig, AvatarLayerId, StudioModule, ThemeMode } from '../types';
import { playSfx, setSfxEnabled } from '../engine/sfx';

export const DEFAULT_AVATAR: AvatarConfig = {
	gender: 'male',
	outfit: 'almamater',
	expression: 'neutral',
	hairStyle: 'natural',
	hairColor: '#4E3D36',
	glasses: 'none',
	accessory: 'none',
	prop: 'none',
	viewAngle: 'front',
	zoom: 1,
	rimLight: false
};

export const DEFAULT_LAYERS: Record<AvatarLayerId, boolean> = {
	back_prop: true,
	base_body: true,
	outfit: true,
	expression: true,
	hair: true,
	glasses: true,
	accessory: true,
	held_prop: true,
	vfx_particles: true
};

const STORAGE_KEY = 'a10-studio-prefs';

interface PersistedPrefs {
	theme: ThemeMode;
	sfxEnabled: boolean;
	reducedMotion: boolean;
}

const THEMES: readonly ThemeMode[] = ['day', 'sunset', 'night'];

function isBrowser(): boolean {
	return typeof window !== 'undefined' && typeof localStorage !== 'undefined';
}

class StudioStore {
	module = $state<StudioModule>('campus');
	theme = $state<ThemeMode>('day');
	sfxEnabled = $state(false);
	reducedMotion = $state(false);
	avatar = $state<AvatarConfig>({ ...DEFAULT_AVATAR });
	layers = $state<Record<AvatarLayerId, boolean>>({ ...DEFAULT_LAYERS });
	assistantState = $state<AssistantState>('IDLE_BREATHE');
	assistantLine = $state<string>('A10-BOT online. Selamat datang di Gedung A10!');
	equipTick = $state(0);
	fps = $state(0);
	frameMs = $state(0);

	setModule(module: StudioModule): void {
		if (this.module === module) return;
		this.module = module;
		playSfx('click');
	}

	setTheme(theme: ThemeMode): void {
		if (this.theme === theme) return;
		this.theme = theme;
		this.persist();
		playSfx('click');
	}

	setSfx(on: boolean): void {
		this.sfxEnabled = on;
		setSfxEnabled(on);
		this.persist();
		if (on) playSfx('success');
	}

	setReducedMotion(on: boolean): void {
		this.reducedMotion = on;
		this.persist();
	}

	equip(patch: Partial<AvatarConfig>): void {
		this.avatar = { ...this.avatar, ...patch };
		this.equipTick += 1;
		playSfx('equip');
	}

	setAssistantState(state: AssistantState, line?: string): void {
		this.assistantState = state;
		if (line !== undefined) this.assistantLine = line;
	}

	toggleLayer(id: AvatarLayerId): void {
		this.layers = { ...this.layers, [id]: !this.layers[id] };
		playSfx('click');
	}

	setPerf(fps: number, frameMs: number): void {
		this.fps = Math.round(fps);
		this.frameMs = Math.round(frameMs * 10) / 10;
	}

	/** Reads localStorage once after mount (never during SSR/hydration). */
	restorePrefs(): void {
		if (!isBrowser()) return;
		try {
			const raw = localStorage.getItem(STORAGE_KEY);
			if (raw) {
				const parsed = JSON.parse(raw) as Partial<PersistedPrefs>;
				if (parsed.theme && THEMES.includes(parsed.theme)) this.theme = parsed.theme;
				if (typeof parsed.sfxEnabled === 'boolean') this.sfxEnabled = parsed.sfxEnabled;
				if (typeof parsed.reducedMotion === 'boolean') this.reducedMotion = parsed.reducedMotion;
			} else if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
				this.reducedMotion = true;
			}
		} catch (error) {
			console.warn('A10 Studio: could not restore preferences', error);
		}
		setSfxEnabled(this.sfxEnabled);
	}

	private persist(): void {
		if (!isBrowser()) return;
		try {
			const prefs: PersistedPrefs = {
				theme: this.theme,
				sfxEnabled: this.sfxEnabled,
				reducedMotion: this.reducedMotion
			};
			localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
		} catch (error) {
			console.warn('A10 Studio: could not persist preferences', error);
		}
	}
}

export const studio = new StudioStore();
