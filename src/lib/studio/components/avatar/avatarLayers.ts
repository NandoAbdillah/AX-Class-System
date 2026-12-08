/**
 * Avatar layer resolver: turns an `AvatarConfig` into an ordered list of
 * drawable layers. Visibility toggles (`studio.layers`) are applied by the
 * stage, not here.
 */
import type { AvatarConfig, AvatarLayerId } from '../../types';
import { overlayDataUrl, hairBackOverlay } from '../../data/overlays';
import {
	accessoryOverlayId,
	baseSource,
	expressionSource,
	glassesOverlayId,
	hairOverlayId,
	isFrontOverlayAngle,
	LAYER_BOXES,
	outfitSource,
	propOverlayId,
	STAGE_SIZE,
	type CatalogSource,
	type StageBox
} from '../../data/avatarCatalog';

export interface ResolvedLayer {
	id: AvatarLayerId;
	z: number;
	kind: 'image' | 'overlay';
	src: string;
	label: string;
}

/** Matches the shared Z map in assetManifest (kept in layer order). */
export const LAYER_Z: Record<AvatarLayerId, number> = {
	back_prop: 5,
	base_body: 10,
	outfit: 20,
	expression: 30,
	hair: 40,
	glasses: 50,
	accessory: 55,
	held_prop: 60,
	vfx_particles: 70
};

export const LAYER_ORDER: AvatarLayerId[] = [
	'back_prop',
	'base_body',
	'outfit',
	'expression',
	'hair',
	'glasses',
	'accessory',
	'held_prop',
	'vfx_particles'
];

function toLayer(id: AvatarLayerId, source: CatalogSource, config: AvatarConfig): ResolvedLayer {
	return {
		id,
		z: LAYER_Z[id],
		kind: source.kind,
		src: source.kind === 'image' ? source.src : overlayDataUrl(source.overlayId, config),
		label: source.label
	};
}

export function resolveLayers(config: AvatarConfig): ResolvedLayer[] {
	const front = isFrontOverlayAngle(config.viewAngle);
	const layers: ResolvedLayer[] = [];

	const back = config.hairStyle !== 'natural' ? hairBackOverlay(config.hairStyle) : null;
	if (front && back) {
		layers.push(
			toLayer('back_prop', { kind: 'overlay', overlayId: back, label: 'Hair back mass' }, config)
		);
	}

	layers.push(toLayer('base_body', baseSource(config.gender, config.viewAngle, config.outfit), config));

	const outfit = outfitSource(config.gender, config.outfit, config.viewAngle);
	if (outfit) layers.push(toLayer('outfit', outfit, config));

	const expression = expressionSource(config.gender, config.expression, config.viewAngle);
	if (expression) layers.push(toLayer('expression', expression, config));

	const hairId = hairOverlayId(config.hairStyle);
	if (front && hairId) {
		layers.push(
			toLayer('hair', { kind: 'overlay', overlayId: hairId, label: 'Hair style' }, config)
		);
	}

	if (front) {
		const glasses = glassesOverlayId(config.glasses);
		if (glasses) {
			layers.push(toLayer('glasses', { kind: 'overlay', overlayId: glasses, label: 'Glasses' }, config));
		}

		const accessory = accessoryOverlayId(config.accessory);
		if (accessory) {
			layers.push(
				toLayer('accessory', { kind: 'overlay', overlayId: accessory, label: 'Accessory' }, config)
			);
		}
	}

	const prop = propOverlayId(config.prop);
	if (front && prop) {
		layers.push(toLayer('held_prop', { kind: 'overlay', overlayId: prop, label: 'Held prop' }, config));
	}

	return layers.sort((a, b) => a.z - b.z);
}

export interface LayerPlacement {
	left: number;
	top: number;
	width: number;
	height: number;
	rendering: 'auto' | 'pixelated';
	/** Optional bottom crop (0..1) so bust face renders exclude baked collars. */
	cropBottomRatio?: number;
}

function fromBox(
	box: StageBox,
	rendering: LayerPlacement['rendering'],
	cropBottomRatio?: number
): LayerPlacement {
	return { left: box.x, top: box.y, width: box.w, height: box.h, rendering, cropBottomRatio };
}

/**
 * Where a layer sits on the 512×768 stage, in stage units.
 * Both PNG illustrations and vector SVG overlays use smooth `'auto'` rendering.
 */
export function placementFor(layer: ResolvedLayer, config: AvatarConfig): LayerPlacement {
	if (layer.kind === 'overlay') {
		return { left: 0, top: 0, width: STAGE_SIZE.width, height: STAGE_SIZE.height, rendering: 'auto' };
	}
	if (layer.id === 'expression') {
		return config.gender === 'female'
			? fromBox(LAYER_BOXES.faceFemale, 'auto', 0.22)
			: fromBox(LAYER_BOXES.faceMale, 'auto');
	}
	if (layer.id === 'outfit') {
		return fromBox(
			config.viewAngle === 'side' ? LAYER_BOXES.outfitSide : LAYER_BOXES.outfitBack,
			'auto'
		);
	}
	return fromBox(LAYER_BOXES.base, 'auto');
}
