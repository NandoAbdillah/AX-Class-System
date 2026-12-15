import type * as THREE from 'three';
import type { Vec2 } from './types';
import { CAMPUS_ZONES, COLLECTIBLE_TOKENS, MAP_SCALE, PLAYER_START, WORLD_HALF_EXTENT } from './worldData';

type ThreeModule = typeof import('three');

export interface CollisionGrid {
	resolution: number;
	minX: number;
	maxX: number;
	minZ: number;
	maxZ: number;
	cells: Uint8Array;
}

function clampIndex(value: number, max: number): number {
	return Math.max(0, Math.min(max - 1, value));
}

function clearSafetyDisk(grid: CollisionGrid, point: Vec2, clearRadius: number): void {
	const spanX = grid.maxX - grid.minX;
	const spanZ = grid.maxZ - grid.minZ;
	if (spanX <= 0 || spanZ <= 0) return;

	const minGx = clampIndex(Math.floor(((point.x - clearRadius - grid.minX) / spanX) * grid.resolution), grid.resolution);
	const maxGx = clampIndex(Math.floor(((point.x + clearRadius - grid.minX) / spanX) * grid.resolution), grid.resolution);
	const minGz = clampIndex(Math.floor(((point.z - clearRadius - grid.minZ) / spanZ) * grid.resolution), grid.resolution);
	const maxGz = clampIndex(Math.floor(((point.z + clearRadius - grid.minZ) / spanZ) * grid.resolution), grid.resolution);

	for (let gz = minGz; gz <= maxGz; gz += 1) {
		for (let gx = minGx; gx <= maxGx; gx += 1) {
			const cx = grid.minX + ((gx + 0.5) / grid.resolution) * spanX;
			const cz = grid.minZ + ((gz + 0.5) / grid.resolution) * spanZ;
			if (Math.hypot(cx - point.x, cz - point.z) <= clearRadius) {
				grid.cells[gz * grid.resolution + gx] = 0;
			}
		}
	}
}

function ensureKeypointsWalkable(grid: CollisionGrid): void {
	clearSafetyDisk(grid, PLAYER_START, 0.9);
	for (const zone of CAMPUS_ZONES) {
		clearSafetyDisk(grid, zone.position, 0.85);
	}
	for (const token of COLLECTIBLE_TOKENS) {
		clearSafetyDisk(grid, token.position, 0.75);
	}
}

export function createFallbackCollisionGrid(resolution = 64): CollisionGrid {
	const minX = -WORLD_HALF_EXTENT;
	const maxX = WORLD_HALF_EXTENT;
	const minZ = -WORLD_HALF_EXTENT;
	const maxZ = WORLD_HALF_EXTENT;
	const cells = new Uint8Array(resolution * resolution);
	const spanX = maxX - minX;
	const spanZ = maxZ - minZ;

	for (let gz = 0; gz < resolution; gz += 1) {
		for (let gx = 0; gx < resolution; gx += 1) {
			const x = minX + ((gx + 0.5) / resolution) * spanX;
			const z = minZ + ((gz + 0.5) / resolution) * spanZ;

			const inWestWing =
				x >= -9.8 * MAP_SCALE &&
				x <= -2.8 * MAP_SCALE &&
				z >= -10.0 * MAP_SCALE &&
				z <= 9.5 * MAP_SCALE;
			const inEastWing =
				x >= 2.8 * MAP_SCALE &&
				x <= 9.8 * MAP_SCALE &&
				z >= -10.0 * MAP_SCALE &&
				z <= 9.5 * MAP_SCALE;
			const inFrontBridge =
				x >= -9.8 * MAP_SCALE &&
				x <= 9.8 * MAP_SCALE &&
				z >= 5.5 * MAP_SCALE &&
				z <= 9.5 * MAP_SCALE;
			const inFrontCanopy =
				x >= -2.4 * MAP_SCALE &&
				x <= 2.8 * MAP_SCALE &&
				z >= 9.5 * MAP_SCALE &&
				z <= 10.2 * MAP_SCALE;

			if (inWestWing || inEastWing || inFrontBridge || inFrontCanopy) {
				cells[gz * resolution + gx] = 1;
			}
		}
	}

	const grid: CollisionGrid = { resolution, minX, maxX, minZ, maxZ, cells };
	ensureKeypointsWalkable(grid);
	return grid;
}

export function buildCollisionGridFromObject(
	three: ThreeModule,
	root: THREE.Object3D,
	resolution = 64
): CollisionGrid {
	root.updateMatrixWorld(true);
	const box = new three.Box3().setFromObject(root);
	const minX = Math.min(-WORLD_HALF_EXTENT, box.min.x - 0.5);
	const maxX = Math.max(WORLD_HALF_EXTENT, box.max.x + 0.5);
	const minZ = Math.min(-WORLD_HALF_EXTENT, box.min.z - 0.5);
	const maxZ = Math.max(WORLD_HALF_EXTENT, box.max.z + 0.5);
	const spanX = maxX - minX;
	const spanZ = maxZ - minZ;

	const maxY = new Float32Array(resolution * resolution);
	maxY.fill(-Infinity);

	const vertex = new three.Vector3();

	root.traverse((child) => {
		const mesh = child as THREE.Mesh;
		if (!mesh.isMesh || !mesh.geometry) return;
		const posAttr = mesh.geometry.getAttribute('position');
		if (!posAttr) return;

		const count = posAttr.count;
		const step = count > 200_000 ? 2 : 1;
		const matrix = mesh.matrixWorld;

		for (let i = 0; i < count; i += step) {
			vertex.fromBufferAttribute(posAttr, i).applyMatrix4(matrix);
			const gx = clampIndex(Math.floor(((vertex.x - minX) / spanX) * resolution), resolution);
			const gz = clampIndex(Math.floor(((vertex.z - minZ) / spanZ) * resolution), resolution);
			const idx = gz * resolution + gx;
			if (vertex.y > maxY[idx]) {
				maxY[idx] = vertex.y;
			}
		}
	});

	const cells = new Uint8Array(resolution * resolution);
	for (let i = 0; i < cells.length; i += 1) {
		if (maxY[i] > 1.8) {
			cells[i] = 1;
		}
	}

	const grid: CollisionGrid = { resolution, minX, maxX, minZ, maxZ, cells };
	ensureKeypointsWalkable(grid);
	return grid;
}

function isPointBlocked(grid: CollisionGrid, x: number, z: number): boolean {
	if (x < grid.minX || x > grid.maxX || z < grid.minZ || z > grid.maxZ) {
		return true;
	}
	const gx = clampIndex(
		Math.floor(((x - grid.minX) / (grid.maxX - grid.minX)) * grid.resolution),
		grid.resolution
	);
	const gz = clampIndex(
		Math.floor(((z - grid.minZ) / (grid.maxZ - grid.minZ)) * grid.resolution),
		grid.resolution
	);
	return grid.cells[gz * grid.resolution + gx] === 1;
}

export function isWalkable(
	grid: CollisionGrid,
	x: number,
	z: number,
	radius: number,
	worldHalfExtent = WORLD_HALF_EXTENT
): boolean {
	if (
		x - radius < -worldHalfExtent ||
		x + radius > worldHalfExtent ||
		z - radius < -worldHalfExtent ||
		z + radius > worldHalfExtent
	) {
		return false;
	}

	if (isPointBlocked(grid, x, z)) return false;

	const diag = radius * 0.7071;
	const offsets: readonly [number, number][] = [
		[radius, 0],
		[-radius, 0],
		[0, radius],
		[0, -radius],
		[diag, diag],
		[-diag, diag],
		[diag, -diag],
		[-diag, -diag]
	];

	for (const [ox, oz] of offsets) {
		if (isPointBlocked(grid, x + ox, z + oz)) {
			return false;
		}
	}

	return true;
}

export function resolveCircleMove(
	grid: CollisionGrid,
	curX: number,
	curZ: number,
	nextX: number,
	nextZ: number,
	radius: number,
	worldHalfExtent = WORLD_HALF_EXTENT
): Vec2 {
	if (isWalkable(grid, nextX, nextZ, radius, worldHalfExtent)) {
		return { x: nextX, z: nextZ };
	}
	if (isWalkable(grid, nextX, curZ, radius, worldHalfExtent)) {
		return { x: nextX, z: curZ };
	}
	if (isWalkable(grid, curX, nextZ, radius, worldHalfExtent)) {
		return { x: curX, z: nextZ };
	}
	return { x: curX, z: curZ };
}

export function findNearestWalkable(
	grid: CollisionGrid,
	targetX: number,
	targetZ: number,
	radius: number,
	worldHalfExtent = WORLD_HALF_EXTENT
): Vec2 {
	const clampedX = Math.max(-worldHalfExtent + radius, Math.min(worldHalfExtent - radius, targetX));
	const clampedZ = Math.max(-worldHalfExtent + radius, Math.min(worldHalfExtent - radius, targetZ));

	if (isWalkable(grid, clampedX, clampedZ, radius, worldHalfExtent)) {
		return { x: clampedX, z: clampedZ };
	}

	const maxDist = 5.0;
	const ringStep = 0.45;
	const angleSteps = 16;

	for (let r = ringStep; r <= maxDist; r += ringStep) {
		for (let i = 0; i < angleSteps; i += 1) {
			const theta = (i / angleSteps) * Math.PI * 2;
			const cx = clampedX + Math.cos(theta) * r;
			const cz = clampedZ + Math.sin(theta) * r;
			if (isWalkable(grid, cx, cz, radius, worldHalfExtent)) {
				return { x: cx, z: cz };
			}
		}
	}

	return { ...PLAYER_START };
}
