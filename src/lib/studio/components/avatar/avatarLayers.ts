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

	layers.push(
		toLayer(
			'base_body',
			baseSource(config.gender, config.viewAngle, config.outfit, config.hairStyle),
			config
		)
	);

	const outfit = outfitSource(
		config.gender,
		config.outfit,
		config.viewAngle,
		config.hairStyle
	);
	if (outfit) layers.push(toLayer('outfit', outfit, config));

	const expression = expressionSource(config.gender, config.expression, config.viewAngle);
	if (expression) layers.push(toLayer('expression', expression, config));

	const hairId = hairOverlayId(config.hairStyle);
	if (front && hairId) {
		layers.push(
			toLayer('hair', { kind: 'overlay', overlayId: hairId, label: 'Hair style' }, config)
		);
	}

	const glasses = glassesOverlayId(config.glasses);
	if (glasses && config.viewAngle !== 'back') {
		layers.push(toLayer('glasses', { kind: 'overlay', overlayId: glasses, label: 'Glasses' }, config));
	}

	const accessory = accessoryOverlayId(config.accessory);
	if (accessory) {
		layers.push(
			toLayer('accessory', { kind: 'overlay', overlayId: accessory, label: 'Accessory' }, config)
		);
	}

	const prop = propOverlayId(config.prop);
	if (prop && config.viewAngle !== 'back') {
		layers.push(toLayer('held_prop', { kind: 'overlay', overlayId: prop, label: 'Held prop' }, config));
	}

	return layers.sort((a, b) => a.z - b.z);
}

export type StagePoint = readonly [number, number];

export interface LayerPlacement {
	left: number;
	top: number;
	width: number;
	height: number;
	rendering: 'auto' | 'pixelated';
	/** Optional bottom crop (0..1) so bust face renders exclude baked collars. */
	cropBottomRatio?: number;
	/** Optional polygon clip in stage units (0..512 × 0..768) to mask baked hair/ahoge. */
	clipPolygon?: readonly StagePoint[];
}

const CLIP_MALE_FRONT_HAIR: readonly StagePoint[] = [
	[120, 96],
	[392, 96],
	[420, 175],
	[424, 282],
	[512, 288],
	[512, 768],
	[0, 768],
	[0, 288],
	[88, 282],
	[92, 175]
];

const CLIP_FEMALE_ALMAMATER_FRONT_HAIR: readonly StagePoint[] = [
	[122, 96],
	[390, 96],
	[422, 180],
	[426, 285],
	[426, 360],
	[386, 368],
	[384, 412],
	[402, 468],
	[436, 568],
	[436, 768],
	[76, 768],
	[76, 568],
	[110, 468],
	[128, 412],
	[126, 368],
	[86, 360],
	[86, 285],
	[90, 180]
];

const CLIP_FEMALE_FITTED_FRONT_HAIR: readonly StagePoint[] = [
	[122, 96],
	[390, 96],
	[422, 180],
	[426, 285],
	[426, 360],
	[384, 368],
	[384, 412],
	[394, 468],
	[440, 568],
	[440, 768],
	[76, 768],
	[76, 568],
	[94, 464],
	[66, 448],
	[54, 422],
	[66, 398],
	[114, 394],
	[120, 366],
	[86, 360],
	[86, 285],
	[90, 180]
];

const CLIP_FEMALE_3Q_HAIR: readonly StagePoint[] = [
	[106, 96],
	[374, 96],
	[404, 180],
	[406, 285],
	[396, 355],
	[372, 366],
	[366, 416],
	[384, 472],
	[416, 570],
	[416, 768],
	[80, 768],
	[80, 570],
	[118, 468],
	[134, 416],
	[132, 364],
	[74, 352],
	[68, 282],
	[76, 180]
];

function frontBaseHairClip(config: AvatarConfig): readonly StagePoint[] | undefined {
	if (config.hairStyle === 'natural') return undefined;
	if (config.viewAngle === 'three-quarter' && config.gender === 'female' && config.outfit === 'almamater') {
		return CLIP_FEMALE_3Q_HAIR;
	}
	if (!isFrontOverlayAngle(config.viewAngle)) return undefined;
	if (config.gender === 'male') return CLIP_MALE_FRONT_HAIR;
	return config.outfit === 'almamater'
		? CLIP_FEMALE_ALMAMATER_FRONT_HAIR
		: CLIP_FEMALE_FITTED_FRONT_HAIR;
}

function fromBox(
	box: StageBox,
	rendering: LayerPlacement['rendering'],
	cropBottomRatio?: number,
	clipPolygon?: readonly StagePoint[]
): LayerPlacement {
	return {
		left: box.x,
		top: box.y,
		width: box.w,
		height: box.h,
		rendering,
		cropBottomRatio,
		clipPolygon
	};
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
		if (config.viewAngle === 'side') {
			return fromBox(LAYER_BOXES.outfitSide, 'auto');
		}
		return fromBox(
			config.outfit === 'almamater' ? LAYER_BOXES.outfitBackLong : LAYER_BOXES.outfitBack,
			'auto'
		);
	}
	return fromBox(LAYER_BOXES.base, 'auto', undefined, frontBaseHairClip(config));
}

/** CSS `clip-path` string for an HTML `<img>` layer in `AvatarStage` / `ChibiMiniAvatar`. */
export function layerClipPath(place: LayerPlacement): string | undefined {
	if (place.clipPolygon && place.clipPolygon.length >= 3) {
		const pts = place.clipPolygon
			.map(([x, y]) => `${((x / STAGE_SIZE.width) * 100).toFixed(2)}% ${((y / STAGE_SIZE.height) * 100).toFixed(2)}%`)
			.join(', ');
		return `polygon(${pts})`;
	}
	if (place.cropBottomRatio) {
		return `inset(0 0 ${place.cropBottomRatio * 100}% 0)`;
	}
	return undefined;
}

/** Draw one resolved layer onto a 2D canvas scaled from 512×768 stage units. */
export function drawLayerToCanvas(
	ctx: CanvasRenderingContext2D,
	image: HTMLImageElement,
	place: LayerPlacement,
	scale: number
): void {
	const cropRatio = place.cropBottomRatio ?? 0;
	ctx.save();
	if (place.clipPolygon && place.clipPolygon.length >= 3) {
		ctx.beginPath();
		place.clipPolygon.forEach(([x, y], index) => {
			if (index === 0) ctx.moveTo(x * scale, y * scale);
			else ctx.lineTo(x * scale, y * scale);
		});
		ctx.closePath();
		ctx.clip();
	}

	if (cropRatio > 0 && image.naturalWidth > 0 && image.naturalHeight > 0) {
		const sh = image.naturalHeight * (1 - cropRatio);
		const dh = place.height * (1 - cropRatio);
		ctx.drawImage(
			image,
			0,
			0,
			image.naturalWidth,
			sh,
			place.left * scale,
			place.top * scale,
			place.width * scale,
			dh * scale
		);
	} else {
		ctx.drawImage(
			image,
			place.left * scale,
			place.top * scale,
			place.width * scale,
			place.height * scale
		);
	}
	ctx.restore();
}
