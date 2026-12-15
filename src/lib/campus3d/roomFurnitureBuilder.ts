import type * as THREE from 'three';
import type { A10RoomSpec } from '#lib/studio/data/a10FloorPlans.ts';

type ThreeModule = typeof import('three');

export interface RoomPalette {
	wood: number;
	deskTop: number;
	fabric: number;
	screenGlow: number;
	a11yGlow: number;
}

const FLOOR_TOP_Y = 0.26;

interface RoomMaterials {
	wood: THREE.MeshStandardMaterial;
	deskTop: THREE.MeshStandardMaterial;
	chair: THREE.MeshStandardMaterial;
	chairAccent: THREE.MeshStandardMaterial;
	metal: THREE.MeshStandardMaterial;
	white: THREE.MeshStandardMaterial;
	screen: THREE.MeshStandardMaterial;
	glass: THREE.MeshStandardMaterial;
	ac: THREE.MeshStandardMaterial;
	speaker: THREE.MeshStandardMaterial;
	green: THREE.MeshStandardMaterial;
	a11y: THREE.MeshBasicMaterial;
}

function createRoomMaterials(three: ThreeModule, pal: RoomPalette): RoomMaterials {
	return {
		wood: new three.MeshStandardMaterial({ color: pal.wood, roughness: 0.72 }),
		deskTop: new three.MeshStandardMaterial({ color: pal.deskTop, roughness: 0.45 }),
		chair: new three.MeshStandardMaterial({ color: pal.fabric, roughness: 0.78 }),
		chairAccent: new three.MeshStandardMaterial({ color: 0xb54010, roughness: 0.72 }),
		metal: new three.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.5 }),
		white: new three.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 }),
		screen: new three.MeshStandardMaterial({
			color: 0x0f172a,
			emissive: pal.screenGlow,
			emissiveIntensity: 0.46,
			roughness: 0.25
		}),
		glass: new three.MeshStandardMaterial({
			color: 0xe0f2fe,
			emissive: 0x38bdf8,
			emissiveIntensity: 0.14,
			roughness: 0.15
		}),
		ac: new three.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.35 }),
		speaker: new three.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6, metalness: 0.25 }),
		green: new three.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.85 }),
		a11y: new three.MeshBasicMaterial({ color: pal.a11yGlow, transparent: true, opacity: 0.68 })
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
	parent.add(m);
	return m;
}

function addChair(
	three: ThreeModule,
	parent: THREE.Object3D,
	x: number,
	z: number,
	yaw: number,
	seatMat: THREE.Material,
	metalMat: THREE.Material
): void {
	const g = new three.Group();
	g.position.set(x, FLOOR_TOP_Y, z);
	g.rotation.y = yaw;
	addBox(three, g, 0.34, 0.05, 0.34, 0, 0.24, 0, seatMat, true);
	addBox(three, g, 0.32, 0.28, 0.05, 0, 0.4, -0.14, seatMat, true);
	addBox(three, g, 0.26, 0.22, 0.26, 0, 0.11, 0, metalMat);
	parent.add(g);
}

function addStudentDeskAndChair(
	three: ThreeModule,
	parent: THREE.Object3D,
	x: number,
	z: number,
	yaw: number,
	mats: RoomMaterials,
	accentChair = false
): void {
	const g = new three.Group();
	g.position.set(x, FLOOR_TOP_Y, z);
	g.rotation.y = yaw;
	addBox(three, g, 0.72, 0.05, 0.42, 0, 0.42, 0, mats.wood, true);
	addBox(three, g, 0.05, 0.4, 0.36, -0.31, 0.2, 0, mats.metal);
	addBox(three, g, 0.05, 0.4, 0.36, 0.31, 0.2, 0, mats.metal);
	parent.add(g);

	const backDx = -Math.sin(yaw) * 0.36;
	const backDz = -Math.cos(yaw) * 0.36;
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
		addBox(three, g, 0.36, 0.25, 0.04, -0.2, 0.64, -0.08, mats.screen);
		addBox(three, g, 0.36, 0.25, 0.04, 0.2, 0.64, -0.08, mats.screen);
		addBox(three, g, 0.16, 0.07, 0.16, 0, 0.48, -0.08, mats.metal);
	} else {
		addBox(three, g, 0.42, 0.26, 0.04, 0, 0.64, -0.06, mats.screen);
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
	g.position.set(x, FLOOR_TOP_Y + 0.86, z);
	g.rotation.y = rotY;
	addBox(three, g, 0.85, 0.22, 0.2, 0, 0, 0, mats.ac, true);
	addBox(three, g, 0.72, 0.05, 0.04, 0, -0.08, 0.09, mats.metal);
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
	// Front teaching wall sits opposite the corridor door
	const horiz = side === 's' || side === 'n';
	const yaw = side === 's' ? 0 : side === 'n' ? Math.PI : side === 'w' ? -Math.PI / 2 : Math.PI / 2;
	const wallX = side === 'w' ? x + w / 2 - 0.14 : side === 'e' ? x - w / 2 + 0.14 : x;
	const wallZ = side === 's' ? z - d / 2 + 0.14 : side === 'n' ? z + d / 2 - 0.14 : z;

	const boardSpan = Math.min(2.6, (horiz ? w : d) * 0.58);
	const hasDualSmart = hasFac('dual smartboard');
	const hasSmart = hasFac('smartboard', 'smart tv');
	const hasGlassBoard = hasFac('whiteboard kaca');
	const hasWhiteboard = hasFac('whiteboard');

	if (hasDualSmart) {
		for (const offset of [-0.72, 0.72]) {
			const bx = horiz ? wallX + offset : wallX;
			const bz = horiz ? wallZ : wallZ + offset;
			addBox(
				three,
				parent,
				horiz ? 1.28 : 0.08,
				0.72,
				horiz ? 0.08 : 1.28,
				bx,
				FLOOR_TOP_Y + 0.78,
				bz,
				mats.screen
			);
		}
	} else if (hasSmart) {
		addBox(
			three,
			parent,
			horiz ? boardSpan : 0.08,
			0.75,
			horiz ? 0.08 : boardSpan,
			wallX,
			FLOOR_TOP_Y + 0.78,
			wallZ,
			mats.screen
		);
	} else if (hasWhiteboard || hasFac('proyektor')) {
		const boardMat = hasGlassBoard ? mats.glass : mats.white;
		addBox(
			three,
			parent,
			horiz ? boardSpan : 0.07,
			0.72,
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
			FLOOR_TOP_Y + 0.39,
			wallZ,
			mats.metal
		);
	}

	if (hasFac('sound', 'audio')) {
		const off = boardSpan / 2 + 0.32;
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
	liveFasilitas?: string[]
): void {
	const mats = createRoomMaterials(three, pal);
	const facList = [...spec.fasilitas, ...(liveFasilitas ?? [])].map((f) => f.toLowerCase());
	const hasFac = (...terms: string[]) =>
		terms.some((term) => facList.some((entry) => entry.includes(term)));

	const { x, z, w, d } = spec.bounds;

	// Wheelchair accessible doorway floor indicator
	if (spec.ramah_difabel || hasFac('kursi roda')) {
		const strip = new three.Mesh(new three.BoxGeometry(1.15, 0.02, 0.24), mats.a11y);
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
			addAcUnit(three, parent, x, z - d / 2 + 0.15, 0, mats);
		} else {
			addAcUnit(three, parent, x + w / 2 - 0.15, z, -Math.PI / 2, mats);
		}
	}

	// 1. AUDITORIUM
	if (spec.furniture === 'auditorium') {
		const stageMat = new three.MeshStandardMaterial({ color: 0x8b4528, roughness: 0.65 });
		addBox(three, parent, 3.4, 0.44, 4.4, x + w / 2 - 2.1, FLOOR_TOP_Y + 0.22, z, stageMat, true);
		addBox(three, parent, 0.6, 0.85, 0.55, x + w / 2 - 3.3, FLOOR_TOP_Y + 0.86, z - 1.2, mats.wood, true);
		addBox(three, parent, 0.12, 1.35, 3.6, x + w / 2 - 0.38, FLOOR_TOP_Y + 1.12, z, mats.screen);
		addSpeakers(three, parent, x + w / 2 - 0.65, z - 2.0, x + w / 2 - 0.65, z + 2.0, mats);
		addProjectorMount(three, parent, x + 0.4, z - 0.85, Math.PI / 2, mats);
		addProjectorMount(three, parent, x + 0.4, z + 0.85, Math.PI / 2, mats);

		for (let col = 0; col < 5; col += 1) {
			const seatX = x - w / 2 + 2.2 + col * 2.25;
			for (let row = 0; row < 2; row += 1) {
				const wingZ = row === 0 ? z - 1.35 : z + 1.35;
				for (const s of [-0.34, 0.34]) {
					addChair(three, parent, seatX, wingZ + s, Math.PI / 2, mats.chairAccent, mats.metal);
				}
			}
		}
		return;
	}

	// 2. CLASSROOMS & SMART CLASSROOMS
	if (spec.furniture === 'classroom' || spec.furniture === 'smart-class') {
		const { yaw, wallX, wallZ, horiz } = addTeachingWall(three, parent, spec, mats, hasFac);
		const isSmart = spec.furniture === 'smart-class';

		// Teacher podium & desk at the front
		const frontDirX = Math.sin(yaw);
		const frontDirZ = Math.cos(yaw);
		const tDeskX = wallX + frontDirX * 0.85 + (horiz ? -Math.min(1.1, w * 0.25) : 0);
		const tDeskZ = wallZ + frontDirZ * 0.85 + (horiz ? 0 : -Math.min(0.85, d * 0.22));
		addBox(three, parent, 1.05, 0.45, 0.55, tDeskX, FLOOR_TOP_Y + 0.225, tDeskZ, mats.deskTop, true);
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
					addStudentDeskAndChair(three, parent, dx, dz, yaw + Math.PI, mats, isSmart);
				}
			}
		} else {
			// Side-facing classrooms (A10.01.18 & A10.01.19)
			const cols = 3;
			const rows = d >= 3.9 ? 2 : 2;
			const rowSpan = Math.min(d - 1.15, 1.55);
			for (let cx = 0; cx < cols; cx += 1) {
				for (let rz = 0; rz < rows; rz += 1) {
					const dx = x - 1.45 + cx * 1.18;
					const dz = z - rowSpan / 2 + rz * rowSpan;
					addStudentDeskAndChair(three, parent, dx, dz, Math.PI / 2, mats, isSmart);
				}
			}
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
		const dualMon = spec.furniture === 'lab-research';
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
			addBox(three, parent, 0.7, 1.35, 0.7, rackX, FLOOR_TOP_Y + 0.675, rackZ, mats.speaker, true);
			addBox(three, parent, 0.5, 0.06, 0.04, rackX, FLOOR_TOP_Y + 1.05, rackZ - 0.36, mats.screen);
			addBox(three, parent, 0.5, 0.06, 0.04, rackX, FLOOR_TOP_Y + 0.85, rackZ - 0.36, mats.green);
		}

		if (spec.furniture === 'lab-multimedia' || hasFac('green screen')) {
			addBox(three, parent, 2.2, 1.18, 0.08, x + w / 2 - 1.6, FLOOR_TOP_Y + 0.59, z + d / 2 - 0.25, mats.green, true);
		}
		return;
	}

	// 4. DOSEN & TATA USAHA
	if (spec.furniture === 'dosen') {
		if (spec.kode_ruang === 'A10.02.02') {
			// Ruang Sidang & Konsultasi Dosen
			addTeachingWall(three, parent, spec, mats, hasFac);
			addBox(three, parent, 1.85, 0.45, 3.6, x + 0.3, FLOOR_TOP_Y + 0.225, z, mats.wood, true);
			for (let s = -1; s <= 1; s += 1) {
				addChair(three, parent, x - 0.9, z + s * 1.05, Math.PI / 2, mats.chairAccent, mats.metal);
				addChair(three, parent, x + 1.5, z + s * 1.05, -Math.PI / 2, mats.chairAccent, mats.metal);
			}
			return;
		}

		const count = Math.max(3, Math.min(5, Math.floor(w / 4.2)));
		const span = (count - 1) * 3.5;
		const deskZ = spec.door.side === 'n' ? z + 0.35 : z - 0.35;
		for (let i = 0; i < count; i += 1) {
			const dx = x - span / 2 + i * 3.5;
			addBox(three, parent, 1.75, 0.45, 0.95, dx, FLOOR_TOP_Y + 0.225, deskZ, mats.wood, true);
			addBox(three, parent, 1.75, 0.72, 0.07, dx, FLOOR_TOP_Y + 0.36, deskZ - 0.52, mats.deskTop);
			addPcStation(three, parent, dx, deskZ, 0, mats, false);
			addChair(three, parent, dx, deskZ + 0.72, Math.PI, mats.chair, mats.metal);
		}
		return;
	}

	// 5. MUSHOLLA
	if (spec.furniture === 'musholla') {
		for (let r = 0; r < 3; r += 1) {
			addBox(three, parent, 2.5, 0.04, 0.88, x + 0.15, FLOOR_TOP_Y + 0.02, z - 1.25 + r * 1.15, mats.green);
		}
		addBox(three, parent, 0.14, 1.0, 1.5, x - w / 2 + 0.2, FLOOR_TOP_Y + 0.5, z, mats.wood, true);
		addBox(three, parent, 0.45, 0.95, 1.1, x + w / 2 - 0.4, FLOOR_TOP_Y + 0.475, z + 1.5, mats.wood, true);
		return;
	}

	// 6. COWORKING, SEKRETARIAT & BIRO
	if (spec.furniture === 'coworking' || spec.furniture === 'sekre') {
		if (w <= 2.6) {
			addBox(three, parent, 0.9, 0.44, 1.55, x, FLOOR_TOP_Y + 0.22, z + 0.25, mats.deskTop, true);
			addChair(three, parent, x - 0.65, z + 0.25, Math.PI / 2, mats.chair, mats.metal);
			addChair(three, parent, x + 0.65, z + 0.25, -Math.PI / 2, mats.chair, mats.metal);
			if (hasFac('arsip')) {
				addBox(three, parent, 0.8, 0.95, 0.42, x, FLOOR_TOP_Y + 0.475, z + d / 2 - 0.3, mats.metal, true);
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
			addBox(three, parent, 1.6, 0.7, 0.08, x, FLOOR_TOP_Y + 0.75, z + d / 2 - 0.16, mats.white);
		}
		return;
	}

	// 7. GUDANG
	if (spec.furniture === 'gudang') {
		for (const sx of [-0.85, 0.85]) {
			addBox(three, parent, 0.65, 1.05, 1.55, x + sx, FLOOR_TOP_Y + 0.525, z + 0.15, mats.metal, true);
			addBox(three, parent, 0.48, 0.34, 0.48, x + sx, FLOOR_TOP_Y + 0.72, z - 0.15, mats.wood);
			addBox(three, parent, 0.48, 0.34, 0.48, x + sx, FLOOR_TOP_Y + 0.72, z + 0.45, mats.wood);
		}
		return;
	}

	// 8. MECHANICAL
	if (spec.furniture === 'mechanical') {
		addBox(three, parent, 0.75, 1.15, 1.5, x - 0.7, FLOOR_TOP_Y + 0.575, z, mats.speaker, true);
		addBox(three, parent, 0.85, 0.85, 1.1, x + 0.6, FLOOR_TOP_Y + 0.425, z + 0.2, mats.metal, true);
		addBox(three, parent, 0.04, 0.1, 0.45, x - 0.31, FLOOR_TOP_Y + 0.85, z, mats.green);
		return;
	}

	// 9. TOILET
	if (spec.furniture === 'toilet') {
		for (const cx of [-0.7, 0.5]) {
			addBox(three, parent, 0.9, 1.0, 0.08, x + cx, FLOOR_TOP_Y + 0.5, z - 0.2, mats.white);
			addBox(three, parent, 0.42, 0.38, 0.5, x + cx, FLOOR_TOP_Y + 0.19, z - 0.75, mats.white, true);
		}
		addBox(three, parent, 1.4, 0.48, 0.5, x - 0.2, FLOOR_TOP_Y + 0.24, z + 0.8, mats.deskTop, true);
	}
}
