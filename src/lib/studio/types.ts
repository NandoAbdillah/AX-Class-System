export type Gender = 'male' | 'female';
export type StudioModule = 'campus' | 'avatar' | 'lab' | 'inspector';
export type ThemeMode = 'day' | 'sunset' | 'night';
export type OutfitId = 'almamater' | 'informatics-pdh' | 'casual';
export type ExpressionId =
	| 'neutral'
	| 'happy'
	| 'thinking'
	| 'surprised'
	| 'talking'
	| 'winking'
	| 'focused'
	| 'shy'
	| 'sad';
export type HairStyleId = 'natural' | 'spiky' | 'side-swept' | 'bob' | 'ponytail' | 'curly';
export type GlassesId = 'none' | 'slim-black' | 'retro' | 'gold';
export type AccessoryId = 'none' | 'lanyard' | 'headset' | 'earring';
export type PropId = 'none' | 'laptop' | 'gamepad' | 'coffee';
export type ViewAngle = 'front' | 'three-quarter' | 'side' | 'back';
export type AvatarLayerId =
	| 'back_prop'
	| 'base_body'
	| 'outfit'
	| 'expression'
	| 'hair'
	| 'glasses'
	| 'accessory'
	| 'held_prop'
	| 'vfx_particles';
export type AssistantState =
	| 'IDLE_BREATHE'
	| 'IDLE_BLINK'
	| 'REACT_EQUIP'
	| 'THINK_ANALYZE'
	| 'TALK_TYPEWRITER'
	| 'WAVE_GREET'
	| 'CELEBRATE_SUCCESS'
	| 'WALK_PATROL';
export type AssetTag = 'OFFICIAL' | 'PDH' | 'CASUAL' | 'MODULAR';
export type AssetGroup =
	| 'base'
	| 'outfit'
	| 'expression'
	| 'hair'
	| 'glasses'
	| 'accessory'
	| 'prop'
	| 'vfx'
	| 'building'
	| 'brand';

export interface AvatarConfig {
	gender: Gender;
	outfit: OutfitId;
	expression: ExpressionId;
	hairStyle: HairStyleId;
	hairColor: string;
	glasses: GlassesId;
	accessory: AccessoryId;
	prop: PropId;
	viewAngle: ViewAngle;
	zoom: number;
	rimLight: boolean;
}

export interface AssetEntry {
	id: string;
	group: AssetGroup;
	label: string;
	kind: 'image' | 'modular-overlay';
	src: string; // real '/studio/...' path, or 'overlay:<overlayId>' for procedural
	gender: Gender | 'all';
	z: number;
	tags: AssetTag[];
	width?: number;
	height?: number;
}

export interface AvatarPreset {
	id: string;
	name: string;
	config: AvatarConfig;
	createdAt: number;
}

export interface BuildingHotspot {
	id: string;
	label: string;
	title: string;
	description: string;
	anchor: { x: number; y: number; z: number };
	assistantLine: string;
}

export interface LayerMeta {
	id: AvatarLayerId;
	label: string;
	z: number;
	visible: boolean;
}

export interface DialogueMessage {
	id: number;
	speaker: 'A10-BOT' | 'SYS' | 'DEV';
	text: string;
	state: AssistantState;
}
