import type { AvatarConfig } from '#lib/studio/types.ts';

export interface Vec2 {
	x: number;
	z: number;
}

export type CameraMode = 'follow' | 'orbit';

export interface CampusZone {
	id: string;
	code: string;
	label: string;
	title: string;
	subtitle: string;
	description: string;
	position: Vec2;
	radius: number;
	floorParam: '1' | '2' | '3' | '4' | 'auditorium';
	color: string;
	xp: number;
}

export interface CollectibleToken {
	id: string;
	label: string;
	position: Vec2;
	xp: number;
}

export interface CampusNpc {
	id: string;
	name: string;
	role: string;
	position: Vec2;
	yaw: number;
	radius: number;
	avatar: Partial<AvatarConfig>;
	lines: string[];
}

export type ActiveInteraction =
	| { kind: 'zone'; zone: CampusZone }
	| { kind: 'npc'; npc: CampusNpc; lineIndex: number };

export interface MinimapPoint {
	x: number;
	z: number;
}
