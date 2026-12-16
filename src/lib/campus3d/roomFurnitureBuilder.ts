import type * as THREE from 'three';
import type { A10RoomSpec } from '#lib/studio/data/a10FloorPlans.ts';
import type { DioramaTextureSet } from './proceduralTextures.ts';

type ThreeModule = typeof import('three');

export interface RoomPalette {
	wood: number;
	deskTop: number;
	fabric: number;
	screenGlow: number;
	a11yGlow: number;
}

const FLOOR_TOP_Y = 0.26;

export interface RoomMaterials {
	wood: THREE.MeshStandardMaterial;
	walnut: THREE.MeshStandardMaterial;
	deskTop: THREE.MeshStandardMaterial;
	chair: THREE.MeshStandardMaterial;
	chairAccent: THREE.MeshStandardMaterial;
	carpet: THREE.MeshStandardMaterial;
	metal: THREE.MeshStandardMaterial;
	white: THREE.MeshStandardMaterial;
	screen: THREE.MeshStandardMaterial;
	glass: THREE.MeshStandardMaterial;
	glassPanel: THREE.MeshStandardMaterial;
	ac: THREE.MeshStandardMaterial;
	speaker: THREE.MeshStandardMaterial;
	green: THREE.MeshStandardMaterial;
	amber: THREE.MeshStandardMaterial;
	a11y: THREE.MeshBasicMaterial;
}

/**
 * Allocate shared room interior materials once per floor rebuild (cuts GPU shader count by ~10x).
 */
export function createRoomMaterials(
	three: ThreeModule,
	pal: RoomPalette,
	texSet?: DioramaTextureSet | null
): RoomMaterials {
	return {
		wood: new three.MeshStandardMaterial({ color: pal.wood, roughness: 0.7 }),
		walnut: new three.MeshStandardMaterial({ color: 0x6b3e26, roughness: 0.62 }),
		deskTop: new three.MeshStandardMaterial({ color: pal.deskTop, roughness: 0.46 }),
		chair: new three.MeshStandardMaterial({ color: pal.fabric, roughness: 0.76 }),
		chairAccent: new three.MeshStandardMaterial({ color: 0xb54010, roughness: 0.7 }),
		carpet: new three.MeshStandardMaterial({ color: 0x9b2c2c, roughness: 0.9 }),
		metal: new three.MeshStandardMaterial({ color: 0x334155, roughness: 0.42, metalness: 0.55 }),
		white: new three.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.38 }),
		screen: new three.MeshStandardMaterial({
			map: texSet?.screenMap ?? null,
			color: 0xffffff,
			emissive: pal.screenGlow,
			emissiveMap: texSet?.screenMap ?? null,
			emissiveIntensity: 0.72,
			roughness: 0.24
		}),
		glass: new three.MeshStandardMaterial({
			color: 0xe0f2fe,
			emissive: 0x38bdf8,
			emissiveIntensity: 0.14,
			roughness: 0.16
		}),
		glassPanel: new three.MeshStandardMaterial({
			color: 0xbae6fd,
			transparent: true,
			opacity: 0.4,
			roughness: 0.15
		}),
		ac: new three.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.34 }),
		speaker: new three.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.56, metalness: 0.3 }),
		green: new three.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.84 }),
		amber: new three.MeshStandardMaterial({
			color: 0xfde68a,
			emissive: 0xf59e0b,
			emissiveIntensity: 0.85,
			roughness: 0.25
		}),
		a11y: new three.MeshBasicMaterial({ color: pal.a11yGlow, transparent: true, opacity: 0.74 })
	};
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
	castShadow = false
): THREE.Mesh {
	const m = new three.Mesh(new three.BoxGeometry(w, h, d), mat);
	m.position.set(x, y, z);
	if (castShadow) m.castShadow = true;
	m.receiveShadow = true;
	parent.add(m);
	return m;
}

function addIndoorPlant(
	three: ThreeModule,
	parent: THREE.Object3D,
	x: number,
	z: number,
	mats: RoomMaterials
): void {
	const pot = new three.Mesh(new three.CylinderGeometry(0.16, 0.12, 0.26, 10), mats.white);
	pot.position.set(x, FLOOR_TOP_Y + 0.13, z);
	pot.castShadow = true;
	const leaf = new three.Mesh(new three.DodecahedronGeometry(0.24, 1), mats.green);
	leaf.position.set(x, FLOOR_TOP_Y + 0.42, z);
	leaf.castShadow = true;
	parent.add(pot, leaf);
}

function addMiniLaptop(
	three: ThreeModule,
	parent: THREE.Object3D,
	x: number,
	deskTopY: number,
	z: number,
	yaw: number,
	mats: RoomMaterials
): void {
	const g = new three.Group();
	g.position.set(x, deskTopY, z);
	g.rotation.y = yaw;
	addBox(three, g, 0.26, 0.02, 0.18, 0, 0.01, 0, mats.metal);
	const lid = addBox(three, g, 0.26, 0.17, 0.02, 0, 0.09, -0.09, mats.screen);
	lid.rotation.x = -0.22;
	parent.add(g);
}

function addChair(
	three: ThreeModule,
	parent: THREE.Object3D,
	x: number,
	z: number,
	yaw: number,
	seatMat: THREE.Material,
	metalMat: THREE.Material,
	elevation = 0
): void {
	const g = new three.Group();
	g.position.set(x, FLOOR_TOP_Y + elevation, z);
	g.rotation.y = yaw;
	addBox(three, g, 0.35, 0.05, 0.35, 0, 0.24, 0, seatMat, true);
	addBox(three, g, 0.33, 0.29, 0.05, 0, 0.4, -0.15, seatMat, true);
	addBox(three, g, 0.24, 0.22, 0.24, 0, 0.11, 0, metalMat);
	parent.add(g);
}

function addStudentDeskAndChair(
	three: ThreeModule,
	parent: THREE.Object3D,
	x: number,
	z: number,
	yaw: number,
	mats: RoomMaterials,
	accentChair = false,
	withLaptop = false
): void {
	const g = new three.Group();
	g.position.set(x, FLOOR_TOP_Y, z);
	g.rotation.y = yaw;
	addBox(three, g, 0.74, 0.05, 0.44, 0, 0.42, 0, mats.wood, true);
	addBox(three, g, 0.05, 0.4, 0.36, -0.31, 0.2, 0, mats.metal);
	addBox(three, g, 0.05, 0.4, 0.36, 0.31, 0.2, 0, mats.metal);
	if (withLaptop) {
		addMiniLaptop(three, g, 0, 0.445, 0, Math.PI, mats);
	}
	parent.add(g);

	const backDx = -Math.sin(yaw) * 0.37;
	const backDz = -Math.cos(yaw) * 0.37;
	addChair(
		three,
		parent,
		x + backDx,
		z + backDz,
		yaw,
		accentChair ? mats.chairAccent : mats.chair,
		mats.metal
	);
}

function addPcStation(
	three: ThreeModule,
	parent: THREE.Object3D,
	x: number,
	z: number,
	facingYaw: number,
	mats: RoomMaterials,
	dualMonitor = false
): void {
	const g = new three.Group();
	g.position.set(x, FLOOR_TOP_Y, z);
	g.rotation.y = facingYaw;
	if (dualMonitor) {
		addBox(three, g, 0.4, 0.27, 0.04, -0.21, 0.65, -0.08, mats.speaker);
		addBox(three, g, 0.36, 0.23, 0.02, -0.21, 0.65, -0.06, mats.screen);
		addBox(three, g, 0.4, 0.27, 0.04, 0.21, 0.65, -0.08, mats.speaker);
		addBox(three, g, 0.36, 0.23, 0.02, 0.21, 0.65, -0.06, mats.screen);
		addBox(three, g, 0.16, 0.07, 0.16, 0, 0.48, -0.08, mats.metal);
	} else {
		addBox(three, g, 0.46, 0.28, 0.04, 0, 0.65, -0.06, mats.speaker);
		addBox(three, g, 0.42, 0.24, 0.02, 0, 0.65, -0.04, mats.screen);
		addBox(three, g, 0.08, 0.08, 0.08, 0, 0.49, -0.06, mats.metal);
	}
	addBox(three, g, 0.34, 0.02, 0.14, 0, 0.45, 0.1, mats.metal);
	addBox(three, g, 0.16, 0.32, 0.32, 0.34, 0.6, -0.05, mats.speaker);
	parent.add(g);
}

function addAcUnit(
	three: ThreeModule,
	parent: THREE.Object3D,
	x: number,
	z: number,
	rotY: number,
	mats: RoomMaterials
): void {
	const g = new three.Group();
	g.position.set(x, FLOOR_TOP_Y + 0.88, z);
	g.rotation.y = rotY;
	addBox(three, g, 0.88, 0.22, 0.2, 0, 0, 0, mats.ac, true);
	addBox(three, g, 0.74, 0.05, 0.04, 0, -0.08, 0.09, mats.metal);
	addBox(three, g, 0.05, 0.03, 0.02, 0.32, 0.03, 0.1, mats.green);
	parent.add(g);
}

function addProjectorMount(
	three: ThreeModule,
	parent: THREE.Object3D,
	x: number,
	z: number,
	yaw: number,
	mats: RoomMaterials
): void {
	const g = new three.Group();
	g.position.set(x, FLOOR_TOP_Y + 1.05, z);
	g.rotation.y = yaw;
	addBox(three, g, 0.38, 0.13, 0.32, 0, 0, 0, mats.white, true);
	addBox(three, g, 0.05, 0.22, 0.05, 0, 0.14, 0, mats.metal);
	addBox(three, g, 0.1, 0.07, 0.06, 0, 0, 0.17, mats.screen);
	parent.add(g);
}

function addSpeakers(
	three: ThreeModule,
	parent: THREE.Object3D,
	x1: number,
	z1: number,
	x2: number,
	z2: number,
	mats: RoomMaterials
): void {
	for (const [sx, sz] of [
		[x1, z1],
		[x2, z2]
	]) {
		addBox(three, parent, 0.24, 0.56, 0.24, sx, FLOOR_TOP_Y + 0.58, sz, mats.speaker, true);
	}
}

function addHybridCamera(
	three: ThreeModule,
	parent: THREE.Object3D,
	x: number,
	z: number,
	yaw: number,
	mats: RoomMaterials
): void {
	const g = new three.Group();
	g.position.set(x, FLOOR_TOP_Y + 0.78, z);
	g.rotation.y = yaw;
	addBox(three, g, 0.24, 0.1, 0.12, 0, 0, 0, mats.speaker);
	addBox(three, g, 0.08, 0.07, 0.05, 0, 0, 0.07, mats.screen);
	addBox(three, g, 0.04, 0.03, 0.02, 0.08, 0.02, 0.07, mats.green);
	parent.add(g);
}

function addTeachingWall(
	three: ThreeModule,
	parent: THREE.Object3D,
	spec: A10RoomSpec,
	mats: RoomMaterials,
	hasFac: (...terms: string[]) => boolean
): { yaw: number; wallX: number; wallZ: number; horiz: boolean } {
	const { x, z, w, d } = spec.bounds;
	const side = spec.door.side;
	const horiz = side === 's' || side === 'n';
	const yaw = side === 's' ? 0 : side === 'n' ? Math.PI : side === 'w' ? -Math.PI / 2 : Math.PI / 2;
	const wallX = side === 'w' ? x + w / 2 - 0.15 : side === 'e' ? x - w / 2 + 0.15 : x;
	const wallZ = side === 's' ? z - d / 2 + 0.15 : side === 'n' ? z + d / 2 - 0.15 : z;

	const boardSpan = Math.min(2.7, (horiz ? w : d) * 0.58);
	const hasDualSmart = hasFac('dual smartboard');
	const hasSmart = hasFac('smartboard', 'smart tv');
	const hasGlassBoard = hasFac('whiteboard kaca');
	const hasWhiteboard = hasFac('whiteboard');

	if (hasDualSmart) {
		for (const offset of [-0.74, 0.74]) {
			const bx = horiz ? wallX + offset : wallX;
			const bz = horiz ? wallZ : wallZ + offset;
			addBox(
				three,
				parent,
				horiz ? 1.32 : 0.08,
				0.76,
				horiz ? 0.08 : 1.32,
				bx,
				FLOOR_TOP_Y + 0.78,
				bz,
				mats.speaker
			);
			addBox(
				three,
				parent,
				horiz ? 1.24 : 0.04,
				0.68,
				horiz ? 0.04 : 1.24,
				bx + (horiz ? 0 : side === 'w' ? -0.04 : 0.04),
				FLOOR_TOP_Y + 0.78,
				bz + (horiz ? (side === 's' ? 0.04 : -0.04) : 0),
				mats.screen
			);
		}
	} else if (hasSmart) {
		addBox(
			three,
			parent,
			horiz ? boardSpan : 0.08,
			0.78,
			horiz ? 0.08 : boardSpan,
			wallX,
			FLOOR_TOP_Y + 0.78,
			wallZ,
			mats.speaker
		);
		addBox(
			three,
			parent,
			horiz ? boardSpan - 0.1 : 0.04,
			0.7,
			horiz ? 0.04 : boardSpan - 0.1,
			wallX + (horiz ? 0 : side === 'w' ? -0.04 : 0.04),
			FLOOR_TOP_Y + 0.78,
			wallZ + (horiz ? (side === 's' ? 0.04 : -0.04) : 0),
			mats.screen
		);
	} else if (hasWhiteboard || hasFac('proyektor')) {
		const boardMat = hasGlassBoard ? mats.glass : mats.white;
		addBox(
			three,
			parent,
			horiz ? boardSpan : 0.07,
			0.74,
			horiz ? 0.07 : boardSpan,
			wallX,
			FLOOR_TOP_Y + 0.76,
			wallZ,
			boardMat
		);
		addBox(
			three,
			parent,
			horiz ? boardSpan + 0.08 : 0.1,
			0.05,
			horiz ? 0.1 : boardSpan + 0.08,
			wallX,
			FLOOR_TOP_Y + 0.38,
			wallZ,
			mats.metal
		);
	}

	if (hasFac('sound', 'audio')) {
		const off = boardSpan / 2 + 0.34;
		if (horiz) {
			addSpeakers(three, parent, wallX - off, wallZ + 0.18, wallX + off, wallZ + 0.18, mats);
		} else {
			const inset = side === 'w' ? -0.18 : 0.18;
			addSpeakers(three, parent, wallX + inset, wallZ - off, wallX + inset, wallZ + off, mats);
		}
	}

	if (hasFac('kamera')) {
		const camDist = 0.24;
		const cx = wallX + Math.sin(yaw) * camDist;
		const cz = wallZ + Math.cos(yaw) * camDist;
		addHybridCamera(three, parent, cx, cz, yaw, mats);
	}

	if (hasFac('proyektor')) {
		const projCount = hasFac('ganda', 'dual') ? 2 : 1;
		for (let i = 0; i < projCount; i += 1) {
			const lateral = projCount === 2 ? (i === 0 ? -1.1 : 1.1) : 0;
			const px = horiz ? x + lateral : x + (side === 'w' ? 0.45 : -0.45);
			const pz = horiz ? z + (side === 's' ? -0.35 : 0.35) : z + lateral;
			addProjectorMount(three, parent, px, pz, yaw + Math.PI, mats);
		}
	}

	return { yaw, wallX, wallZ, horiz };
}

export function buildRoomInterior(
	three: ThreeModule,
	parent: THREE.Group,
	spec: A10RoomSpec,
	pal: RoomPalette,
	liveFasilitas?: string[],
	sharedMats?: RoomMaterials
): void {
	const mats = sharedMats ?? createRoomMaterials(three, pal);
	const facList = [...spec.fasilitas, ...(liveFasilitas ?? [])].map((f) => f.toLowerCase());
	const hasFac = (...terms: string[]) =>
		terms.some((term) => facList.some((entry) => entry.includes(term)));

	const { x, z, w, d } = spec.bounds;

	// Wheelchair accessible doorway indicator strip
	if (spec.ramah_difabel || hasFac('kursi roda')) {
		const strip = new three.Mesh(new three.BoxGeometry(1.2, 0.02, 0.24), mats.a11y);
		const inset = 0.32;
		const sx =
			spec.door.side === 'w' ? spec.door.x + inset : spec.door.side === 'e' ? spec.door.x - inset : spec.door.x;
		const sz =
			spec.door.side === 'n' ? spec.door.z + inset : spec.door.side === 's' ? spec.door.z - inset : spec.door.z;
		if (spec.door.side === 'w' || spec.door.side === 'e') strip.rotation.y = Math.PI / 2;
		strip.position.set(sx, FLOOR_TOP_Y + 0.01, sz);
		parent.add(strip);
	}

	// Wall-mounted AC unit when listed in room facilities
	if (hasFac('ac')) {
		if (spec.door.side === 'w' || spec.door.side === 'e') {
			addAcUnit(three, parent, x, z - d / 2 + 0.16, 0, mats);
		} else {
			addAcUnit(three, parent, x + w / 2 - 0.16, z, -Math.PI / 2, mats);
		}
	}

	// 1. AUDITORIUM A10.04.020 (Grand raked stage, LED videotron, line-array sound, red aisle)
	if (spec.furniture === 'auditorium') {
		const stageX = x + w / 2 - 2.25;
		// Raised walnut stage + front access stairs
		addBox(three, parent, 3.8, 0.44, 4.6, stageX, FLOOR_TOP_Y + 0.22, z, mats.walnut, true);
		addBox(three, parent, 0.45, 0.22, 1.8, stageX - 2.1, FLOOR_TOP_Y + 0.11, z, mats.wood, true);
		// Curved speaker podium + mic stand
		addBox(three, parent, 0.56, 0.84, 0.62, stageX - 1.2, FLOOR_TOP_Y + 0.86, z - 1.15, mats.wood, true);
		addMiniLaptop(three, parent, stageX - 1.2, FLOOR_TOP_Y + 1.28, z - 1.15, Math.PI / 2, mats);
		// Massive LED Videotron backdrop + side acoustic slats
		addBox(three, parent, 0.16, 1.48, 3.9, x + w / 2 - 0.36, FLOOR_TOP_Y + 1.18, z, mats.speaker);
		addBox(three, parent, 0.08, 1.32, 3.65, x + w / 2 - 0.42, FLOOR_TOP_Y + 1.18, z, mats.screen);
		for (const sz of [-2.2, 2.2]) {
			addBox(three, parent, 0.14, 1.25, 0.32, x + w / 2 - 0.4, FLOOR_TOP_Y + 1.05, z + sz, mats.walnut);
		}
		addSpeakers(three, parent, x + w / 2 - 0.7, z - 2.15, x + w / 2 - 0.7, z + 2.15, mats);
		addProjectorMount(three, parent, x + 0.4, z - 0.9, Math.PI / 2, mats);
		addProjectorMount(three, parent, x + 0.4, z + 0.9, Math.PI / 2, mats);

		// Central red carpet aisle runner + tiered seating risers
		addBox(three, parent, w - 5.2, 0.03, 1.15, x - 1.6, FLOOR_TOP_Y + 0.015, z, mats.carpet);
		for (let col = 0; col < 6; col += 1) {
			const seatX = x - w / 2 + 1.65 + col * 2.05;
			const tierRise = (5 - col) * 0.04;
			if (tierRise > 0.02) {
				addBox(three, parent, 1.85, tierRise, 1.6, seatX, FLOOR_TOP_Y + tierRise / 2, z - 1.45, mats.walnut);
				addBox(three, parent, 1.85, tierRise, 1.6, seatX, FLOOR_TOP_Y + tierRise / 2, z + 1.45, mats.walnut);
			}
			for (const wingZ of [z - 1.45, z + 1.45]) {
				for (const s of [-0.38, 0.38]) {
					addChair(three, parent, seatX, wingZ + s, Math.PI / 2, mats.chairAccent, mats.metal, tierRise);
				}
			}
		}
		return;
	}

	// 2. CLASSROOMS & SMART CLASSROOMS
	if (spec.furniture === 'classroom' || spec.furniture === 'smart-class') {
		const { yaw, wallX, wallZ, horiz } = addTeachingWall(three, parent, spec, mats, hasFac);
		const isSmart = spec.furniture === 'smart-class';

		const frontDirX = Math.sin(yaw);
		const frontDirZ = Math.cos(yaw);
		const tDeskX = wallX + frontDirX * 0.85 + (horiz ? -Math.min(1.1, w * 0.25) : 0);
		const tDeskZ = wallZ + frontDirZ * 0.85 + (horiz ? 0 : -Math.min(0.85, d * 0.22));
		addBox(three, parent, 1.08, 0.45, 0.56, tDeskX, FLOOR_TOP_Y + 0.225, tDeskZ, mats.deskTop, true);
		if (isSmart) {
			addMiniLaptop(three, parent, tDeskX, FLOOR_TOP_Y + 0.45, tDeskZ, yaw, mats);
		}
		addChair(three, parent, tDeskX - frontDirX * 0.35, tDeskZ - frontDirZ * 0.35, yaw, mats.chairAccent, mats.metal);

		if (horiz) {
			const cols = w >= 4.4 ? 3 : 2;
			const rows = 2;
			const colSpan = Math.min(w - 1.3, (cols - 1) * 1.18);
			const startX = x - colSpan / 2;
			const dirZ = spec.door.side === 's' ? 1 : -1;
			const startZ = z - dirZ * 0.35;

			for (let cx = 0; cx < cols; cx += 1) {
				for (let rz = 0; rz < rows; rz += 1) {
					const dx = startX + (cx / (cols - 1)) * colSpan;
					const dz = startZ + dirZ * rz * 1.25;
					addStudentDeskAndChair(three, parent, dx, dz, yaw + Math.PI, mats, isSmart, isSmart);
				}
			}
		} else {
			const cols = 3;
			const rows = 2;
			const rowSpan = Math.min(d - 1.15, 1.55);
			for (let cx = 0; cx < cols; cx += 1) {
				for (let rz = 0; rz < rows; rz += 1) {
					const dx = x - 1.45 + cx * 1.18;
					const dz = z - rowSpan / 2 + rz * rowSpan;
					addStudentDeskAndChair(three, parent, dx, dz, Math.PI / 2, mats, isSmart, isSmart);
				}
			}
		}
		if (isSmart) {
			addIndoorPlant(three, parent, x - w / 2 + 0.42, z + d / 2 - 0.42, mats);
		}
		return;
	}

	// 3. COMPUTER / RESEARCH / MULTIMEDIA / NETWORK LABS
	if (
		spec.furniture === 'lab-pc' ||
		spec.furniture === 'lab-multimedia' ||
		spec.furniture === 'lab-network' ||
		spec.furniture === 'lab-research'
	) {
		addTeachingWall(three, parent, spec, mats, hasFac);
		const dualMon = spec.furniture === 'lab-research' || spec.furniture === 'lab-multimedia';
		const isHorizontalRoom = w >= d;

		if (isHorizontalRoom) {
			const benchCount = w >= 9.0 ? 3 : 2;
			const benchSpan = (benchCount - 1) * 2.6;
			for (let i = 0; i < benchCount; i += 1) {
				const bx = x - benchSpan / 2 + i * 2.6;
				addBox(three, parent, 1.15, 0.44, 2.35, bx, FLOOR_TOP_Y + 0.22, z + 0.2, mats.deskTop, true);
				for (const sz of [-0.55, 0.55]) {
					addPcStation(three, parent, bx - 0.18, z + 0.2 + sz, -Math.PI / 2, mats, dualMon);
					addChair(three, parent, bx - 0.78, z + 0.2 + sz, Math.PI / 2, mats.chair, mats.metal);
					addPcStation(three, parent, bx + 0.18, z + 0.2 + sz, Math.PI / 2, mats, dualMon);
					addChair(three, parent, bx + 0.78, z + 0.2 + sz, -Math.PI / 2, mats.chair, mats.metal);
				}
			}
		} else {
			// Lab Sistem Informasi A10.03.12-13 (East wing vertical footprint)
			const benchRows = Math.max(2, Math.floor((d - 1.6) / 2.35));
			const spanZ = (benchRows - 1) * 2.3;
			for (let r = 0; r < benchRows; r += 1) {
				const bz = z - spanZ / 2 + r * 2.3;
				addBox(three, parent, 2.6, 0.44, 1.1, x + 0.35, FLOOR_TOP_Y + 0.22, bz, mats.deskTop, true);
				for (const sx of [-0.65, 0.65]) {
					addPcStation(three, parent, x + 0.35 + sx, bz - 0.16, 0, mats, false);
					addChair(three, parent, x + 0.35 + sx, bz - 0.76, 0, mats.chair, mats.metal);
					addPcStation(three, parent, x + 0.35 + sx, bz + 0.16, Math.PI, mats, false);
					addChair(three, parent, x + 0.35 + sx, bz + 0.76, Math.PI, mats.chair, mats.metal);
				}
			}
		}

		if (spec.furniture === 'lab-network' || hasFac('rak router', 'server')) {
			const rackX = x + w / 2 - 0.85;
			const rackZ = z + d / 2 - 0.85;
			addBox(three, parent, 0.74, 1.38, 0.74, rackX, FLOOR_TOP_Y + 0.69, rackZ, mats.speaker, true);
			addBox(three, parent, 0.56, 0.08, 0.04, rackX, FLOOR_TOP_Y + 1.12, rackZ - 0.38, mats.screen);
			addBox(three, parent, 0.56, 0.08, 0.04, rackX, FLOOR_TOP_Y + 0.9, rackZ - 0.38, mats.green);
			addBox(three, parent, 0.56, 0.08, 0.04, rackX, FLOOR_TOP_Y + 0.68, rackZ - 0.38, mats.amber);
		}

		if (spec.furniture === 'lab-multimedia' || hasFac('green screen')) {
			const gsX = x + w / 2 - 1.65;
			const gsZ = z + d / 2 - 0.25;
			addBox(three, parent, 2.4, 1.24, 0.08, gsX, FLOOR_TOP_Y + 0.62, gsZ, mats.green, true);
			// Dual studio softbox lights flanking green screen
			for (const lx of [gsX - 1.35, gsX + 1.35]) {
				addBox(three, parent, 0.1, 0.92, 0.1, lx, FLOOR_TOP_Y + 0.46, gsZ - 0.45, mats.metal);
				addBox(three, parent, 0.36, 0.36, 0.14, lx, FLOOR_TOP_Y + 0.95, gsZ - 0.4, mats.white);
			}
		}
		return;
	}

	// 4. LANTAI 2: RUANG SIDANG (A10.02.01), TATA USAHA (A10.02.02), RUANG DOSEN TI (A10.02.03)
	if (spec.furniture === 'dosen') {
		if (spec.kode_ruang === 'A10.02.01') {
			// Ruang Sidang Skripsi & Rapat Jurusan (w: 23.6, d: 5.2, South Wing)
			addTeachingWall(three, parent, spec, mats, hasFac);
			// Grand walnut executive boardroom table + laptops + defense podium
			addBox(three, parent, 8.6, 0.46, 1.85, x - 0.5, FLOOR_TOP_Y + 0.23, z + 0.1, mats.walnut, true);
			addBox(three, parent, 6.2, 0.02, 2.8, x - 0.5, FLOOR_TOP_Y + 0.01, z + 0.1, mats.carpet);
			for (let sx = -3.4; sx <= 2.8; sx += 1.55) {
				addMiniLaptop(three, parent, x + sx, FLOOR_TOP_Y + 0.46, z - 0.45, 0, mats);
				addChair(three, parent, x + sx, z - 1.12, 0, mats.chairAccent, mats.metal);
				addChair(three, parent, x + sx, z + 1.32, Math.PI, mats.chair, mats.metal);
			}
			// Defense podium + gallery seating on East end of Ruang Sidang
			addBox(three, parent, 0.68, 0.85, 0.68, x + 5.2, FLOOR_TOP_Y + 0.425, z + 0.2, mats.wood, true);
			for (let gx = 6.8; gx <= 9.6; gx += 1.4) {
				addChair(three, parent, x + gx, z - 0.85, -Math.PI / 2, mats.chair, mats.metal);
				addChair(three, parent, x + gx, z + 0.85, -Math.PI / 2, mats.chair, mats.metal);
			}
			addIndoorPlant(three, parent, x - 9.8, z + 1.8, mats);
			addIndoorPlant(three, parent, x + 10.6, z + 1.8, mats);
			return;
		}

		if (spec.kode_ruang === 'A10.02.02') {
			// Ruang Tata Usaha (TU) Layanan Administrasi & Arsip (w: 6.0, d: 7.4, East Spine)
			// Service reception L-counter with glass divider
			addBox(three, parent, 0.72, 0.56, 3.6, x - 1.1, FLOOR_TOP_Y + 0.28, z - 0.4, mats.wood, true);
			addBox(three, parent, 0.06, 0.44, 3.4, x - 1.4, FLOOR_TOP_Y + 0.76, z - 0.4, mats.glassPanel);
			addBox(three, parent, 2.2, 0.56, 0.72, x - 0.1, FLOOR_TOP_Y + 0.28, z - 2.15, mats.wood, true);
			addPcStation(three, parent, x - 0.9, z - 1.0, -Math.PI / 2, mats, false);
			addPcStation(three, parent, x - 0.9, z + 0.4, -Math.PI / 2, mats, false);
			addChair(three, parent, x - 0.15, z - 1.0, -Math.PI / 2, mats.chairAccent, mats.metal);
			addChair(three, parent, x - 0.15, z + 0.4, -Math.PI / 2, mats.chairAccent, mats.metal);

			// Tall archive filing cabinets along back East wall + visitor bench
			for (let cz = -2.2; cz <= 2.2; cz += 1.45) {
				addBox(three, parent, 0.58, 1.22, 1.18, x + 2.35, FLOOR_TOP_Y + 0.61, z + cz, mats.metal, true);
			}
			addBox(three, parent, 0.85, 0.65, 0.75, x + 1.1, FLOOR_TOP_Y + 0.325, z + 2.4, mats.white, true);
			addBox(three, parent, 0.55, 0.36, 1.8, x - 2.1, FLOOR_TOP_Y + 0.18, z + 2.1, mats.chair, true);
			addIndoorPlant(three, parent, x - 2.3, z - 2.9, mats);
			return;
		}

		// A10.02.03 Ruang Dosen TI & Ruang Bimbingan (w: 20.4, d: 5.2, North Wing)
		const podCount = 4;
		const podSpan = (podCount - 1) * 3.6;
		const deskZ = z + 0.35;
		for (let i = 0; i < podCount; i += 1) {
			const dx = x - 2.2 - podSpan / 2 + i * 3.6;
			addBox(three, parent, 1.8, 0.45, 0.95, dx, FLOOR_TOP_Y + 0.225, deskZ, mats.wood, true);
			addBox(three, parent, 1.8, 0.78, 0.07, dx, FLOOR_TOP_Y + 0.39, deskZ - 0.52, mats.glassPanel);
			addPcStation(three, parent, dx, deskZ, 0, mats, false);
			addChair(three, parent, dx, deskZ + 0.72, Math.PI, mats.chair, mats.metal);
			addBox(three, parent, 0.75, 1.1, 0.4, dx + 1.1, FLOOR_TOP_Y + 0.55, z - 1.9, mats.walnut, true);
		}
		// Consultation zone on East end of Ruang Dosen
		const consultX = x + 6.8;
		const roundTable = new three.Mesh(new three.CylinderGeometry(1.05, 1.05, 0.06, 20), mats.deskTop);
		roundTable.position.set(consultX, FLOOR_TOP_Y + 0.45, z + 0.15);
		roundTable.castShadow = true;
		const tableBase = new three.Mesh(new three.CylinderGeometry(0.14, 0.38, 0.44, 12), mats.metal);
		tableBase.position.set(consultX, FLOOR_TOP_Y + 0.22, z + 0.15);
		parent.add(roundTable, tableBase);
		for (let a = 0; a < 4; a++) {
			const ang = (a * Math.PI) / 2 + Math.PI / 4;
			addChair(
				three,
				parent,
				consultX + Math.cos(ang) * 1.25,
				z + 0.15 + Math.sin(ang) * 1.25,
				-ang - Math.PI / 2,
				mats.chairAccent,
				mats.metal
			);
		}
		addIndoorPlant(three, parent, x + 9.2, z - 1.8, mats);
		return;
	}

	// 5. MUSHOLLA A10.03.08
	if (spec.furniture === 'musholla') {
		for (let r = 0; r < 3; r += 1) {
			addBox(three, parent, 2.6, 0.04, 0.92, x + 0.15, FLOOR_TOP_Y + 0.02, z - 1.25 + r * 1.15, mats.green);
			addBox(three, parent, 0.06, 0.045, 0.92, x - 0.95, FLOOR_TOP_Y + 0.023, z - 1.25 + r * 1.15, mats.amber);
		}
		// Carved wood Qibla mihrab & lantern + Al-Quran shelf
		addBox(three, parent, 0.16, 1.08, 1.65, x - w / 2 + 0.2, FLOOR_TOP_Y + 0.54, z, mats.walnut, true);
		addBox(three, parent, 0.1, 0.72, 0.9, x - w / 2 + 0.28, FLOOR_TOP_Y + 0.56, z, mats.amber);
		addBox(three, parent, 0.45, 0.98, 1.15, x + w / 2 - 0.38, FLOOR_TOP_Y + 0.49, z + 1.45, mats.wood, true);
		return;
	}

	// 6. COWORKING, SEKRETARIAT & BIRO
	if (spec.furniture === 'coworking' || spec.furniture === 'sekre') {
		if (w <= 2.6) {
			addBox(three, parent, 0.95, 0.44, 1.65, x, FLOOR_TOP_Y + 0.22, z + 0.2, mats.deskTop, true);
			addMiniLaptop(three, parent, x, FLOOR_TOP_Y + 0.44, z - 0.25, 0, mats);
			addMiniLaptop(three, parent, x, FLOOR_TOP_Y + 0.44, z + 0.6, Math.PI, mats);
			addChair(three, parent, x - 0.65, z + 0.2, Math.PI / 2, mats.chair, mats.metal);
			addChair(three, parent, x + 0.65, z + 0.2, -Math.PI / 2, mats.chair, mats.metal);
			if (hasFac('arsip')) {
				addBox(three, parent, 0.85, 1.02, 0.44, x, FLOOR_TOP_Y + 0.51, z + d / 2 - 0.3, mats.metal, true);
			}
			if (spec.furniture === 'coworking') {
				addIndoorPlant(three, parent, x - 0.7, z + d / 2 - 0.4, mats);
			}
		} else {
			const tables = spec.furniture === 'coworking' ? 2 : 1;
			for (let i = 0; i < tables; i += 1) {
				const tx = tables === 2 ? x - 1.05 + i * 2.1 : x + 0.2;
				addBox(three, parent, 1.25, 0.44, 1.65, tx, FLOOR_TOP_Y + 0.22, z, mats.deskTop, true);
				for (const sz of [-0.45, 0.45]) {
					addChair(three, parent, tx - 0.85, z + sz, Math.PI / 2, mats.chair, mats.metal);
					addChair(three, parent, tx + 0.85, z + sz, -Math.PI / 2, mats.chair, mats.metal);
				}
			}
		}
		if (hasFac('whiteboard')) {
			addBox(three, parent, 1.6, 0.72, 0.08, x, FLOOR_TOP_Y + 0.75, z + d / 2 - 0.16, mats.white);
		}
		return;
	}

	// 7. GUDANG A10.01.05
	if (spec.furniture === 'gudang') {
		for (const sx of [-0.85, 0.85]) {
			addBox(three, parent, 0.68, 1.08, 1.55, x + sx, FLOOR_TOP_Y + 0.54, z + 0.15, mats.metal, true);
			addBox(three, parent, 0.5, 0.34, 0.5, x + sx, FLOOR_TOP_Y + 0.74, z - 0.16, mats.wood, true);
			addBox(three, parent, 0.5, 0.34, 0.5, x + sx, FLOOR_TOP_Y + 0.74, z + 0.46, mats.wood, true);
			addBox(three, parent, 0.44, 0.28, 0.44, x + sx, FLOOR_TOP_Y + 1.22, z + 0.15, mats.walnut, true);
		}
		return;
	}

	// 8. RUANG MEKANIKAL A10.03.07
	if (spec.furniture === 'mechanical') {
		addBox(three, parent, 0.78, 1.18, 1.5, x - 0.7, FLOOR_TOP_Y + 0.59, z, mats.speaker, true);
		addBox(three, parent, 0.85, 0.88, 1.1, x + 0.6, FLOOR_TOP_Y + 0.44, z + 0.2, mats.metal, true);
		addBox(three, parent, 0.04, 0.12, 0.48, x - 0.3, FLOOR_TOP_Y + 0.88, z, mats.green);
		addBox(three, parent, 0.04, 0.12, 0.48, x - 0.3, FLOOR_TOP_Y + 0.66, z, mats.amber);
		addBox(three, parent, 1.8, 0.18, 0.22, x, FLOOR_TOP_Y + 1.02, z - 0.65, mats.metal, true);
		return;
	}

	// 9. KAMAR MANDI A10.03.05-06
	if (spec.furniture === 'toilet') {
		for (const cx of [-0.7, 0.5]) {
			addBox(three, parent, 0.92, 1.0, 0.08, x + cx, FLOOR_TOP_Y + 0.5, z - 0.2, mats.white);
			addBox(three, parent, 0.42, 0.38, 0.5, x + cx, FLOOR_TOP_Y + 0.19, z - 0.75, mats.white, true);
		}
		addBox(three, parent, 1.45, 0.48, 0.52, x - 0.2, FLOOR_TOP_Y + 0.24, z + 0.8, mats.deskTop, true);
		addBox(three, parent, 1.3, 0.45, 0.05, x - 0.2, FLOOR_TOP_Y + 0.82, z + 1.05, mats.glassPanel);
	}
}
