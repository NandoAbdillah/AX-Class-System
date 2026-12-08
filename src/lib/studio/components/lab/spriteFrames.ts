/**
 * A10-BOT sprite frames: one clip per FSM state, plus CSS/JSON serializers and
 * a canvas renderer for the downloadable strip.
 *
 * Frame transforms use only a small, parseable subset so the same string drives
 * the DOM preview and the canvas exporter:
 *   translateX(<%>) translateY(<%>) scale(<x>[, <y>]) rotate(<deg>)
 * Percent translations are relative to the frame box, so a frame looks the same
 * at dock size and at export size.
 */
import type { AssistantState, AvatarConfig, ExpressionId } from '../../types';
import { ASSISTANT_CLIPS } from '../../stores/assistant.svelte.ts';
import { STAGE_SIZE } from '../../data/avatarCatalog';
import { preloadImage } from '../../engine/assetLoader';
import { placementFor, resolveLayers } from '../avatar/avatarLayers';

export interface SpriteFrame {
	index: number;
	transform: string;
	expression?: ExpressionId;
	opacity?: number;
}

type FrameSpec = Omit<SpriteFrame, 'index'>;

function clip(
	state: AssistantState,
	build: (progress: number, index: number) => FrameSpec
): SpriteFrame[] {
	const count = ASSISTANT_CLIPS[state].frames;
	return Array.from({ length: count }, (_, index) => ({
		index,
		...build(index / Math.max(1, count - 1), index)
	}));
}

function pct(value: number): string {
	return `${Math.round(value * 100) / 100}%`;
}

function breathe(): SpriteFrame[] {
	return clip('IDLE_BREATHE', (progress) => ({
		transform: `translateY(${pct(-1.4 * Math.sin(progress * Math.PI))})`
	}));
}

function blink(): SpriteFrame[] {
	return clip('IDLE_BLINK', (progress, index) => ({
		transform: `scale(1, ${(1 - 0.02 * Math.sin(progress * Math.PI)).toFixed(3)})`,
		expression: index === 1 || index === 2 ? 'winking' : undefined
	}));
}

const EQUIP_POSES = [
	'scale(1.08, 0.9)',
	'translateY(-3%) scale(0.94, 1.08)',
	'translateY(-4.5%) scale(1.04, 0.96)',
	'translateY(-1.5%) scale(0.98, 1.02)',
	'scale(1.02, 0.98)',
	'scale(1, 1)'
] as const;

function equip(): SpriteFrame[] {
	return clip('REACT_EQUIP', (_, index) => ({
		transform: EQUIP_POSES[index % EQUIP_POSES.length],
		expression: index === 1 || index === 2 ? 'surprised' : undefined
	}));
}

function think(): SpriteFrame[] {
	return clip('THINK_ANALYZE', (progress) => ({
		transform: `rotate(${(-2 - 2 * Math.sin(progress * Math.PI)).toFixed(2)}deg)`,
		expression: 'thinking'
	}));
}

function talk(): SpriteFrame[] {
	return clip('TALK_TYPEWRITER', (_, index) => ({
		transform: `translateY(${index % 2 === 0 ? '-0.5%' : '0.5%'})`,
		expression: index % 2 === 0 ? 'talking' : 'neutral'
	}));
}

function wave(): SpriteFrame[] {
	return clip('WAVE_GREET', (progress) => ({
		transform: `rotate(${(-4 + 8 * Math.sin(progress * Math.PI * 2)).toFixed(2)}deg) translateY(-1%)`,
		expression: 'happy'
	}));
}

function celebrate(): SpriteFrame[] {
	return clip('CELEBRATE_SUCCESS', (progress) => ({
		transform: `translateY(${pct(-5 * Math.abs(Math.sin(progress * Math.PI)))}) scale(${(
			1 + 0.03 * Math.sin(progress * Math.PI * 2)
		).toFixed(3)})`,
		expression: 'happy'
	}));
}

function patrol(): SpriteFrame[] {
	return clip('WALK_PATROL', (progress) => {
		// Triangle wave: 0 → 1 → 0 across the clip (ping-pong).
		const triangle = 1 - Math.abs(2 * progress - 1);
		return { transform: `translateX(${pct(-3 + 6 * triangle)})`, expression: 'focused' };
	});
}

/** Frame data for every FSM state, indexed by state. */
export const SPRITE_FRAMES: Record<AssistantState, SpriteFrame[]> = {
	IDLE_BREATHE: breathe(),
	IDLE_BLINK: blink(),
	REACT_EQUIP: equip(),
	THINK_ANALYZE: think(),
	TALK_TYPEWRITER: talk(),
	WAVE_GREET: wave(),
	CELEBRATE_SUCCESS: celebrate(),
	WALK_PATROL: patrol()
};

function clipName(state: AssistantState): string {
	return `a10-${state.toLowerCase().replace(/_/g, '-')}`;
}

/** Copy-paste CSS keyframes for the clip at `fps`. */
export function framesToCss(state: AssistantState, fps: number): string {
	const frames = SPRITE_FRAMES[state];
	const name = clipName(state);
	const safeFps = Math.max(1, fps);
	const duration = Math.round((frames.length / safeFps) * 1000);
	const steps = frames.map((frame) => {
		const offset = Math.round((frame.index / frames.length) * 100);
		const opacity = frame.opacity !== undefined ? ` opacity: ${frame.opacity};` : '';
		return `  ${offset}% { transform: ${frame.transform};${opacity} }`;
	});
	return [
		`/* A10-BOT • ${state} • ${frames.length} frames @ ${safeFps} fps */`,
		`/* Expression swaps live in the JSON frame data. */`,
		`@keyframes ${name} {`,
		steps.join('\n'),
		'}',
		'',
		`.${name} {`,
		'  width: 256px;',
		'  height: 384px;',
		'  image-rendering: pixelated;',
		`  animation: ${name} ${duration}ms steps(${frames.length}, end) infinite;`,
		'}'
	].join('\n');
}

/** Copy-paste JSON manifest for the clip at `fps`. */
export function framesToJson(state: AssistantState, fps: number): string {
	const frames = SPRITE_FRAMES[state];
	return JSON.stringify(
		{
			schema: 'a10-sprite-clip/v1',
			state,
			fps: Math.max(1, fps),
			frameCount: frames.length,
			frames: frames.map(({ index, transform, expression, opacity }) => ({
				index,
				transform,
				...(expression ? { expression } : {}),
				...(opacity !== undefined ? { opacity } : {})
			}))
		},
		null,
		2
	);
}

/* -------------------------------------------------------------------------- */
/* Canvas strip renderer                                                      */
/* -------------------------------------------------------------------------- */

const STRIP_FRAME = { width: 256, height: 384 } as const;
const MAX_DPR = 2;

interface TransformToken {
	name: 'translateX' | 'translateY' | 'scale' | 'rotate';
	values: number[];
}

const TRANSFORM_TOKEN = /(translateX|translateY|scale|rotate)\(([^)]+)\)/g;

/** Unit-aware value parsing: translations are %, rotation is deg, scale is bare. */
function parseTokenValues(
	name: TransformToken['name'],
	raw: string,
	transform: string
): number[] {
	return raw.split(',').map((part) => {
		const value = part.trim();
		if (name === 'translateX' || name === 'translateY') {
			if (!value.endsWith('%')) {
				throw new Error(`A10 Studio: translate must use % in "${transform}"`);
			}
			return Number(value.slice(0, -1));
		}
		if (name === 'rotate') {
			if (!value.endsWith('deg')) {
				throw new Error(`A10 Studio: rotate must use deg in "${transform}"`);
			}
			return Number(value.slice(0, -3));
		}
		return Number(value);
	});
}

/** Parse the documented transform subset; rejects anything else. */
function parseFrameTransform(transform: string): TransformToken[] {
	const tokens: TransformToken[] = [];
	let remainder = transform;
	for (const match of transform.matchAll(TRANSFORM_TOKEN)) {
		const name = match[1] as TransformToken['name'];
		const values = parseTokenValues(name, match[2], transform);
		if (values.some((value) => !Number.isFinite(value))) {
			throw new Error(`A10 Studio: invalid sprite transform "${transform}"`);
		}
		tokens.push({ name, values });
		remainder = remainder.replace(match[0], '');
	}
	if (tokens.length === 0 || remainder.trim() !== '') {
		throw new Error(`A10 Studio: unsupported sprite transform "${transform}"`);
	}
	return tokens;
}

function applyFrameTransform(
	ctx: CanvasRenderingContext2D,
	tokens: TransformToken[],
	frameWidth: number,
	frameHeight: number
): void {
	for (const { name, values } of tokens) {
		switch (name) {
			case 'translateX':
				ctx.translate((values[0] / 100) * frameWidth, 0);
				break;
			case 'translateY':
				ctx.translate(0, (values[0] / 100) * frameHeight);
				break;
			case 'scale':
				ctx.scale(values[0], values[1] ?? values[0]);
				break;
			case 'rotate':
				ctx.rotate((values[0] * Math.PI) / 180);
				break;
		}
	}
}

/**
 * Draw every frame of `state` side by side on a transparent, DPR-capped canvas
 * and resolve with a PNG Blob. Rejects outside the browser or when a layer
 * image fails to load; callers surface the error as a PixelToast.
 */
export async function renderSpriteStrip(
	state: AssistantState,
	config: AvatarConfig
): Promise<Blob> {
	if (typeof document === 'undefined') {
		throw new Error('A10 Studio: sprite strip rendering requires a browser');
	}
	const frames = SPRITE_FRAMES[state];
	if (!frames || frames.length === 0) {
		throw new Error(`A10 Studio: no sprite frames for "${state}"`);
	}

	const dpr = Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, MAX_DPR);
	const frameWidth = Math.round(STRIP_FRAME.width * dpr);
	const frameHeight = Math.round(STRIP_FRAME.height * dpr);
	const canvas = document.createElement('canvas');
	canvas.width = frameWidth * frames.length;
	canvas.height = frameHeight;
	const ctx = canvas.getContext('2d');
	if (!ctx) throw new Error('A10 Studio: Canvas 2D is not available');

	const scale = (STRIP_FRAME.width / STAGE_SIZE.width) * dpr;

	for (const frame of frames) {
		const frameConfig: AvatarConfig = frame.expression
			? { ...config, expression: frame.expression }
			: config;
		const tokens = parseFrameTransform(frame.transform);
		const layers = resolveLayers(frameConfig);
		const images = await Promise.all(
			layers.map(async (layer) => {
				try {
					return { layer, image: await preloadImage(layer.src) };
				} catch (error) {
					const detail = error instanceof Error ? error.message : String(error);
					throw new Error(
						`A10 Studio: frame ${frame.index} layer "${layer.id}" failed to load (${detail})`
					);
				}
			})
		);

		ctx.save();
		ctx.translate(frame.index * frameWidth + frameWidth / 2, frameHeight);
		applyFrameTransform(ctx, tokens, frameWidth, frameHeight);
		ctx.translate(-frameWidth / 2, -frameHeight);
		ctx.globalAlpha = frame.opacity ?? 1;
		for (const { layer, image } of images) {
			const place = placementFor(layer, frameConfig);
			ctx.imageSmoothingEnabled = true;
			const cropRatio = place.cropBottomRatio ?? 0;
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
		}
		ctx.restore();
	}

	return new Promise<Blob>((resolve, reject) => {
		canvas.toBlob((blob) => {
			if (blob) resolve(blob);
			else reject(new Error('A10 Studio: canvas produced no PNG data'));
		}, 'image/png');
	});
}
