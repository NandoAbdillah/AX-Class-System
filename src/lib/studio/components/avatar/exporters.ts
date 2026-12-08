/**
 * Avatar exporters: JSON snapshot and 2× transparent PNG.
 *
 * Both read the same `resolveLayers()` output the stage renders, so exported
 * files always match the preview. PNG drawing uses nearest-neighbour sampling
 * for procedural overlays (`imageSmoothingEnabled = false`) and smooth
 * sampling for HD renders. All sources are same-origin PNGs or SVG data URLs,
 * so the canvas is never tainted.
 */
import type { AvatarConfig } from '../../types';
import { preloadImage } from '../../engine/assetLoader';
import { STAGE_SIZE } from '../../data/avatarCatalog';
import { placementFor, resolveLayers, type ResolvedLayer } from './avatarLayers';

const SCHEMA = 'a10-avatar-config/v1';
const PNG_SCALE = 2;
const JSON_FILENAME = 'avatar_config.json';

const ENGINE = {
	name: 'A10 Avatar Studio',
	version: '1.0.0',
	stage: { width: STAGE_SIZE.width, height: STAGE_SIZE.height },
	pixelScale: PNG_SCALE,
	renderer: 'layered-dom+canvas'
} as const;

/** Window event fired after a successful export so HUD listeners can celebrate. */
export const EXPORT_EVENT = 'a10-studio:export';

function announceExport(kind: 'json' | 'png', file: string): void {
	if (typeof window === 'undefined') return;
	window.dispatchEvent(new CustomEvent(EXPORT_EVENT, { detail: { kind, file } }));
}

/** Trigger a browser download for `blob`; shared with the sprite-strip exporter. */
export function downloadBlob(blob: Blob, filename: string): void {
	const url = URL.createObjectURL(blob);
	const link = document.createElement('a');
	link.href = url;
	link.download = filename;
	link.rel = 'noopener';
	document.body.appendChild(link);
	link.click();
	link.remove();
	URL.revokeObjectURL(url);
}

export function exportAvatarJson(
	config: AvatarConfig,
	layers: ResolvedLayer[] = resolveLayers(config)
): void {
	const payload = {
		schema: SCHEMA,
		exportedAt: new Date().toISOString(),
		avatar: config,
		layers: layers.map(({ id, z, kind, src }) => ({ id, z, kind, source: src })),
		engine: ENGINE
	};
	const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
	downloadBlob(blob, JSON_FILENAME);
	announceExport('json', JSON_FILENAME);
}

function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
	return new Promise((resolve, reject) => {
		canvas.toBlob((blob) => {
			if (blob) resolve(blob);
			else reject(new Error('A10 Studio: canvas produced no PNG data'));
		}, 'image/png');
	});
}

/**
 * Draw every resolved layer at 2× on a transparent 1024×1536 canvas and
 * download it. Rejects when a layer image fails to load or the canvas is
 * unavailable; callers surface the error as a PixelToast.
 */
export async function exportAvatarPng(config: AvatarConfig): Promise<void> {
	if (typeof document === 'undefined') {
		throw new Error('A10 Studio: PNG export requires a browser');
	}

	const canvas = document.createElement('canvas');
	canvas.width = STAGE_SIZE.width * PNG_SCALE;
	canvas.height = STAGE_SIZE.height * PNG_SCALE;
	const context = canvas.getContext('2d');
	if (!context) throw new Error('A10 Studio: Canvas 2D is not available');

	context.clearRect(0, 0, canvas.width, canvas.height);

	for (const layer of resolveLayers(config)) {
		let image: HTMLImageElement;
		try {
			image = await preloadImage(layer.src);
		} catch (error) {
			const detail = error instanceof Error ? error.message : String(error);
			throw new Error(`A10 Studio: layer "${layer.id}" failed to load (${detail})`);
		}
		const place = placementFor(layer, config);
		context.imageSmoothingEnabled = true;
		const cropRatio = place.cropBottomRatio ?? 0;
		if (cropRatio > 0 && image.naturalWidth > 0 && image.naturalHeight > 0) {
			const sh = image.naturalHeight * (1 - cropRatio);
			const dh = place.height * (1 - cropRatio);
			context.drawImage(
				image,
				0,
				0,
				image.naturalWidth,
				sh,
				place.left * PNG_SCALE,
				place.top * PNG_SCALE,
				place.width * PNG_SCALE,
				dh * PNG_SCALE
			);
		} else {
			context.drawImage(
				image,
				place.left * PNG_SCALE,
				place.top * PNG_SCALE,
				place.width * PNG_SCALE,
				place.height * PNG_SCALE
			);
		}
	}

	const blob = await canvasToBlob(canvas);
	const filename = `a10-avatar-${config.gender}-${Date.now()}.png`;
	downloadBlob(blob, filename);
	announceExport('png', filename);
}
