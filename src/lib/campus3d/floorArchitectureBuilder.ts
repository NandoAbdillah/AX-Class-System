import type * as THREE from 'three';
import { BUILDING_FOOTPRINT, type FloorKey } from '#lib/studio/data/a10FloorPlans.ts';
import type { DioramaTextureSet } from './proceduralTextures.ts';

type ThreeModule = typeof import('three');

export interface ShellPalette {
	slab: number;
	slabEdge: number;
	corridor: number;
	courtyard: number;
	courtyardGrass: number;
	wallOuter: number;
	wallCut: number;
	wallTrim: number;
	wood: number;
	a11yGlow: number;
	stair: number;
}

function addBox(
	three: ThreeModule,
	parent: THREE.Object3D,
	w: number,
	h: number,
	d: number,
	x: number,
	y: number,
	z: number,
	mat: THREE.Material,
	castShadow = false,
	receiveShadow = true
): THREE.Mesh {
	const m = new three.Mesh(new three.BoxGeometry(w, h, d), mat);
	m.position.set(x, y, z);
	m.castShadow = castShadow;
	m.receiveShadow = receiveShadow;
	parent.add(m);
	return m;
}

function buildStylizedTree(
	three: ThreeModule,
	parent: THREE.Object3D,
	x: number,
	groundY: number,
	z: number,
	scale: number,
	trunkMat: THREE.Material,
	leafMats: THREE.Material[]
): void {
	const tree = new three.Group();
	tree.position.set(x, groundY, z);
	tree.scale.setScalar(scale);

	const trunk = new three.Mesh(new three.CylinderGeometry(0.11, 0.2, 1.35, 8), trunkMat);
	trunk.position.y = 0.67;
	trunk.castShadow = true;
	tree.add(trunk);

	const clusters: Array<[number, number, number, number, number]> = [
		[0, 1.55, 0, 0.66, 0],
		[-0.42, 1.38, 0.24, 0.48, 1],
		[0.44, 1.34, -0.2, 0.5, 2],
		[0.12, 1.88, 0.14, 0.44, 1],
		[-0.18, 1.44, -0.38, 0.42, 0]
	];
	for (const [cx, cy, cz, r, matIdx] of clusters) {
		const crown = new three.Mesh(
			new three.DodecahedronGeometry(r, 1),
			leafMats[matIdx % leafMats.length]
		);
		crown.position.set(cx, cy, cz);
		crown.castShadow = true;
		crown.receiveShadow = true;
		tree.add(crown);
	}
	parent.add(tree);
}

function buildCourtyardBench(
	three: ThreeModule,
	parent: THREE.Object3D,
	x: number,
	groundY: number,
	z: number,
	rotY: number,
	woodMat: THREE.Material,
	metalMat: THREE.Material
): void {
	const g = new three.Group();
	g.position.set(x, groundY, z);
	g.rotation.y = rotY;
	addBox(three, g, 1.5, 0.08, 0.5, 0, 0.34, 0, woodMat, true);
	addBox(three, g, 1.5, 0.28, 0.07, 0, 0.54, -0.22, woodMat, true);
	addBox(three, g, 0.08, 0.34, 0.46, -0.62, 0.17, 0, metalMat, true);
	addBox(three, g, 0.08, 0.34, 0.46, 0.62, 0.17, 0, metalMat, true);
	parent.add(g);
}

function buildGardenBollard(
	three: ThreeModule,
	parent: THREE.Object3D,
	x: number,
	groundY: number,
	z: number,
	metalMat: THREE.Material,
	glowMat: THREE.Material
): void {
	addBox(three, parent, 0.12, 0.44, 0.12, x, groundY + 0.22, z, metalMat, true);
	addBox(three, parent, 0.14, 0.1, 0.14, x, groundY + 0.46, z, glowMat, false, false);
}

function buildStairwell(
	three: ThreeModule,
	parent: THREE.Group,
	cx: number,
	cz: number,
	pal: ShellPalette,
	stairId: 'north' | 'south',
	stairMeshes: THREE.Mesh[],
	isDark: boolean
): void {
	const padMat = new three.MeshStandardMaterial({
		color: isDark ? 0xd97706 : 0xb54010,
		roughness: 0.68,
		transparent: true,
		opacity: 0.3
	});
	const pad = new three.Mesh(new three.BoxGeometry(2.9, 0.05, 3.0), padMat);
	pad.position.set(cx, 0.225, cz);
	pad.userData = { stairId };
	parent.add(pad);
	stairMeshes.push(pad);

	const treadMat = new three.MeshStandardMaterial({ color: pal.stair, roughness: 0.68 });
	const riserMat = new three.MeshStandardMaterial({
		color: isDark ? 0x334155 : 0x94a3b8,
		roughness: 0.8
	});
	const railMat = new three.MeshStandardMaterial({
		color: isDark ? 0xe2e8f0 : 0x334155,
		roughness: 0.35,
		metalness: 0.65
	});

	for (let i = 0; i < 8; i++) {
		const stepY = 0.25 + i * 0.11;
		const stepZ = cz - 1.05 + i * 0.3;
		const step = new three.Mesh(new three.BoxGeometry(2.35, 0.1, 0.28), i % 2 === 0 ? treadMat : riserMat);
		step.position.set(cx, stepY, stepZ);
		step.receiveShadow = true;
		step.castShadow = true;
		step.userData = { stairId };
		parent.add(step);
		stairMeshes.push(step);
	}

	// Metallic handrails on both sides of the stair flight
	for (const sideX of [-1.22, 1.22]) {
		const rail = new three.Mesh(new three.BoxGeometry(0.06, 0.06, 2.55), railMat);
		rail.position.set(cx + sideX, 0.96, cz + 0.05);
		rail.rotation.x = -0.35;
		rail.castShadow = true;
		rail.userData = { stairId };
		parent.add(rail);
		stairMeshes.push(rail);

		for (const postZ of [-1.0, 1.05]) {
			const postY = postZ < 0 ? 0.56 : 1.15;
			const postH = postZ < 0 ? 0.58 : 0.42;
			const post = new three.Mesh(new three.BoxGeometry(0.06, postH, 0.06), railMat);
			post.position.set(cx + sideX, postY, cz + postZ);
			post.userData = { stairId };
			parent.add(post);
		}
	}
}

function buildCutawayWall(
	three: ThreeModule,
	parent: THREE.Group,
	x: number,
	z: number,
	w: number,
	d: number,
	h: number,
	wallMat: THREE.Material,
	capMat: THREE.Material
): void {
	addBox(three, parent, w, h, d, x, 0.2 + h / 2, z, wallMat, true, true);
	addBox(three, parent, w + 0.04, 0.06, d + 0.04, x, 0.2 + h + 0.03, z, capMat, true, true);
}

/**
 * Build the complete C-shaped Gedung A10 architectural floor shell:
 * multi-story masonry plinth, mullioned windows, tiled corridors, colonnade pillars,
 * glass courtyard balustrade, landscaped garden plaza, QR kiosk, stairwells, and cutaway walls.
 */
export function buildFloorShell(
	three: ThreeModule,
	floorGroup: THREE.Group,
	floor: FloorKey,
	theme: 'light' | 'dark',
	pal: ShellPalette,
	texSet: DioramaTextureSet,
	stairMeshes: THREE.Mesh[],
	roomWarmLights: THREE.PointLight[]
): void {
	const isDark = theme === 'dark';
	const floorNum = floor === 'auditorium' ? 4 : Math.min(4, Math.max(1, Number(floor) || 1));

	const plinthMat = new three.MeshStandardMaterial({
		map: texSet.brickMap,
		bumpMap: texSet.brickBump,
		bumpScale: 0.035,
		roughness: 0.78,
		metalness: 0.04
	});
	const plinthCapMat = new three.MeshStandardMaterial({ color: pal.slabEdge, roughness: 0.82 });
	const corniceMat = new three.MeshStandardMaterial({
		color: isDark ? 0xc2b5a3 : 0xebe3d5,
		roughness: 0.6
	});
	const bronzeMat = new three.MeshStandardMaterial({
		color: isDark ? 0x1e293b : 0x475569,
		roughness: 0.42,
		metalness: 0.55
	});
	const windowGlassMat = new three.MeshStandardMaterial({
		color: isDark ? 0xffd28d : 0xbae6fd,
		emissive: isDark ? 0xf59e0b : 0x38bdf8,
		emissiveIntensity: isDark ? 0.92 : 0.24,
		roughness: 0.18,
		metalness: 0.15
	});

	// Architectural plinth depth increases slightly on upper floors so elevation feels tangible
	const plinthHeight = 1.55 + (floorNum - 1) * 0.28;
	const plinthCenterY = -0.24 - plinthHeight / 2;

	const footprintParts: Array<[number, number, number, number]> = [
		[0, -9.5, 24.4, 9.2],
		[7.0, 0.5, 10.4, 11.2],
		[0, 10.0, 24.4, 8.2]
	];
	for (const [cx, cz, w, d] of footprintParts) {
		const plinth = new three.Mesh(new three.BoxGeometry(w, plinthHeight, d), [
			plinthMat,
			plinthMat,
			plinthCapMat,
			plinthCapMat,
			plinthMat,
			plinthMat
		]);
		plinth.position.set(cx, plinthCenterY, cz);
		plinth.receiveShadow = true;
		plinth.castShadow = true;
		floorGroup.add(plinth);
	}

	// Lower story horizontal cornice belt for floors 2..4
	if (floorNum >= 2) {
		const beltY = plinthCenterY + 0.18;
		addBox(three, floorGroup, 24.6, 0.12, 9.4, 0, beltY, -9.5, corniceMat, true);
		addBox(three, floorGroup, 10.6, 0.12, 11.4, 7.0, beltY, 0.5, corniceMat, true);
		addBox(three, floorGroup, 24.6, 0.12, 8.4, 0, beltY, 10.0, corniceMat, true);
	}

	// Base C-shaped slab
	const slabMat = new three.MeshStandardMaterial({ color: pal.slab, roughness: 0.84 });
	const edgeMat = new three.MeshStandardMaterial({ color: pal.slabEdge, roughness: 0.88 });
	for (const [cx, cz, w, d] of footprintParts) {
		const base = new three.Mesh(new three.BoxGeometry(w, 0.44, d), [
			edgeMat,
			edgeMat,
			slabMat,
			edgeMat,
			edgeMat,
			edgeMat
		]);
		base.position.set(cx, -0.02, cz);
		base.receiveShadow = true;
		floorGroup.add(base);
	}

	// Corridor polished tile floor strips
	const corrMat = new three.MeshStandardMaterial({
		map: texSet.corridorTileMap,
		color: isDark ? 0xdbe6f6 : 0xffffff,
		roughness: 0.62,
		metalness: 0.05
	});
	const corrParts: Array<[number, number, number, number]> = [
		[0, -6.9, 23.6, 3.6],
		[4.0, 0.5, 3.8, 11.4],
		[0, 7.4, 23.6, 2.6]
	];
	for (const [cx, cz, w, d] of corrParts) {
		addBox(three, floorGroup, w, 0.04, d, cx, 0.21, cz, corrMat, false, true);
	}

	// Warm wing lighting (plus dedicated Auditorium stage fill on Floor 4 & Auditorium view)
	const warmIntensity = isDark ? 3.5 : 1.35;
	const lightCoords: Array<[number, number, number]> = [
		[-6.0, -10.5, warmIntensity],
		[5.5, -10.2, warmIntensity],
		[8.0, 0.5, warmIntensity],
		[-4.5, 10.2, warmIntensity],
		[6.5, 10.2, warmIntensity]
	];
	if (floor === 'auditorium' || floorNum === 4) {
		lightCoords.push([9.2, -11.2, isDark ? 4.2 : 1.7]);
	}
	for (const [lx, lz, inten] of lightCoords) {
		const pl = new three.PointLight(0xffcb7d, inten, 22, 1.5);
		pl.position.set(lx, 2.65, lz);
		floorGroup.add(pl);
		roomWarmLights.push(pl);
	}

	// Inner courtyard plaza depth reacts cleanly to floor level
	const yardDrop = (floorNum - 1) * 0.24;
	const yardTopY = -0.15 - yardDrop;
	const yardMat = new three.MeshStandardMaterial({
		map: texSet.flagstoneMap,
		color: isDark ? 0x9fb0c8 : 0xffffff,
		roughness: 0.88
	});
	const yard = new three.Mesh(new three.BoxGeometry(13.6, 1.72, 10.6), yardMat);
	yard.position.set(-5.0, yardTopY - 0.86, 0.5);
	yard.receiveShadow = true;
	floorGroup.add(yard);

	const lawnMat = new three.MeshStandardMaterial({
		map: texSet.grassMap,
		roughness: 0.86
	});
	addBox(three, floorGroup, 9.8, 0.06, 6.8, -5.2, yardTopY + 0.03, 0.5, lawnMat, false, true);

	// Crossing stone walkways + central circular stone planter ring
	const pathMat = new three.MeshStandardMaterial({
		map: texSet.flagstoneMap,
		color: isDark ? 0xb4c2d6 : 0xf4eee2,
		roughness: 0.78
	});
	addBox(three, floorGroup, 10.8, 0.08, 1.35, -4.8, yardTopY + 0.05, 0.5, pathMat, false, true);
	addBox(three, floorGroup, 1.45, 0.08, 7.6, -5.2, yardTopY + 0.05, 0.5, pathMat, false, true);

	const planterRing = new three.Mesh(new three.CylinderGeometry(1.18, 1.25, 0.22, 20), corniceMat);
	planterRing.position.set(-5.2, yardTopY + 0.11, 0.5);
	planterRing.receiveShadow = true;
	planterRing.castShadow = true;
	const planterSoil = new three.Mesh(
		new three.CylinderGeometry(0.98, 0.98, 0.24, 16),
		new three.MeshStandardMaterial({ color: 0x4d3423, roughness: 0.95 })
	);
	planterSoil.position.set(-5.2, yardTopY + 0.12, 0.5);
	floorGroup.add(planterRing, planterSoil);

	// Campus courtyard benches & warm bollard lights
	const woodMat = new three.MeshStandardMaterial({ color: pal.wood, roughness: 0.68 });
	const bollardGlow = new three.MeshStandardMaterial({
		color: 0xfde68a,
		emissive: 0xf59e0b,
		emissiveIntensity: isDark ? 1.4 : 0.45,
		roughness: 0.25
	});
	buildCourtyardBench(three, floorGroup, -7.4, yardTopY + 0.08, 2.2, 0.12, woodMat, bronzeMat);
	buildCourtyardBench(three, floorGroup, -2.8, yardTopY + 0.08, -1.3, Math.PI - 0.1, woodMat, bronzeMat);
	buildGardenBollard(three, floorGroup, -6.6, yardTopY + 0.08, 1.25, bronzeMat, bollardGlow);
	buildGardenBollard(three, floorGroup, -3.7, yardTopY + 0.08, -0.3, bronzeMat, bollardGlow);
	buildGardenBollard(three, floorGroup, -8.8, yardTopY + 0.08, 5.2, bronzeMat, bollardGlow);

	// Multi-cluster stylized courtyard trees
	const trunkMat = new three.MeshStandardMaterial({ color: 0x6b4730, roughness: 0.9 });
	const leafMats = [
		new three.MeshStandardMaterial({ color: isDark ? 0x1e6b48 : 0x2f855a, roughness: 0.82 }),
		new three.MeshStandardMaterial({ color: isDark ? 0x2b8459 : 0x3fa36d, roughness: 0.8 }),
		new three.MeshStandardMaterial({ color: isDark ? 0x17563a : 0x246b47, roughness: 0.85 })
	];
	buildStylizedTree(three, floorGroup, -7.7, yardTopY + 0.06, -1.4, 1.05, trunkMat, leafMats);
	buildStylizedTree(three, floorGroup, -3.1, yardTopY + 0.06, 2.3, 0.94, trunkMat, leafMats);
	buildStylizedTree(three, floorGroup, -8.3, yardTopY + 0.06, 3.1, 0.88, trunkMat, leafMats);
	buildStylizedTree(three, floorGroup, -5.2, yardTopY + 0.22, 0.5, 1.12, trunkMat, leafMats);

	// QR Check-in Kiosk beside South courtyard entry
	addBox(three, floorGroup, 0.86, 0.1, 0.54, -9.4, 0.24, 6.2, corniceMat, true);
	addBox(three, floorGroup, 0.62, 1.48, 0.26, -9.4, 0.98, 6.2, bronzeMat, true);
	addBox(three, floorGroup, 0.76, 0.08, 0.44, -9.4, 1.75, 6.24, corniceMat, true);
	const qrScreenMat = new three.MeshStandardMaterial({
		color: 0xfbbf24,
		emissive: 0xf06e2d,
		emissiveIntensity: 0.9,
		roughness: 0.22
	});
	addBox(three, floorGroup, 0.48, 0.64, 0.04, -9.4, 1.2, 6.34, qrScreenMat, false, false);

	// Structural colonnade columns + glass balustrade facing inner courtyard
	for (const pz of [-5.1, -2.5, 0.5, 3.5, 6.1]) {
		addBox(three, floorGroup, 0.3, 0.14, 0.3, 2.05, 0.27, pz, corniceMat, true);
		addBox(three, floorGroup, 0.22, 1.24, 0.22, 2.05, 0.88, pz, corniceMat, true);
	}
	for (const px of [-10.8, -6.5, -2.0]) {
		addBox(three, floorGroup, 0.22, 1.15, 0.22, px, 0.82, -5.1, corniceMat, true);
		addBox(three, floorGroup, 0.22, 1.0, 0.22, px, 0.72, 6.1, corniceMat, true);
	}

	const railGlassMat = new three.MeshStandardMaterial({
		color: isDark ? 0x7dd3fc : 0xdbeafe,
		transparent: true,
		opacity: 0.36,
		roughness: 0.12,
		metalness: 0.1
	});
	// East courtyard glass balustrade
	addBox(three, floorGroup, 0.08, 0.56, 11.1, 2.05, 0.5, 0.5, railGlassMat, false, false);
	addBox(three, floorGroup, 0.12, 0.06, 11.2, 2.05, 0.8, 0.5, bronzeMat, true);
	// North courtyard low edge balustrade
	addBox(three, floorGroup, 8.2, 0.52, 0.08, -2.2, 0.48, -5.1, railGlassMat, false, false);
	addBox(three, floorGroup, 8.3, 0.06, 0.12, -2.2, 0.76, -5.1, bronzeMat, true);

	// North & South architectural stairwells
	buildStairwell(
		three,
		floorGroup,
		BUILDING_FOOTPRINT.northStair.x,
		BUILDING_FOOTPRINT.northStair.z,
		pal,
		'north',
		stairMeshes,
		isDark
	);
	buildStairwell(
		three,
		floorGroup,
		BUILDING_FOOTPRINT.southStair.x,
		BUILDING_FOOTPRINT.southStair.z,
		pal,
		'south',
		stairMeshes,
		isDark
	);

	// Exterior masonry cutaway walls + dark architectural top-cap trim
	const outerWallMat = new three.MeshStandardMaterial({
		map: texSet.brickMap,
		bumpMap: texSet.brickBump,
		bumpScale: 0.03,
		roughness: 0.74
	});
	const lowFrontMat = new three.MeshStandardMaterial({ color: pal.wallCut, roughness: 0.76 });
	const cutCapMat = new three.MeshStandardMaterial({
		color: isDark ? 0x1e293b : 0x475569,
		roughness: 0.48,
		metalness: 0.25
	});

	buildCutawayWall(three, floorGroup, 0, -14.0, 24.0, 0.26, 1.72, outerWallMat, cutCapMat);
	buildCutawayWall(three, floorGroup, 12.0, 0, 0.26, 28.0, 1.72, outerWallMat, cutCapMat);
	buildCutawayWall(three, floorGroup, -12.0, -9.5, 0.26, 9.0, 1.54, outerWallMat, cutCapMat);
	buildCutawayWall(three, floorGroup, -12.0, 10.0, 0.22, 8.0, 1.05, lowFrontMat, cutCapMat);
	buildCutawayWall(three, floorGroup, 0, 14.0, 24.0, 0.22, 0.88, lowFrontMat, cutCapMat);

	// Architectural exterior cornice ledge along North & East elevations
	addBox(three, floorGroup, 24.4, 0.12, 0.38, 0, 1.98, -14.0, corniceMat, true);
	addBox(three, floorGroup, 0.38, 0.12, 28.4, 12.0, 1.98, 0, corniceMat, true);

	// Recessed mullioned window bays on lower masonry facades
	const winY = plinthCenterY + 0.18;
	for (let wx = -9.5; wx <= 9.5; wx += 3.8) {
		for (const sideZ of [-14.12, 14.12]) {
			addBox(three, floorGroup, 2.04, 0.76, 0.08, wx, winY, sideZ, bronzeMat, false);
			addBox(
				three,
				floorGroup,
				1.86,
				0.6,
				0.04,
				wx,
				winY,
				sideZ + (sideZ < 0 ? -0.04 : 0.04),
				windowGlassMat,
				false,
				false
			);
			addBox(
				three,
				floorGroup,
				0.06,
				0.62,
				0.06,
				wx,
				winY,
				sideZ + (sideZ < 0 ? -0.05 : 0.05),
				bronzeMat,
				false
			);
		}
	}
	for (let wz = -11.0; wz <= 11.0; wz += 4.4) {
		addBox(three, floorGroup, 0.08, 0.76, 2.24, 12.12, winY, wz, bronzeMat, false);
		addBox(three, floorGroup, 0.04, 0.6, 2.04, 12.16, winY, wz, windowGlassMat, false, false);
		addBox(three, floorGroup, 0.06, 0.62, 0.06, 12.17, winY, wz, bronzeMat, false);
	}
}
