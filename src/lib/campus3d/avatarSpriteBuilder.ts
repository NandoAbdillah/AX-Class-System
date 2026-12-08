import type * as THREE from 'three';
import { placementFor, resolveLayers } from '#lib/studio/components/avatar/avatarLayers.ts';
import { STAGE_SIZE } from '#lib/studio/data/avatarCatalog.ts';
import { preloadImage } from '#lib/studio/engine/assetLoader.ts';
import { DEFAULT_AVATAR } from '#lib/studio/stores/studio.svelte.ts';
import type { AvatarConfig, ViewAngle } from '#lib/studio/types.ts';

type ThreeModule = typeof import('three');

export type AvatarTextureSet = Record<ViewAngle, THREE.CanvasTexture>;

const SPRITE_SCALE = 0.5;
const CANVAS_W = STAGE_SIZE.width * SPRITE_SCALE;
const CANVAS_H = STAGE_SIZE.height * SPRITE_SCALE;
const ANGLES: readonly ViewAngle[] = ['front', 'three-quarter', 'side', 'back'];

function normalizeSignedAngle(angle: number): number {
	const tau = Math.PI * 2;
	return (((angle + Math.PI) % tau) + tau) % tau - Math.PI;
}

async function renderAngleTexture(
	three: ThreeModule,
	config: AvatarConfig
): Promise<THREE.CanvasTexture> {
	const canvas = document.createElement('canvas');
	canvas.width = CANVAS_W;
	canvas.height = CANVAS_H;
	const ctx = canvas.getContext('2d');

	if (ctx) {
		ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
		ctx.imageSmoothingEnabled = true;

		for (const layer of resolveLayers(config)) {
			let image: HTMLImageElement;
			try {
				image = await preloadImage(layer.src);
			} catch {
				continue;
			}
			const place = placementFor(layer, config);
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
					place.left * SPRITE_SCALE,
					place.top * SPRITE_SCALE,
					place.width * SPRITE_SCALE,
					dh * SPRITE_SCALE
				);
			} else {
				ctx.drawImage(
					image,
					place.left * SPRITE_SCALE,
					place.top * SPRITE_SCALE,
					place.width * SPRITE_SCALE,
					place.height * SPRITE_SCALE
				);
			}
		}
	}

	const texture = new three.CanvasTexture(canvas);
	texture.colorSpace = three.SRGBColorSpace;
	texture.generateMipmaps = true;
	texture.minFilter = three.LinearMipmapLinearFilter;
	texture.magFilter = three.LinearFilter;
	texture.needsUpdate = true;
	return texture;
}

export async function buildAvatarTextureSet(
	three: ThreeModule,
	partialConfig?: Partial<AvatarConfig> | Record<string, unknown> | null
): Promise<AvatarTextureSet> {
	const baseConfig: AvatarConfig = {
		...DEFAULT_AVATAR,
		...(partialConfig && typeof partialConfig === 'object'
			? (partialConfig as Partial<AvatarConfig>)
			: {})
	};

	const entries = await Promise.all(
		ANGLES.map(async (angle) => {
			const tex = await renderAngleTexture(three, { ...baseConfig, viewAngle: angle });
			return [angle, tex] as const;
		})
	);

	return Object.fromEntries(entries) as AvatarTextureSet;
}

export function disposeAvatarTextureSet(set: AvatarTextureSet | null | undefined): void {
	if (!set) return;
	for (const angle of ANGLES) {
		set[angle]?.dispose();
	}
}

export function pickDirectionalView(
	avatarYaw: number,
	cameraAzimuth: number
): { angle: ViewAngle; flipX: boolean } {
	const rel = normalizeSignedAngle(avatarYaw - cameraAzimuth);
	const absRel = Math.abs(rel);

	if (absRel < 0.52) {
		return { angle: 'front', flipX: false };
	}
	if (absRel < 1.32) {
		return { angle: 'three-quarter', flipX: rel < 0 };
	}
	if (absRel < 2.22) {
		return { angle: 'side', flipX: rel < 0 };
	}
	return { angle: 'back', flipX: false };
}
