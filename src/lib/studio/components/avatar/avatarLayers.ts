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

const LAYER_CACHE_LIMIT = 256;
const resolvedLayersCache = new Map<string, ResolvedLayer[]>();

function configCacheKey(config: AvatarConfig): string {
	return `${config.gender}|${config.outfit}|${config.expression}|${config.hairStyle}|${config.hairColor}|${config.glasses}|${config.accessory}|${config.prop}|${config.viewAngle}`;
}

export function resolveLayers(config: AvatarConfig): ResolvedLayer[] {
	const cacheKey = configCacheKey(config);
	const cached = resolvedLayersCache.get(cacheKey);
	if (cached) return cached;

	const front = isFrontOverlayAngle(config.viewAngle);
	const baseSrc = baseSource(config.gender, config.viewAngle, config.outfit, config.hairStyle);
	const usesImageBase = baseSrc.kind === 'image';
	const layers: ResolvedLayer[] = [];

	const back = config.hairStyle !== 'natural' ? hairBackOverlay(config.hairStyle) : null;
	if (front && usesImageBase && back) {
		layers.push(
			toLayer('back_prop', { kind: 'overlay', overlayId: back, label: 'Hair back mass' }, config)
		);
	}

	layers.push(toLayer('base_body', baseSrc, config));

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
	if (front && usesImageBase && hairId) {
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

	const sorted = layers.sort((a, b) => a.z - b.z);
	if (resolvedLayersCache.size >= LAYER_CACHE_LIMIT) {
		const oldest = resolvedLayersCache.keys().next().value;
		if (oldest !== undefined) resolvedLayersCache.delete(oldest);
	}
	resolvedLayersCache.set(cacheKey, sorted);
	return sorted;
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
	[108, 256],
	[404, 256],
	[412, 300],
	[428, 336],
	[420, 384],
	[480, 412],
	[512, 460],
	[512, 768],
	[0, 768],
	[0, 460],
	[40, 412],
	[92, 384],
	[84, 336],
	[100, 300]
];

const CLIP_FEMALE_ALMAMATER_FRONT_HAIR: readonly StagePoint[] = [
	[112, 256],
	[400, 256],
	[416, 308],
	[414, 358],
	[386, 372],
	[384, 412],
	[402, 468],
	[436, 568],
	[436, 768],
	[76, 768],
	[76, 568],
	[110, 468],
	[128, 412],
	[126, 372],
	[98, 358],
	[96, 308]
];

const CLIP_FEMALE_FITTED_FRONT_HAIR: readonly StagePoint[] = [
	[112, 256],
	[400, 256],
	[416, 308],
	[414, 358],
	[384, 372],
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
	[120, 368],
	[98, 358],
	[96, 308]
];

const CLIP_FEMALE_3Q_HAIR: readonly StagePoint[] = [
	[84, 256],
	[372, 256],
	[388, 308],
	[386, 356],
	[368, 370],
	[366, 416],
	[384, 472],
	[416, 570],
	[416, 768],
	[80, 768],
	[80, 570],
	[118, 468],
	[134, 416],
	[132, 364],
	[82, 354],
	[74, 306]
];

function frontBaseHairClip(config: AvatarConfig): readonly StagePoint[] | undefined {
	if (config.hairStyle === 'natural') return undefined;
	if (config.viewAngle === 'three-quarter') {
		return config.gender === 'female' && config.outfit === 'almamater'
			? CLIP_FEMALE_3Q_HAIR
			: undefined;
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
		if (config.viewAngle === 'three-quarter') {
			return fromBox(
				config.outfit === 'almamater'
					? LAYER_BOXES.outfitThreeQuarterLong
					: LAYER_BOXES.outfitThreeQuarter,
				'auto'
			);
		}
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
