import { DEFAULT_AVATAR } from '#lib/studio/stores/studio.svelte.ts';
import type { FloorKey } from '#lib/studio/data/a10FloorPlans.ts';
import type { AvatarConfig, Gender } from '#lib/studio/types.ts';

export interface AvatarPreset {
	id: string;
	label: string;
	role: string;
	config: AvatarConfig;
}

export type CampusAiAction =
	| { type: 'focus_floor'; floor: FloorKey | '3d' }
	| { type: 'focus_room'; kode_ruang: string; lantai?: number; tipe_ruang?: string }
	| { type: 'toggle_a11y'; enabled?: boolean }
	| { type: 'open_a11y_panel' }
	| { type: 'open_avatar_customizer' };

export const AVATAR_PRESETS: readonly AvatarPreset[] = [
	{
		id: 'explorer',
		label: 'Explorer',
		role: 'Jelajah Kampus',
		config: {
			...DEFAULT_AVATAR,
			gender: 'female',
			outfit: 'casual',
			expression: 'happy',
			hairStyle: 'side-swept',
			hairColor: '#7A4A21',
			glasses: 'retro',
			accessory: 'lanyard',
			prop: 'coffee',
			viewAngle: 'front'
		}
	},
	{
		id: 'scholar',
		label: 'Scholar',
		role: 'Akademik UNESA',
		config: {
			...DEFAULT_AVATAR,
			gender: 'female',
			outfit: 'almamater',
			expression: 'focused',
			hairStyle: 'natural',
			hairColor: '#4E3D36',
			glasses: 'gold',
			accessory: 'lanyard',
			prop: 'laptop',
			viewAngle: 'front'
		}
	},
	{
		id: 'gamer',
		label: 'Gamer',
		role: 'Game & Esport TI',
		config: {
			...DEFAULT_AVATAR,
			gender: 'female',
			outfit: 'informatics-pdh',
			expression: 'winking',
			hairStyle: 'bob',
			hairColor: '#0B2D6B',
			glasses: 'none',
			accessory: 'headset',
			prop: 'gamepad',
			viewAngle: 'front'
		}
	},
	{
		id: 'techie',
		label: 'Techie',
		role: 'Developer Lab',
		config: {
			...DEFAULT_AVATAR,
			gender: 'male',
			outfit: 'informatics-pdh',
			expression: 'neutral',
			hairStyle: 'spiky',
			hairColor: '#1B1F2A',
			glasses: 'slim-black',
			accessory: 'lanyard',
			prop: 'laptop',
			viewAngle: 'front'
		}
	}
];

function createCampusUiStore() {
	let avatarConfig = $state<AvatarConfig>({ ...DEFAULT_AVATAR });
	let activePresetId = $state<string>('explorer');
	let a11yPanelOpen = $state(false);
	let a11yStopMotion = $state(false);
	let assistantOpen = $state(false);
	let walkthroughOpen = $state(false);
	let assistantVoiceGender = $state<Gender>('female');
	let voiceFollowsAvatar = $state(true);
	let actionSeq = 0;
	let pendingAction = $state<{ seq: number; action: CampusAiAction } | null>(null);

	function detectPresetId(cfg: Partial<AvatarConfig> | null | undefined): string {
		if (!cfg) return 'custom';
		const hit = AVATAR_PRESETS.find(
			(preset) =>
				preset.config.gender === cfg.gender &&
				preset.config.outfit === cfg.outfit &&
				preset.config.hairStyle === cfg.hairStyle &&
				preset.config.prop === cfg.prop
		);
		return hit ? hit.id : 'custom';
	}

	function setAvatar(next: Partial<AvatarConfig> | Record<string, unknown> | null | undefined, persist = true) {
		const merged: AvatarConfig = {
			...DEFAULT_AVATAR,
			...(next && typeof next === 'object' ? (next as Partial<AvatarConfig>) : {})
		};
		avatarConfig = merged;
		activePresetId = detectPresetId(merged);
		if (voiceFollowsAvatar) {
			assistantVoiceGender = merged.gender;
		}
		if (persist && typeof localStorage !== 'undefined') {
			try {
				localStorage.setItem('lyfeeax-avatar', JSON.stringify(merged));
			} catch {
				// Ignore storage errors in restricted browsing modes.
			}
		}
	}

	function hydrateFromLocal() {
		if (typeof localStorage === 'undefined') return;
		try {
			const raw = localStorage.getItem('lyfeeax-avatar');
			if (!raw) return;
			const parsed = JSON.parse(raw) as Partial<AvatarConfig>;
			setAvatar(parsed, false);
		} catch {
			// Keep default avatar if local storage holds invalid JSON.
		}
	}

	function selectPreset(presetId: string) {
		const found = AVATAR_PRESETS.find((item) => item.id === presetId);
		if (!found) return;
		activePresetId = found.id;
		setAvatar(found.config, true);
	}

	function dispatchAction(action: CampusAiAction) {
		if (action.type === 'open_a11y_panel') {
			a11yPanelOpen = true;
		}
		actionSeq += 1;
		pendingAction = { seq: actionSeq, action };
	}

	return {
		get avatarConfig() {
			return avatarConfig;
		},
		get activePresetId() {
			return activePresetId;
		},
		get a11yPanelOpen() {
			return a11yPanelOpen;
		},
		set a11yPanelOpen(value: boolean) {
			a11yPanelOpen = value;
		},
		get a11yStopMotion() {
			return a11yStopMotion;
		},
		set a11yStopMotion(value: boolean) {
			a11yStopMotion = value;
		},
		get assistantOpen() {
			return assistantOpen;
		},
		set assistantOpen(value: boolean) {
			assistantOpen = value;
		},
		get walkthroughOpen() {
			return walkthroughOpen;
		},
		set walkthroughOpen(value: boolean) {
			walkthroughOpen = value;
		},
		get assistantVoiceGender() {
			return assistantVoiceGender;
		},
		set assistantVoiceGender(value: Gender) {
			assistantVoiceGender = value;
		},
		get voiceFollowsAvatar() {
			return voiceFollowsAvatar;
		},
		set voiceFollowsAvatar(value: boolean) {
			voiceFollowsAvatar = value;
			if (value) {
				assistantVoiceGender = avatarConfig.gender;
			}
		},
		get pendingAction() {
			return pendingAction;
		},
		setAvatar,
		hydrateFromLocal,
		selectPreset,
		dispatchAction
	};
}

export const campusUi = createCampusUiStore();
