import type * as THREE from 'three';
import { pickDirectionalView, type AvatarTextureSet } from './avatarSpriteBuilder';
import type { CampusZone, CollectibleToken } from './types';
import { MAP_SCALE } from './worldData';

type ThreeModule = typeof import('three');

export interface CampusEnvironmentHandle {
	group: THREE.Group;
	updateTheme: (theme: 'light' | 'dark') => void;
	dispose: () => void;
}

export interface ZoneBeaconHandle {
	group: THREE.Group;
	setDiscovered: (done: boolean) => void;
	setHighlighted: (active: boolean) => void;
	update: (elapsedSec: number) => void;
	dispose: () => void;
}

export interface TokenPropHandle {
	group: THREE.Group;
	setCollected: (collected: boolean) => void;
	update: (elapsedSec: number) => void;
	dispose: () => void;
}

export interface ClickTargetMarkerHandle {
	group: THREE.Group;
	trigger: (x: number, z: number) => void;
	hide: () => void;
	update: (dtSec: number) => void;
	dispose: () => void;
}

export interface ChibiActorVisualParams {
	cameraAzimuth: number;
	yaw: number;
	speedRatio: number;
	jumpY: number;
	isMoving: boolean;
	reducedMotion: boolean;
}

export interface ChibiActorHandle {
	root: THREE.Group;
	setTextures: (set: AvatarTextureSet) => void;
	updateVisual: (dtSec: number, params: ChibiActorVisualParams) => void;
	dispose: () => void;
}

export interface DustPoolHandle {
	group: THREE.Group;
	spawn: (x: number, z: number, count?: number) => void;
	update: (dtSec: number) => void;
	dispose: () => void;
}

function disposeHierarchy(root: THREE.Object3D): void {
	root.traverse((child) => {
		const mesh = child as THREE.Mesh;
		if (mesh.geometry) mesh.geometry.dispose();
		const material = mesh.material;
		if (Array.isArray(material)) {
			for (const mat of material) mat.dispose();
		} else if (material) {
			material.dispose();
		}
	});
}

function createRadialShadowTexture(three: ThreeModule): THREE.CanvasTexture {
	const canvas = document.createElement('canvas');
	canvas.width = 64;
	canvas.height = 64;
	const ctx = canvas.getContext('2d');
	if (ctx) {
		const grad = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
		grad.addColorStop(0, 'rgba(12, 18, 30, 0.42)');
		grad.addColorStop(0.55, 'rgba(12, 18, 30, 0.18)');
		grad.addColorStop(1, 'rgba(12, 18, 30, 0)');
		ctx.fillStyle = grad;
		ctx.fillRect(0, 0, 64, 64);
	}
	const tex = new three.CanvasTexture(canvas);
	tex.needsUpdate = true;
	return tex;
}

export function createCampusEnvironment(three: ThreeModule): CampusEnvironmentHandle {
	const group = new three.Group();

	const groundMat = new three.MeshStandardMaterial({ color: 0xdbe3d0, roughness: 0.96, metalness: 0 });
	const plazaMat = new three.MeshStandardMaterial({ color: 0xebe6db, roughness: 0.88, metalness: 0.04 });
	const trimMat = new three.MeshStandardMaterial({ color: 0xcbc4b6, roughness: 0.85, metalness: 0.05 });
	const walkwayMat = new three.MeshStandardMaterial({ color: 0xd5cfc3, roughness: 0.82, metalness: 0.05 });
	const redCarpetMat = new three.MeshStandardMaterial({ color: 0xc85525, roughness: 0.78, metalness: 0.06 });
	const trunkMat = new three.MeshStandardMaterial({ color: 0x6b4c35, roughness: 0.9 });
	const leafMat = new three.MeshStandardMaterial({ color: 0x3b8a57, roughness: 0.82 });
	const planterMat = new three.MeshStandardMaterial({ color: 0xd5cfc3, roughness: 0.85 });
	const poleMat = new three.MeshStandardMaterial({ color: 0x2c364b, roughness: 0.5, metalness: 0.55 });
	const bulbMat = new three.MeshStandardMaterial({
		color: 0xfff3c4,
		emissive: 0xffd27d,
		emissiveIntensity: 0.35,
		roughness: 0.3
	});

	const groundMesh = new three.Mesh(new three.PlaneGeometry(72 * MAP_SCALE, 72 * MAP_SCALE), groundMat);
	groundMesh.rotation.x = -Math.PI / 2;
	groundMesh.position.y = -0.04;
	group.add(groundMesh);

	const plazaMesh = new three.Mesh(new three.BoxGeometry(38 * MAP_SCALE, 0.14, 38 * MAP_SCALE), plazaMat);
	plazaMesh.position.y = -0.07;
	group.add(plazaMesh);

	const borderTrim = new three.Mesh(
		new three.BoxGeometry(38.5 * MAP_SCALE, 0.1, 38.5 * MAP_SCALE),
		trimMat
	);
	borderTrim.position.y = -0.09;
	group.add(borderTrim);

	// Inner courtyard paving pad inside U-shaped A10
	const courtyardPad = new three.Mesh(
		new three.BoxGeometry(6.2 * MAP_SCALE, 0.03, 14.5 * MAP_SCALE),
		walkwayMat
	);
	courtyardPad.position.set(0.1 * MAP_SCALE, 0.005, -2.5 * MAP_SCALE);
	group.add(courtyardPad);

	// Front ceremonial walkway leading up to Pintu Utama A10
	const frontPath = new three.Mesh(
		new three.BoxGeometry(5.2 * MAP_SCALE, 0.03, 8.2 * MAP_SCALE),
		walkwayMat
	);
	frontPath.position.set(0.4 * MAP_SCALE, 0.004, 14.0 * MAP_SCALE);
	group.add(frontPath);

	const entryAccent = new three.Mesh(
		new three.BoxGeometry(2.6 * MAP_SCALE, 0.034, 7.6 * MAP_SCALE),
		redCarpetMat
	);
	entryAccent.position.set(0.4 * MAP_SCALE, 0.008, 13.8 * MAP_SCALE);
	group.add(entryAccent);

	const gridHelper = new three.GridHelper(38 * MAP_SCALE, 56, 0x9e9689, 0x9e9689);
	gridHelper.position.y = 0.012;
	const gridMaterials = Array.isArray(gridHelper.material)
		? gridHelper.material
		: [gridHelper.material];
	for (const m of gridMaterials) {
		m.transparent = true;
		m.opacity = 0.16;
	}
	group.add(gridHelper);

	// Stylized low-poly trees around outer perimeter (outside walkable main paths)
	const treeCoords: readonly [number, number, number][] = [
		[-16.4 * MAP_SCALE, -16.4 * MAP_SCALE, 1.15],
		[-16.4 * MAP_SCALE, -8.5 * MAP_SCALE, 1.0],
		[-16.4 * MAP_SCALE, 8.5 * MAP_SCALE, 1.05],
		[-16.4 * MAP_SCALE, 16.4 * MAP_SCALE, 1.18],
		[16.4 * MAP_SCALE, -16.4 * MAP_SCALE, 1.14],
		[16.4 * MAP_SCALE, -8.5 * MAP_SCALE, 1.02],
		[16.4 * MAP_SCALE, 8.5 * MAP_SCALE, 1.04],
		[16.4 * MAP_SCALE, 16.4 * MAP_SCALE, 1.2],
		[-8.5 * MAP_SCALE, -16.6 * MAP_SCALE, 1.05],
		[8.5 * MAP_SCALE, -16.6 * MAP_SCALE, 1.05],
		[-9.5 * MAP_SCALE, 16.6 * MAP_SCALE, 1.06],
		[9.5 * MAP_SCALE, 16.6 * MAP_SCALE, 1.06]
	];

	const planterGeo = new three.BoxGeometry(1.45, 0.28, 1.45);
	const trunkGeo = new three.CylinderGeometry(0.16, 0.22, 1.25, 7);
	const canopyLowGeo = new three.DodecahedronGeometry(0.95, 0);
	const canopyTopGeo = new three.DodecahedronGeometry(0.68, 0);

	for (const [tx, tz, scale] of treeCoords) {
		const tree = new three.Group();
		tree.position.set(tx, 0, tz);
		tree.scale.setScalar(scale);

		const planter = new three.Mesh(planterGeo, planterMat);
		planter.position.y = 0.14;
		tree.add(planter);

		const trunk = new three.Mesh(trunkGeo, trunkMat);
		trunk.position.y = 0.85;
		tree.add(trunk);

		const c1 = new three.Mesh(canopyLowGeo, leafMat);
		c1.position.y = 1.95;
		tree.add(c1);

		const c2 = new three.Mesh(canopyTopGeo, leafMat);
		c2.position.set(0.18, 2.55, -0.1);
		tree.add(c2);

		group.add(tree);
	}

	// Lamp posts framing the front plaza and north entrance
	const lampCoords: readonly [number, number][] = [
		[-3.4 * MAP_SCALE, 15.2 * MAP_SCALE],
		[4.2 * MAP_SCALE, 15.2 * MAP_SCALE],
		[-14.8 * MAP_SCALE, 0.0],
		[14.8 * MAP_SCALE, 0.0],
		[-4.2 * MAP_SCALE, -14.8 * MAP_SCALE],
		[4.6 * MAP_SCALE, -14.8 * MAP_SCALE]
	];

	const baseGeo = new three.CylinderGeometry(0.16, 0.22, 0.2, 8);
	const poleGeo = new three.CylinderGeometry(0.06, 0.08, 2.6, 8);
	const bulbGeo = new three.SphereGeometry(0.17, 10, 10);

	for (const [lx, lz] of lampCoords) {
		const lamp = new three.Group();
		lamp.position.set(lx, 0, lz);

		const base = new three.Mesh(baseGeo, poleMat);
		base.position.y = 0.1;
		lamp.add(base);

		const pole = new three.Mesh(poleGeo, poleMat);
		pole.position.y = 1.4;
		lamp.add(pole);

		const bulb = new three.Mesh(bulbGeo, bulbMat);
		bulb.position.y = 2.8;
		lamp.add(bulb);

		group.add(lamp);
	}

	function updateTheme(theme: 'light' | 'dark'): void {
		if (theme === 'dark') {
			groundMat.color.setHex(0x13201b);
			plazaMat.color.setHex(0x192336);
			trimMat.color.setHex(0x24314a);
			walkwayMat.color.setHex(0x212f49);
			redCarpetMat.color.setHex(0xd95f2b);
			leafMat.color.setHex(0x256846);
			planterMat.color.setHex(0x293752);
			bulbMat.emissiveIntensity = 1.4;
			for (const m of gridMaterials) m.opacity = 0.14;
		} else {
			groundMat.color.setHex(0xd8e1cc);
			plazaMat.color.setHex(0xede8dc);
			trimMat.color.setHex(0xcbc4b6);
			walkwayMat.color.setHex(0xdfd8c9);
			redCarpetMat.color.setHex(0xc85525);
			leafMat.color.setHex(0x3b8a57);
			planterMat.color.setHex(0xd5cfc3);
			bulbMat.emissiveIntensity = 0.35;
			for (const m of gridMaterials) m.opacity = 0.18;
		}
	}

	return {
		group,
		updateTheme,
		dispose: () => {
			disposeHierarchy(group);
			gridHelper.dispose();
		}
	};
}

export function createZoneBeacon(three: ThreeModule, zone: CampusZone): ZoneBeaconHandle {
	const group = new three.Group();
	group.position.set(zone.position.x, 0, zone.position.z);

	const baseColor = new three.Color(zone.color);
	const doneColor = new three.Color('#137547');

	const ringMat = new three.MeshBasicMaterial({
		color: baseColor,
		transparent: true,
		opacity: 0.72,
		side: three.DoubleSide
	});
	const pulseMat = new three.MeshBasicMaterial({
		color: baseColor,
		transparent: true,
		opacity: 0.36,
		side: three.DoubleSide
	});
	const beamMat = new three.MeshBasicMaterial({
		color: baseColor,
		transparent: true,
		opacity: 0.14,
		depthWrite: false
	});
	const diamondMat = new three.MeshStandardMaterial({
		color: baseColor,
		emissive: baseColor,
		emissiveIntensity: 0.45,
		roughness: 0.25,
		metalness: 0.3
	});

	const ringMesh = new three.Mesh(new three.RingGeometry(0.95, 1.25, 32), ringMat);
	ringMesh.rotation.x = -Math.PI / 2;
	ringMesh.position.y = 0.03;
	group.add(ringMesh);

	const pulseMesh = new three.Mesh(new three.RingGeometry(1.3, 1.48, 32), pulseMat);
	pulseMesh.rotation.x = -Math.PI / 2;
	pulseMesh.position.y = 0.025;
	group.add(pulseMesh);

	const beamMesh = new three.Mesh(new three.CylinderGeometry(0.18, 0.85, 2.4, 16, 1, true), beamMat);
	beamMesh.position.y = 1.2;
	group.add(beamMesh);

	const diamondMesh = new three.Mesh(new three.OctahedronGeometry(0.32, 0), diamondMat);
	diamondMesh.position.y = 1.45;
	group.add(diamondMesh);

	let discovered = false;
	let highlighted = false;

	function applyColor(): void {
		const activeCol = discovered ? doneColor : baseColor;
		ringMat.color.copy(activeCol);
		pulseMat.color.copy(activeCol);
		beamMat.color.copy(activeCol);
		diamondMat.color.copy(activeCol);
		diamondMat.emissive.copy(activeCol);
		diamondMat.emissiveIntensity = highlighted ? 0.9 : 0.45;
		beamMat.opacity = highlighted ? 0.24 : 0.13;
	}

	return {
		group,
		setDiscovered(done: boolean) {
			discovered = done;
			applyColor();
		},
		setHighlighted(active: boolean) {
			highlighted = active;
			applyColor();
		},
		update(elapsedSec: number) {
			const wave = (elapsedSec * 0.9) % 1;
			const pulseScale = 0.95 + wave * 0.45;
			pulseMesh.scale.setScalar(pulseScale);
			pulseMat.opacity = (1 - wave) * (highlighted ? 0.55 : 0.34);

			diamondMesh.rotation.y = elapsedSec * 1.45;
			diamondMesh.position.y = 1.45 + Math.sin(elapsedSec * 2.4) * 0.16;
		},
		dispose() {
			disposeHierarchy(group);
		}
	};
}

export function createTokenProp(three: ThreeModule, token: CollectibleToken): TokenPropHandle {
	const group = new three.Group();
	group.position.set(token.position.x, 0, token.position.z);

	const haloMat = new three.MeshBasicMaterial({
		color: 0xf59e0b,
		transparent: true,
		opacity: 0.48,
		side: three.DoubleSide
	});
	const crystalMat = new three.MeshStandardMaterial({
		color: 0xfbbf24,
		emissive: 0xd97706,
		emissiveIntensity: 0.55,
		roughness: 0.18,
		metalness: 0.55
	});

	const halo = new three.Mesh(new three.RingGeometry(0.28, 0.44, 24), haloMat);
	halo.rotation.x = -Math.PI / 2;
	halo.position.y = 0.03;
	group.add(halo);

	const crystal = new three.Mesh(new three.OctahedronGeometry(0.3, 0), crystalMat);
	crystal.scale.set(0.85, 1.25, 0.85);
	crystal.position.y = 0.82;
	group.add(crystal);

	const phase = (token.position.x * 0.37 + token.position.z * 0.61) % (Math.PI * 2);

	return {
		group,
		setCollected(collected: boolean) {
			group.visible = !collected;
		},
		update(elapsedSec: number) {
			if (!group.visible) return;
			crystal.rotation.y = elapsedSec * 2.1 + phase;
			crystal.position.y = 0.82 + Math.sin(elapsedSec * 3.1 + phase) * 0.14;
			const s = 0.92 + Math.sin(elapsedSec * 3.1 + phase) * 0.1;
			halo.scale.setScalar(s);
		},
		dispose() {
			disposeHierarchy(group);
		}
	};
}

export function createClickTargetMarker(three: ThreeModule): ClickTargetMarkerHandle {
	const group = new three.Group();
	group.visible = false;

	const mat = new three.MeshBasicMaterial({
		color: 0x173f8a,
		transparent: true,
		opacity: 0.85,
		side: three.DoubleSide
	});
	const ring = new three.Mesh(new three.RingGeometry(0.26, 0.42, 28), mat);
	ring.rotation.x = -Math.PI / 2;
	ring.position.y = 0.035;
	group.add(ring);

	let age = 0;

	return {
		group,
		trigger(x: number, z: number) {
			group.position.set(x, 0, z);
			group.visible = true;
			age = 0;
			ring.scale.setScalar(0.75);
			mat.opacity = 0.88;
		},
		hide() {
			group.visible = false;
		},
		update(dtSec: number) {
			if (!group.visible) return;
			age += dtSec;
			const loop = age % 0.85;
			const t = loop / 0.85;
			ring.scale.setScalar(0.65 + t * 0.85);
			mat.opacity = (1 - t) * 0.85;
		},
		dispose() {
			disposeHierarchy(group);
		}
	};
}

export function createChibiActor(three: ThreeModule, height: number): ChibiActorHandle {
	const root = new three.Group();

	const shadowTex = createRadialShadowTexture(three);
	const shadowMat = new three.MeshBasicMaterial({
		map: shadowTex,
		transparent: true,
		depthWrite: false
	});
	const shadowMesh = new three.Mesh(new three.PlaneGeometry(height * 0.62, height * 0.62), shadowMat);
	shadowMesh.rotation.x = -Math.PI / 2;
	shadowMesh.position.y = 0.03;
	root.add(shadowMesh);

	const spritePivot = new three.Group();
	root.add(spritePivot);

	const planeW = height * (512 / 768);
	const geometry = new three.PlaneGeometry(planeW, height);
	geometry.translate(0, height / 2, 0);

	const material = new three.MeshBasicMaterial({
		transparent: true,
		alphaTest: 0.12,
		side: three.DoubleSide
	});

	const spriteMesh = new three.Mesh(geometry, material);
	spritePivot.add(spriteMesh);

	let textures: AvatarTextureSet | null = null;
	let walkPhase = 0;

	return {
		root,
		setTextures(set: AvatarTextureSet) {
			textures = set;
			material.map = set.front;
			material.needsUpdate = true;
		},
		updateVisual(dtSec: number, params: ChibiActorVisualParams) {
			const { cameraAzimuth, yaw, speedRatio, jumpY, isMoving, reducedMotion } = params;

			// Cylindrical billboard facing camera azimuth
			spritePivot.rotation.y = cameraAzimuth;

			// Directional texture swap & flip
			if (textures) {
				const { angle, flipX } = pickDirectionalView(yaw, cameraAzimuth);
				const nextMap = textures[angle];
				if (material.map !== nextMap) {
					material.map = nextMap;
					material.needsUpdate = true;
				}
				spriteMesh.scale.x = flipX ? -1 : 1;
			}

			// Walk hop + gentle sway or idle breathe
			if (reducedMotion) {
				spritePivot.position.y = jumpY;
				spriteMesh.rotation.z = 0;
			} else if (isMoving && jumpY <= 0.01) {
				walkPhase += dtSec * (9.5 + speedRatio * 4.0);
				const hop = Math.abs(Math.sin(walkPhase)) * 0.11;
				const tilt = Math.sin(walkPhase) * 0.05;
				spritePivot.position.y = jumpY + hop;
				spriteMesh.rotation.z = tilt;
			} else {
				walkPhase += dtSec * 2.4;
				const breathe = Math.sin(walkPhase) * 0.02;
				spritePivot.position.y = jumpY + breathe;
				spriteMesh.rotation.z = 0;
			}

			// Shadow shrinks subtly when jumping
			const shadowScale = Math.max(0.45, 1 - jumpY * 0.28);
			shadowMesh.scale.setScalar(shadowScale);
			shadowMat.opacity = Math.max(0.35, 1 - jumpY * 0.35);
		},
		dispose() {
			shadowTex.dispose();
			disposeHierarchy(root);
		}
	};
}

interface DustParticle {
	mesh: THREE.Mesh;
	mat: THREE.MeshBasicMaterial;
	vx: number;
	vy: number;
	vz: number;
	age: number;
	life: number;
	active: boolean;
}

export function createDustPool(three: ThreeModule, count = 14): DustPoolHandle {
	const group = new three.Group();
	const geo = new three.SphereGeometry(0.11, 7, 7);
	const pool: DustParticle[] = [];

	for (let i = 0; i < count; i += 1) {
		const mat = new three.MeshBasicMaterial({
			color: 0xe6e1d6,
			transparent: true,
			opacity: 0,
			depthWrite: false
		});
		const mesh = new three.Mesh(geo, mat);
		mesh.visible = false;
		group.add(mesh);
		pool.push({ mesh, mat, vx: 0, vy: 0, vz: 0, age: 0, life: 0.45, active: false });
	}

	let cursor = 0;

	return {
		group,
		spawn(x: number, z: number, n = 1) {
			for (let k = 0; k < n; k += 1) {
				const p = pool[cursor];
				cursor = (cursor + 1) % pool.length;
				const angle = Math.random() * Math.PI * 2;
				const spread = 0.14 + Math.random() * 0.16;
				p.mesh.position.set(x + Math.cos(angle) * spread, 0.1, z + Math.sin(angle) * spread);
				p.mesh.scale.setScalar(0.65 + Math.random() * 0.45);
				p.vx = Math.cos(angle) * 0.45;
				p.vy = 0.65 + Math.random() * 0.45;
				p.vz = Math.sin(angle) * 0.45;
				p.age = 0;
				p.life = 0.38 + Math.random() * 0.16;
				p.active = true;
				p.mesh.visible = true;
				p.mat.opacity = 0.55;
			}
		},
		update(dtSec: number) {
			for (const p of pool) {
				if (!p.active) continue;
				p.age += dtSec;
				if (p.age >= p.life) {
					p.active = false;
					p.mesh.visible = false;
					continue;
				}
				const t = p.age / p.life;
				p.mesh.position.x += p.vx * dtSec;
				p.mesh.position.y += p.vy * dtSec;
				p.mesh.position.z += p.vz * dtSec;
				p.mesh.scale.setScalar((1 - t * 0.4) * 0.9);
				p.mat.opacity = (1 - t) * 0.52;
			}
		},
		dispose() {
			geo.dispose();
			for (const p of pool) p.mat.dispose();
		}
	};
}
