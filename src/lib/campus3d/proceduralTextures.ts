import type * as THREE from 'three';

type ThreeModule = typeof import('three');

export interface DioramaTextureSet {
	brickMap: THREE.CanvasTexture;
	brickBump: THREE.CanvasTexture;
	corridorTileMap: THREE.CanvasTexture;
	classroomFloorMap: THREE.CanvasTexture;
	labFloorMap: THREE.CanvasTexture;
	woodParquetMap: THREE.CanvasTexture;
	grassMap: THREE.CanvasTexture;
	flagstoneMap: THREE.CanvasTexture;
	screenMap: THREE.CanvasTexture;
	dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D | null] {
	const c = document.createElement('canvas');
	c.width = w;
	c.height = h;
	return [c, c.getContext('2d')];
}

function makeSharedTex(
	three: ThreeModule,
	canvas: HTMLCanvasElement,
	repeatX: number,
	repeatY: number,
	srgb = true
): THREE.CanvasTexture {
	const tex = new three.CanvasTexture(canvas);
	tex.wrapS = three.RepeatWrapping;
	tex.wrapT = three.RepeatWrapping;
	tex.repeat.set(repeatX, repeatY);
	if (srgb) {
		tex.colorSpace = three.SRGBColorSpace;
	}
	tex.anisotropy = 4;
	tex.userData = { shared: true };
	tex.needsUpdate = true;
	return tex;
}

function buildBrickPair(three: ThreeModule): {
	brickMap: THREE.CanvasTexture;
	brickBump: THREE.CanvasTexture;
} {
	const [colC, colCtx] = makeCanvas(256, 256);
	const [bumpC, bumpCtx] = makeCanvas(256, 256);
	const brickH = 22;
	const brickW = 58;
	const mortar = 4;

	if (colCtx && bumpCtx) {
		colCtx.fillStyle = '#48342c';
		colCtx.fillRect(0, 0, 256, 256);
		bumpCtx.fillStyle = '#303030';
		bumpCtx.fillRect(0, 0, 256, 256);

		const rows = Math.ceil(256 / (brickH + mortar)) + 1;
		const cols = Math.ceil(256 / (brickW + mortar)) + 2;
		for (let r = 0; r < rows; r++) {
			const offset = r % 2 === 0 ? 0 : -(brickW + mortar) / 2;
			for (let c = 0; c < cols; c++) {
				const hash = (r * 17 + c * 31) % 11;
				const dr = hash * 2 - 8;
				const dg = Math.floor(hash * 1.1) - 5;
				const db = Math.floor(hash * 0.7) - 3;
				const x = c * (brickW + mortar) + offset;
				const y = r * (brickH + mortar);

				colCtx.fillStyle = `rgb(${156 + dr}, ${74 + dg}, ${48 + db})`;
				colCtx.fillRect(x, y, brickW, brickH);
				colCtx.fillStyle = 'rgba(255, 224, 198, 0.08)';
				colCtx.fillRect(x + 2, y + 2, brickW - 4, 4);

				const bumpShade = 185 + ((r * 7 + c * 13) % 45);
				bumpCtx.fillStyle = `rgb(${bumpShade}, ${bumpShade}, ${bumpShade})`;
				bumpCtx.fillRect(x, y, brickW, brickH);
			}
		}
	}

	return {
		brickMap: makeSharedTex(three, colC, 6, 2, true),
		brickBump: makeSharedTex(three, bumpC, 6, 2, false)
	};
}

function buildGridTile(
	three: ThreeModule,
	baseHex: string,
	altHex: string,
	groutHex: string,
	cells: number,
	repeatX: number,
	repeatY: number,
	accentDot = false
): THREE.CanvasTexture {
	const size = 256;
	const [c, ctx] = makeCanvas(size, size);
	const step = size / cells;
	if (ctx) {
		ctx.fillStyle = baseHex;
		ctx.fillRect(0, 0, size, size);
		for (let r = 0; r < cells; r++) {
			for (let col = 0; col < cells; col++) {
				if ((r + col) % 2 === 1) {
					ctx.fillStyle = altHex;
					ctx.fillRect(col * step, r * step, step, step);
				}
				if (accentDot) {
					ctx.fillStyle = 'rgba(148, 163, 184, 0.16)';
					ctx.fillRect(col * step + step * 0.45, r * step + step * 0.45, 3, 3);
				}
			}
		}
		ctx.strokeStyle = groutHex;
		ctx.lineWidth = 2;
		for (let i = 0; i <= cells; i++) {
			const pos = Math.round(i * step);
			ctx.beginPath();
			ctx.moveTo(pos, 0);
			ctx.lineTo(pos, size);
			ctx.stroke();
			ctx.beginPath();
			ctx.moveTo(0, pos);
			ctx.lineTo(size, pos);
			ctx.stroke();
		}
	}
	return makeSharedTex(three, c, repeatX, repeatY, true);
}

function buildWoodParquet(three: ThreeModule, isDark: boolean): THREE.CanvasTexture {
	const [c, ctx] = makeCanvas(256, 256);
	if (ctx) {
		ctx.fillStyle = isDark ? '#5a3d29' : '#c69362';
		ctx.fillRect(0, 0, 256, 256);
		const plankH = 32;
		const plankW = 128;
		for (let r = 0; r < 8; r++) {
			const shift = (r % 2) * 64;
			for (let col = -1; col < 3; col++) {
				const shade = ((r * 11 + col * 19) % 7) - 3;
				ctx.fillStyle = isDark
					? `rgb(${92 + shade * 3}, ${62 + shade * 2}, ${42 + shade})`
					: `rgb(${198 + shade * 4}, ${148 + shade * 3}, ${98 + shade * 2})`;
				const px = col * plankW + shift;
				const py = r * plankH;
				ctx.fillRect(px + 1, py + 1, plankW - 2, plankH - 2);
				ctx.fillStyle = 'rgba(0,0,0,0.08)';
				ctx.fillRect(px + 1, py + plankH * 0.45, plankW - 2, 1.5);
			}
		}
	}
	return makeSharedTex(three, c, 4, 2, true);
}

function buildGrassTexture(three: ThreeModule, isDark: boolean): THREE.CanvasTexture {
	const [c, ctx] = makeCanvas(256, 256);
	if (ctx) {
		ctx.fillStyle = isDark ? '#235038' : '#78b074';
		ctx.fillRect(0, 0, 256, 256);
		for (let i = 0; i < 420; i++) {
			const x = (i * 73) % 256;
			const y = (i * 139) % 256;
			const tone = i % 3;
			ctx.fillStyle = isDark
				? tone === 0
					? 'rgba(74, 222, 128, 0.14)'
					: tone === 1
						? 'rgba(20, 83, 45, 0.32)'
						: 'rgba(52, 211, 153, 0.10)'
				: tone === 0
					? 'rgba(187, 247, 208, 0.25)'
					: tone === 1
						? 'rgba(34, 197, 94, 0.20)'
						: 'rgba(22, 101, 52, 0.16)';
			ctx.fillRect(x, y, 4 + (i % 5), 2 + (i % 4));
		}
	}
	return makeSharedTex(three, c, 3, 2, true);
}

function buildFlagstoneTexture(three: ThreeModule, isDark: boolean): THREE.CanvasTexture {
	const [c, ctx] = makeCanvas(256, 256);
	if (ctx) {
		ctx.fillStyle = isDark ? '#253145' : '#cfc5b4';
		ctx.fillRect(0, 0, 256, 256);
		const step = 42;
		for (let r = 0; r < 6; r++) {
			const off = (r % 2) * 20;
			for (let col = -1; col < 7; col++) {
				const delta = ((r * 7 + col * 11) % 5) * 4;
				ctx.fillStyle = isDark
					? `rgb(${52 + delta}, ${66 + delta}, ${88 + delta})`
					: `rgb(${212 + delta}, ${203 + delta}, ${188 + delta})`;
				ctx.fillRect(col * step + off + 2, r * step + 2, step - 4, step - 4);
			}
		}
	}
	return makeSharedTex(three, c, 4, 2, true);
}

function buildScreenTexture(three: ThreeModule): THREE.CanvasTexture {
	const [c, ctx] = makeCanvas(256, 160);
	if (ctx) {
		const grad = ctx.createLinearGradient(0, 0, 256, 160);
		grad.addColorStop(0, '#091529');
		grad.addColorStop(1, '#102a52');
		ctx.fillStyle = grad;
		ctx.fillRect(0, 0, 256, 160);

		// Header bar & sidebar panel mimicking IDE / Campus Twin chart
		ctx.fillStyle = '#1e3a6d';
		ctx.fillRect(8, 8, 240, 18);
		ctx.fillStyle = '#f59e0b';
		ctx.fillRect(14, 13, 28, 7);
		ctx.fillStyle = '#38bdf8';
		ctx.fillRect(48, 13, 44, 7);

		ctx.fillStyle = 'rgba(56, 189, 248, 0.22)';
		ctx.fillRect(10, 34, 74, 114);
		ctx.fillStyle = 'rgba(245, 158, 11, 0.26)';
		ctx.fillRect(92, 34, 154, 52);
		ctx.fillStyle = 'rgba(52, 211, 153, 0.22)';
		ctx.fillRect(92, 94, 154, 54);

		// Code / chart bars
		for (let i = 0; i < 5; i++) {
			ctx.fillStyle = i % 2 === 0 ? '#7dd3fc' : '#fbbf24';
			ctx.fillRect(16, 44 + i * 18, 40 + ((i * 19) % 24), 6);
			ctx.fillStyle = '#60a5fa';
			ctx.fillRect(104 + i * 26, 136 - ((i * 17 + 16) % 34), 16, 8 + ((i * 17 + 16) % 34));
		}
	}
	return makeSharedTex(three, c, 1, 1, true);
}

/**
 * Create a floor-reusable set of procedural textures matching the active theme.
 * Call `dispose()` only on theme switch or component unmount.
 */
export function createDioramaTextureSet(
	three: ThreeModule,
	theme: 'light' | 'dark'
): DioramaTextureSet {
	const isDark = theme === 'dark';
	const { brickMap, brickBump } = buildBrickPair(three);
	const corridorTileMap = buildGridTile(
		three,
		isDark ? '#324156' : '#f5f0e7',
		isDark ? '#37475e' : '#eee7dc',
		isDark ? 'rgba(15, 23, 42, 0.45)' : 'rgba(180, 170, 156, 0.5)',
		4,
		10,
		2,
		false
	);
	const classroomFloorMap = buildGridTile(
		three,
		isDark ? '#dce3ee' : '#ffffff',
		isDark ? '#d2dbe8' : '#f7f8fa',
		isDark ? 'rgba(71, 85, 105, 0.28)' : 'rgba(148, 163, 184, 0.25)',
		4,
		3,
		3,
		true
	);
	const labFloorMap = buildGridTile(
		three,
		isDark ? '#cad6e8' : '#f1f5f9',
		isDark ? '#beccdf' : '#e6eef7',
		isDark ? 'rgba(51, 65, 85, 0.38)' : 'rgba(100, 116, 139, 0.34)',
		6,
		4,
		3,
		true
	);
	const woodParquetMap = buildWoodParquet(three, isDark);
	const grassMap = buildGrassTexture(three, isDark);
	const flagstoneMap = buildFlagstoneTexture(three, isDark);
	const screenMap = buildScreenTexture(three);

	const all = [
		brickMap,
		brickBump,
		corridorTileMap,
		classroomFloorMap,
		labFloorMap,
		woodParquetMap,
		grassMap,
		flagstoneMap,
		screenMap
	];

	return {
		brickMap,
		brickBump,
		corridorTileMap,
		classroomFloorMap,
		labFloorMap,
		woodParquetMap,
		grassMap,
		flagstoneMap,
		screenMap,
		dispose() {
			for (const t of all) t.dispose();
		}
	};
}

/**
 * Create a crisp wall-mounted room code plaque (per-room instance, disposed with floorGroup).
 */
export function createDoorPlaqueTexture(
	three: ThreeModule,
	roomCode: string,
	accentHex: string
): THREE.CanvasTexture {
	const [c, ctx] = makeCanvas(160, 56);
	if (ctx) {
		ctx.fillStyle = '#0f172a';
		ctx.fillRect(0, 0, 160, 56);
		ctx.fillStyle = accentHex;
		ctx.fillRect(0, 0, 10, 56);
		ctx.strokeStyle = 'rgba(255,255,255,0.22)';
		ctx.lineWidth = 2;
		ctx.strokeRect(1, 1, 158, 54);
		ctx.fillStyle = '#f8fafc';
		ctx.font = '700 20px ui-monospace, SFMono-Regular, Menlo, monospace';
		ctx.textAlign = 'center';
		ctx.textBaseline = 'middle';
		ctx.fillText(roomCode, 84, 29);
	}
	const tex = new three.CanvasTexture(c);
	tex.colorSpace = three.SRGBColorSpace;
	tex.needsUpdate = true;
	return tex;
}
