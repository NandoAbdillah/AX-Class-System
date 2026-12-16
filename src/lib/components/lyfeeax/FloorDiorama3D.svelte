<script lang="ts">
	/**
	 * Interactive 3D per-floor cutaway diorama of Gedung A10 Teknik Informatika UNESA.
	 *
	 * Renders the authentic C-shaped footprint from Denah A10 with real doorway gaps,
	 * room-specific low-poly furniture, live Neon PostgreSQL room statuses, checked-in
	 * chibi occupant sprites, and a user-controlled walkable chibi avatar.
	 */
	import { onMount, untrack } from 'svelte';
	import type * as THREE from 'three';
	import {
		A10_SPEC_BY_CODE,
		BUILDING_FOOTPRINT,
		canMoveBetween,
		findRoomAtPosition,
		getDefaultSpawnPoint,
		getFloorRoomsSpec,
		getRoomDoorWaypoints,
		isWalkablePoint,
		type A10RoomSpec,
		type FloorKey
	} from '#lib/studio/data/a10FloorPlans.ts';
	import { buildRoomInterior } from '#lib/campus3d/roomFurnitureBuilder.ts';
	import { renderAvatarCanvas } from '#lib/studio/components/avatar/exporters.ts';
	import { DEFAULT_AVATAR } from '#lib/studio/stores/studio.svelte.ts';
	import type { AvatarConfig } from '#lib/studio/types.ts';

	export interface Occupant {
		id_kehadiran: number;
		id_pengguna: number;
		nama_lengkap: string;
		peran: string;
		status_pesan: string;
		avatar_config?: Record<string, unknown> | null;
	}

	export interface TwinRoom {
		id_ruang: number;
		kode_ruang: string;
		nama_ruang: string;
		lantai: number;
		kapasitas: number;
		fasilitas: string[];
		tipe_ruang: string;
		ramah_difabel: boolean;
		tarif_sewa: number;
		posisi_x: number;
		keterangan_khusus?: string;
		status_ruang: 'kosong' | 'dipakai';
		avg_rating: number;
		jumlah_ulasan: number;
		occupants: Occupant[];
	}

	export type CameraMode = 'overview' | 'follow' | 'room';

	interface ProjectedRoomPin {
		kode: string;
		nama: string;
		status: 'kosong' | 'dipakai';
		ramahDifabel: boolean;
		occupantCount: number;
		x: number;
		y: number;
		visible: boolean;
		roomId: number | null;
	}

	interface ProjectedBubblePin {
		id: string;
		name: string;
		message: string;
		isSelf: boolean;
		x: number;
		y: number;
		visible: boolean;
	}

	interface Props {
		rooms: TwinRoom[];
		activeFloor?: FloorKey;
		selectedRoomId?: number | null;
		accessibilityMode?: boolean;
		avatarConfig?: Partial<AvatarConfig> | Record<string, unknown> | null;
		cameraMode?: CameraMode;
		compact?: boolean;
		heroMode?: boolean;
		insetRightPx?: number;
		onselectroom?: (room: TwinRoom) => void;
		onavatarroomchange?: (room: TwinRoom | null) => void;
		onfloorchange?: (floor: FloorKey) => void;
	}

	let {
		rooms = [],
		activeFloor = '1',
		selectedRoomId = null,
		accessibilityMode = false,
		avatarConfig = null,
		cameraMode = 'overview',
		compact = false,
		heroMode = false,
		insetRightPx = 0,
		onselectroom,
		onavatarroomchange,
		onfloorchange
	}: Props = $props();

	let containerEl = $state<HTMLDivElement>();
	let canvasEl = $state<HTMLCanvasElement>();
	let roomPins = $state<ProjectedRoomPin[]>([]);
	let bubblePins = $state<ProjectedBubblePin[]>([]);
	let stairPins = $state<Array<{ id: 'north' | 'south'; label: string; x: number; y: number; visible: boolean }>>([]);
	let nearStair = $state<'north' | 'south' | null>(null);
	let hoveredRoomCode = $state<string | null>(null);
	let webglReady = $state(false);
	let webglError = $state('');
	let currentAvatarRoomCode = $state<string | null>(null);
	let activeCamMode = $state<CameraMode>('overview');

	// Non-reactive Three.js references avoid scheduling Svelte re-renders on animation frames.
	let three: typeof import('three') | null = null;
	let renderer: THREE.WebGLRenderer | null = null;
	let scene: THREE.Scene | null = null;
	let camera: THREE.PerspectiveCamera | null = null;
	let floorGroup: THREE.Group | null = null;
	let occupantGroup: THREE.Group | null = null;
	let walkPlane: THREE.Mesh | null = null;
	let roomFloorMeshes = new Map<string, THREE.Mesh>();
	let stairMeshes: THREE.Mesh[] = [];
	let pendingStairSpawn: 'north' | 'south' | null = null;
	let lastBuiltFloor: FloorKey | null = null;
	let playerSprite: THREE.Sprite | null = null;
	let playerShadow: THREE.Mesh | null = null;
	let playerBeacon: THREE.Mesh | null = null;
	let playerTexture: THREE.CanvasTexture | null = null;
	let brickTexture: THREE.CanvasTexture | null = null;
	let a11yGroup: THREE.Group | null = null;

	let hemiLight: THREE.HemisphereLight | null = null;
	let sunLight: THREE.DirectionalLight | null = null;
	let fillLight: THREE.DirectionalLight | null = null;
	let roomWarmLights: THREE.PointLight[] = [];

	let raycaster: THREE.Raycaster | null = null;
	let pointerVec: THREE.Vector2 | null = null;
	let projVec: THREE.Vector3 | null = null;

	let resizeObs: ResizeObserver | null = null;
	let themeObs: MutationObserver | null = null;
	let rafId = 0;
	let disposed = false;
	let viewW = 1;
	let viewH = 1;
	let lastTime = 0;
	let reducedMotion = false;

	// Camera spherical state
	let dragging = false;
	let pointerMoved = false;
	let downX = 0;
	let downY = 0;
	let lastX = 0;
	let lastY = 0;
	let targetAzimuth = 0.62;
	let currentAzimuth = 0.62;
	let targetPolar = 0.88;
	let currentPolar = 0.88;
	let targetRadius = 31;
	let currentRadius = 31;
	let targetLook = { x: 0.5, y: 0.4, z: -0.2 };
	let currentLook = { x: 0.5, y: 0.4, z: -0.2 };

	// Avatar movement state (local coordinates within the C-shape floor)
	let avatarPos = { x: 4.0, z: 0.5 };
	let avatarWaypoints: Array<{ x: number; z: number }> = [];
	let walkBobPhase = 0;
	const keysDown = new Set<string>();
	const touchPadDir = { dx: 0, dz: 0 };

	// Keep track of projected coordinates to suppress noisy updates
	let lastAvatarEmitCode: string | null | undefined = undefined;
	const occupantSpriteData: Array<{ id: string; name: string; message: string; x: number; z: number }> = [];

	const mergedAvatar = $derived<AvatarConfig>({
		...DEFAULT_AVATAR,
		...(avatarConfig && typeof avatarConfig === 'object' ? (avatarConfig as Partial<AvatarConfig>) : {}),
		viewAngle: 'front'
	});

	const roomsByCode = $derived(new Map(rooms.map((r) => [r.kode_ruang, r])));

	$effect(() => {
		activeCamMode = cameraMode;
	});

	$effect(() => {
		const ready = webglReady;
		const floor = activeFloor;
		if (!ready || !three || !scene) return;
		if (lastBuiltFloor === floor) return;
		lastBuiltFloor = floor;

		untrack(() => {
			const stairSpawn = pendingStairSpawn;
			pendingStairSpawn = null;
			const spawn =
				stairSpawn === 'north'
					? { x: BUILDING_FOOTPRINT.northStair.x, z: -6.4 }
					: stairSpawn === 'south'
						? { x: BUILDING_FOOTPRINT.southStair.x, z: BUILDING_FOOTPRINT.southStair.z }
						: getDefaultSpawnPoint(floor);
			avatarPos = { ...spawn };
			avatarWaypoints = [];
			lastAvatarEmitCode = undefined;
			currentAvatarRoomCode = null;
			if (!stairSpawn) activeCamMode = 'overview';
			rebuildFloor(floor);
			rebuildOccupants();
			if (!stairSpawn) applyCameraPreset('overview', floor);
		});
	});

	$effect(() => {
		const ready = webglReady;
		const sel = selectedRoomId;
		const a11y = accessibilityMode;
		const rList = rooms;
		if (!ready || !three || !scene) return;
		void sel;
		void a11y;
		void rList;
		updateRoomHighlights();
		rebuildOccupants();
	});

	$effect(() => {
		const cfg = mergedAvatar;
		void refreshPlayerSprite(cfg);
	});

	function docTheme(): 'light' | 'dark' {
		if (typeof document === 'undefined') return 'light';
		return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
	}

	function paletteForTheme(theme: 'light' | 'dark') {
		if (theme === 'dark') {
			return {
				slab: 0x263246,
				slabEdge: 0x151d2e,
				corridor: 0x334157,
				courtyard: 0x1d2738,
				courtyardGrass: 0x2d6245,
				wallOuter: 0x9e472c,
				wallCut: 0xdfd3c0,
				wallTrim: 0xe6c79c,
				wood: 0xb67d4c,
				deskTop: 0xf1f5f9,
				fabric: 0x3b82f6,
				screenGlow: 0x60a5fa,
				openFloor: 0x3e4d62,
				busyFloor: 0x734622,
				selectedFloor: 0x2563eb,
				a11yGlow: 0x0ea5e9,
				stair: 0x64748b
			};
		}
		return {
			slab: 0xe6e0d4,
			slabEdge: 0xc2b9a7,
			corridor: 0xf4efe6,
			courtyard: 0xded7c8,
			courtyardGrass: 0xb7d5b2,
			wallOuter: 0xfaf8f5,
			wallCut: 0xeae4d7,
			wallTrim: 0xc8c0b0,
			wood: 0xb88655,
			deskTop: 0xffffff,
			fabric: 0x1d4ed8,
			screenGlow: 0x0ea5e9,
			openFloor: 0xd6efe3,
			busyFloor: 0xfde6c4,
			selectedFloor: 0xc7d9fc,
			a11yGlow: 0x0ea5e9,
			stair: 0xcbd5e1
		};
	}

	onMount(() => {
		disposed = false;
		reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
		void initScene();

		themeObs = new MutationObserver(() => {
			if (!three || !scene) return;
			applyThemeLights(docTheme());
			rebuildFloor(activeFloor);
		});
		themeObs.observe(document.documentElement, {
			attributes: true,
			attributeFilter: ['data-theme']
		});

		window.addEventListener('keydown', handleKeyDown);
		window.addEventListener('keyup', handleKeyUp);

		return () => {
			disposed = true;
			cancelAnimationFrame(rafId);
			window.removeEventListener('keydown', handleKeyDown);
			window.removeEventListener('keyup', handleKeyUp);
			resizeObs?.disconnect();
			themeObs?.disconnect();
			containerEl?.removeEventListener('wheel', handleWheel);

			if (floorGroup) disposeGroup(floorGroup);
			if (occupantGroup) disposeGroup(occupantGroup);
			playerTexture?.dispose();
			brickTexture?.dispose();
			renderer?.dispose();
			scene?.clear();
			three = null;
			renderer = null;
			scene = null;
			camera = null;
			brickTexture = null;
			roomWarmLights = [];
			lastBuiltFloor = null;
		};
	});

	async function initScene(): Promise<void> {
		if (!canvasEl || !containerEl) return;
		try {
			three = await import('three');
		} catch {
			webglError = 'Pustaka 3D tidak dapat dimuat.';
			return;
		}
		if (disposed || !canvasEl || !containerEl) return;

		const rect = containerEl.getBoundingClientRect();
		viewW = Math.max(1, rect.width);
		viewH = Math.max(1, rect.height);

		try {
			renderer = new three.WebGLRenderer({
				canvas: canvasEl,
				alpha: true,
				antialias: true,
				powerPreference: 'high-performance'
			});
		} catch {
			webglError = 'Browser tidak mendukung tampilan 3D.';
			return;
		}

		renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
		renderer.setClearColor(0x000000, 0);
		renderer.outputColorSpace = three.SRGBColorSpace;
		renderer.shadowMap.enabled = true;
		renderer.shadowMap.type = three.PCFShadowMap;
		renderer.setSize(viewW, viewH, false);

		scene = new three.Scene();
		camera = new three.PerspectiveCamera(heroMode ? 35 : compact ? 36 : 38, viewW / viewH, 0.2, 200);
		updateHeroCameraOffset();

		hemiLight = new three.HemisphereLight(0xf0f6ff, 0x334155, 1.15);
		sunLight = new three.DirectionalLight(0xfffaf0, 1.45);
		sunLight.position.set(18, 30, 22);
		sunLight.castShadow = true;
		sunLight.shadow.mapSize.set(1024, 1024);
		sunLight.shadow.camera.near = 2;
		sunLight.shadow.camera.far = 85;
		sunLight.shadow.camera.left = -20;
		sunLight.shadow.camera.right = 20;
		sunLight.shadow.camera.top = 20;
		sunLight.shadow.camera.bottom = -20;
		fillLight = new three.DirectionalLight(0xf26b30, 0.35);
		fillLight.position.set(-16, 12, -16);
		scene.add(hemiLight, sunLight, fillLight);

		raycaster = new three.Raycaster();
		pointerVec = new three.Vector2();
		projVec = new three.Vector3();

		floorGroup = new three.Group();
		occupantGroup = new three.Group();
		scene.add(floorGroup, occupantGroup);

		// Invisible walk plane covers C-shape bounding box so user can click corridor to walk.
		const wpGeo = new three.PlaneGeometry(26, 30);
		wpGeo.rotateX(-Math.PI / 2);
		walkPlane = new three.Mesh(
			wpGeo,
			new three.MeshBasicMaterial({ visible: false })
		);
		walkPlane.position.set(0, 0.22, 0);
		scene.add(walkPlane);

		// Player walkable chibi sprite + soft contact shadow
		const shadowGeo = new three.CircleGeometry(0.38, 24);
		shadowGeo.rotateX(-Math.PI / 2);
		playerShadow = new three.Mesh(
			shadowGeo,
			new three.MeshBasicMaterial({ color: 0x090d16, transparent: true, opacity: 0.34, depthWrite: false })
		);
		playerShadow.position.set(avatarPos.x, 0.24, avatarPos.z);

		// Glowing architectural waypoint pedestal under active user avatar
		const beaconGeo = new three.RingGeometry(0.46, 0.68, 32);
		beaconGeo.rotateX(-Math.PI / 2);
		playerBeacon = new three.Mesh(
			beaconGeo,
			new three.MeshBasicMaterial({
				color: 0xf59e0b,
				transparent: true,
				opacity: 0.78,
				depthWrite: false
			})
		);
		playerBeacon.position.set(avatarPos.x, 0.248, avatarPos.z);

		const initTex = createPlaceholderTexture();
		playerTexture = initTex;
		const spriteMat = new three.SpriteMaterial({
			map: initTex,
			transparent: true,
			alphaTest: 0.06,
			depthWrite: false
		});
		playerSprite = new three.Sprite(spriteMat);
		playerSprite.scale.set(1.22, 1.83, 1);
		playerSprite.position.set(avatarPos.x, 1.08, avatarPos.z);
		playerSprite.renderOrder = 10;
		scene.add(playerShadow, playerBeacon, playerSprite);

		applyThemeLights(docTheme());
		rebuildFloor(activeFloor);
		rebuildOccupants();
		applyCameraPreset(activeCamMode, activeFloor);
		void refreshPlayerSprite(mergedAvatar);

		resizeObs = new ResizeObserver((entries) => {
			const e = entries[0];
			if (!e || !camera || !renderer) return;
			const { width, height } = e.contentRect;
			if (width < 2 || height < 2) return;
			viewW = width;
			viewH = height;
			camera.aspect = width / height;
			updateHeroCameraOffset();
			renderer.setSize(width, height, false);
		});
		resizeObs.observe(containerEl);
		containerEl.addEventListener('wheel', handleWheel, { passive: false });

		webglReady = true;
		lastTime = performance.now();
		rafId = requestAnimationFrame(tick);
	}

	function createPlaceholderTexture(): THREE.CanvasTexture {
		const c = document.createElement('canvas');
		c.width = 64;
		c.height = 96;
		const ctx = c.getContext('2d');
		if (ctx) {
			ctx.fillStyle = '#173f8a';
			ctx.beginPath();
			ctx.arc(32, 34, 18, 0, Math.PI * 2);
			ctx.fill();
		}
		const tex = new three!.CanvasTexture(c);
		tex.colorSpace = three!.SRGBColorSpace;
		return tex;
	}

	async function refreshPlayerSprite(cfg: AvatarConfig): Promise<void> {
		if (!three || !playerSprite) return;
		try {
			const canvas = await renderAvatarCanvas(cfg, 0.5);
			if (disposed || !three || !playerSprite) return;
			const tex = new three.CanvasTexture(canvas);
			tex.colorSpace = three.SRGBColorSpace;
			tex.needsUpdate = true;
			playerTexture?.dispose();
			playerTexture = tex;
			playerSprite.material.map = tex;
			playerSprite.material.needsUpdate = true;
		} catch {
			// Fallback placeholder remains intact if an offline sprite fails.
		}
	}

	function getBrickTexture(): THREE.CanvasTexture | null {
		if (!three) return null;
		if (brickTexture) return brickTexture;
		const c = document.createElement('canvas');
		c.width = 128;
		c.height = 128;
		const ctx = c.getContext('2d');
		if (ctx) {
			ctx.fillStyle = '#3c251d';
			ctx.fillRect(0, 0, 128, 128);
			const brickH = 14;
			const brickW = 30;
			for (let row = 0; row < 10; row++) {
				const offset = row % 2 === 0 ? 0 : brickW / 2;
				for (let col = -1; col < 6; col++) {
					const shade = ((row * 7 + col * 13) % 4) * 6;
					ctx.fillStyle = `rgb(${150 + shade}, ${66 + Math.floor(shade * 0.6)}, ${42 + Math.floor(shade * 0.4)})`;
					ctx.fillRect(col * (brickW + 2) + offset, row * (brickH + 2), brickW, brickH);
				}
			}
		}
		const tex = new three.CanvasTexture(c);
		tex.wrapS = three.RepeatWrapping;
		tex.wrapT = three.RepeatWrapping;
		tex.repeat.set(5, 2);
		tex.colorSpace = three.SRGBColorSpace;
		brickTexture = tex;
		return tex;
	}

	function updateHeroCameraOffset(): void {
		if (!camera) return;
		if (heroMode && viewW >= 1140) {
			camera.setViewOffset(viewW, viewH, -viewW * 0.165, viewH * 0.03, viewW, viewH);
		} else {
			camera.clearViewOffset();
		}
		camera.updateProjectionMatrix();
	}

	function applyThemeLights(theme: 'light' | 'dark'): void {
		if (!hemiLight || !sunLight || !fillLight) return;
		if (theme === 'dark') {
			hemiLight.color.set(0xb9d7ff);
			hemiLight.groundColor.set(0x1b2436);
			hemiLight.intensity = 1.24;
			sunLight.color.set(0xffe7c2);
			sunLight.intensity = 1.72;
			fillLight.color.set(0xf59e0b);
			fillLight.intensity = 0.72;
		} else {
			hemiLight.color.set(0xffffff);
			hemiLight.groundColor.set(0x64748b);
			hemiLight.intensity = 1.26;
			sunLight.color.set(0xfff9ee);
			sunLight.intensity = 1.56;
			fillLight.color.set(0xc84b15);
			fillLight.intensity = 0.36;
		}
		const warmIntensity = theme === 'dark' ? 3.3 : 1.2;
		for (const pl of roomWarmLights) {
			pl.intensity = warmIntensity;
		}
	}

	function rebuildFloor(floor: FloorKey): void {
		if (!three || !floorGroup) return;
		disposeGroup(floorGroup);
		roomFloorMeshes.clear();
		stairMeshes = [];
		roomWarmLights = [];
		a11yGroup = null;

		const pal = paletteForTheme(docTheme());
		const specs = getFloorRoomsSpec(floor);
		const brickTex = getBrickTexture();

		// Architectural lower masonry plinth & facade gives diorama solid 3D weight
		const plinthMat = brickTex
			? new three.MeshStandardMaterial({ map: brickTex, roughness: 0.78, metalness: 0.06 })
			: new three.MeshStandardMaterial({ color: 0x8f432b, roughness: 0.8 });
		const plinthCapMat = new three.MeshStandardMaterial({ color: pal.slabEdge, roughness: 0.85 });
		const plinthParts: Array<[number, number, number, number]> = [
			[0, -9.5, 24.4, 9.2],
			[7.0, 0.5, 10.4, 11.2],
			[0, 10.0, 24.4, 8.2]
		];
		for (const [cx, cz, w, d] of plinthParts) {
			const plinth = new three.Mesh(new three.BoxGeometry(w, 1.55, d), [
				plinthMat,
				plinthMat,
				plinthCapMat,
				plinthCapMat,
				plinthMat,
				plinthMat
			]);
			plinth.position.set(cx, -1.02, cz);
			plinth.receiveShadow = true;
			plinth.castShadow = true;
			floorGroup.add(plinth);
		}

		// Base C-shaped slab: North Wing, East Spine, South Wing
		const slabMat = new three.MeshStandardMaterial({ color: pal.slab, roughness: 0.85 });
		const edgeMat = new three.MeshStandardMaterial({ color: pal.slabEdge, roughness: 0.9 });

		const parts: Array<[number, number, number, number]> = [
			[0, -9.5, 24.4, 9.2],   // North wing
			[7.0, 0.5, 10.4, 11.2], // East spine
			[0, 10.0, 24.4, 8.2]    // South wing
		];
		for (const [cx, cz, w, d] of parts) {
			const base = new three.Mesh(new three.BoxGeometry(w, 0.44, d), [
				edgeMat, edgeMat, slabMat, edgeMat, edgeMat, edgeMat
			]);
			base.position.set(cx, -0.02, cz);
			base.receiveShadow = true;
			floorGroup.add(base);
		}

		// Corridor floor strips
		const corrMat = new three.MeshStandardMaterial({ color: pal.corridor, roughness: 0.8 });
		const corrParts: Array<[number, number, number, number]> = [
			[0, -6.9, 23.6, 3.6],
			[4.0, 0.5, 3.8, 11.4],
			[0, 7.4, 23.6, 2.6]
		];
		for (const [cx, cz, w, d] of corrParts) {
			const c = new three.Mesh(new three.BoxGeometry(w, 0.04, d), corrMat);
			c.position.set(cx, 0.21, cz);
			c.receiveShadow = true;
			floorGroup.add(c);
		}

		// Warm classroom interior illumination casts cozy amber depth inside cutaway rooms
		const warmIntensity = docTheme() === 'dark' ? 3.3 : 1.2;
		for (const [lx, lz] of [
			[-5.5, -10.5],
			[6.8, -10.0],
			[8.2, 0.5],
			[-4.2, 10.2],
			[6.8, 10.2]
		]) {
			const pl = new three.PointLight(0xffc878, warmIntensity, 20, 1.55);
			pl.position.set(lx, 2.55, lz);
			floorGroup.add(pl);
			roomWarmLights.push(pl);
		}

		// Inner courtyard void plaza on West side so C-shape matches Denah A10
		const yardMat = new three.MeshStandardMaterial({ color: pal.courtyard, roughness: 0.95 });
		const yard = new three.Mesh(new three.BoxGeometry(13.6, 1.72, 10.6), yardMat);
		yard.position.set(-5.0, -1.02, 0.5);
		yard.receiveShadow = true;
		floorGroup.add(yard);

		const lawnMat = new three.MeshStandardMaterial({ color: pal.courtyardGrass, roughness: 0.9 });
		const lawn = new three.Mesh(new three.BoxGeometry(9.6, 0.06, 6.8), lawnMat);
		lawn.position.set(-5.2, -0.12, 0.5);
		floorGroup.add(lawn);

		// Courtyard crossing walkways, benches & QR check-in kiosk at South entrance
		const stonePathMat = new three.MeshStandardMaterial({ color: pal.slabEdge, roughness: 0.86 });
		const pathEW = new three.Mesh(new three.BoxGeometry(10.6, 0.07, 1.25), stonePathMat);
		pathEW.position.set(-4.8, -0.11, 0.5);
		const pathNS = new three.Mesh(new three.BoxGeometry(1.35, 0.07, 7.6), stonePathMat);
		pathNS.position.set(-5.2, -0.11, 0.5);
		floorGroup.add(pathEW, pathNS);

		const benchMat = new three.MeshStandardMaterial({ color: pal.wood, roughness: 0.72 });
		for (const [bx, bz] of [[-7.2, 1.9], [-2.9, -1.2]]) {
			const bench = new three.Mesh(new three.BoxGeometry(1.4, 0.34, 0.48), benchMat);
			bench.position.set(bx, 0.06, bz);
			bench.castShadow = true;
			floorGroup.add(bench);
		}

		// QR Check-in Kiosk plinth beside courtyard entry
		const kioskFrame = new three.Mesh(
			new three.BoxGeometry(0.65, 1.45, 0.32),
			new three.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55 })
		);
		kioskFrame.position.set(-9.4, 0.85, 6.2);
		kioskFrame.castShadow = true;
		const kioskScreen = new three.Mesh(
			new three.BoxGeometry(0.48, 0.62, 0.04),
			new three.MeshStandardMaterial({
				color: 0xf59e0b,
				emissive: 0xf06e2d,
				emissiveIntensity: 0.85,
				roughness: 0.25
			})
		);
		kioskScreen.position.set(-9.4, 1.12, 6.37);
		floorGroup.add(kioskFrame, kioskScreen);

		// Architectural courtyard trees
		const trunkMat = new three.MeshStandardMaterial({ color: 0x6b4f3a });
		const leafMat = new three.MeshStandardMaterial({ color: 0x2f855a });
		for (const [tx, tz] of [[-7.6, -1.2], [-3.2, 2.1], [-8.2, 2.8]]) {
			const trunk = new three.Mesh(new three.CylinderGeometry(0.16, 0.22, 1.5, 8), trunkMat);
			trunk.position.set(tx, 0.6, tz);
			const crown = new three.Mesh(new three.DodecahedronGeometry(0.95, 0), leafMat);
			crown.position.set(tx, 1.62, tz);
			crown.castShadow = true;
			floorGroup.add(trunk, crown);
		}

		// North & South Staircases (TG from Denah A10)
		buildStairwell(floorGroup, BUILDING_FOOTPRINT.northStair.x, BUILDING_FOOTPRINT.northStair.z, pal, 'north');
		buildStairwell(floorGroup, BUILDING_FOOTPRINT.southStair.x, BUILDING_FOOTPRINT.southStair.z, pal, 'south');

		// Outer brick perimeter walls, concrete cornice trim, illuminated window bays & cutaway edge
		const isDark = docTheme() === 'dark';
		const outerWallMat = brickTex
			? new three.MeshStandardMaterial({ map: brickTex, roughness: 0.74 })
			: new three.MeshStandardMaterial({ color: pal.wallOuter, roughness: 0.74 });
		const corniceMat = new three.MeshStandardMaterial({
			color: isDark ? 0xb8aa98 : 0xe6dccc,
			roughness: 0.65
		});
		const windowGlassMat = new three.MeshStandardMaterial({
			color: isDark ? 0xffd089 : 0xbae6fd,
			emissive: isDark ? 0xf59e0b : 0x38bdf8,
			emissiveIntensity: isDark ? 0.85 : 0.25,
			roughness: 0.22
		});
		const lowFrontMat = new three.MeshStandardMaterial({ color: pal.wallCut, roughness: 0.78 });

		addWallSegment(floorGroup, 0, -14.0, 24.0, 0.24, 1.72, outerWallMat);
		addWallSegment(floorGroup, 12.0, 0, 0.24, 28.0, 1.72, outerWallMat);
		addWallSegment(floorGroup, -12.0, -9.5, 0.24, 9.0, 1.52, outerWallMat);
		addWallSegment(floorGroup, -12.0, 10.0, 0.2, 8.0, 1.05, lowFrontMat);
		addWallSegment(floorGroup, 0, 14.0, 24.0, 0.2, 0.88, lowFrontMat);
		// Courtyard inner parapet glass rail
		addWallSegment(floorGroup, 2.0, 0.5, 0.14, 11.0, 0.58, lowFrontMat);

		// Architectural cornice ledge along outer elevations
		const corniceNorth = new three.Mesh(new three.BoxGeometry(24.3, 0.14, 0.34), corniceMat);
		corniceNorth.position.set(0, 1.94, -14.0);
		const corniceEast = new three.Mesh(new three.BoxGeometry(0.34, 0.14, 28.3), corniceMat);
		corniceEast.position.set(12.0, 1.94, 0);
		floorGroup.add(corniceNorth, corniceEast);

		// Warm exterior window bays on the lower brick plinth (gives evening miniature diorama depth)
		for (let wx = -9.5; wx <= 9.5; wx += 3.8) {
			const winN = new three.Mesh(new three.BoxGeometry(1.9, 0.65, 0.08), windowGlassMat);
			winN.position.set(wx, -0.92, -14.11);
			const winS = new three.Mesh(new three.BoxGeometry(1.9, 0.65, 0.08), windowGlassMat);
			winS.position.set(wx, -0.92, 14.11);
			floorGroup.add(winN, winS);
		}
		for (let wz = -11.0; wz <= 11.0; wz += 4.4) {
			const winE = new three.Mesh(new three.BoxGeometry(0.08, 0.65, 2.1), windowGlassMat);
			winE.position.set(12.21, -0.92, wz);
			floorGroup.add(winE);
		}

		// Build every room on this floor with clickable slab, cutaway walls, doorway & furniture
		for (const spec of specs) {
			buildRoomModule(floorGroup, spec, pal);
		}

		// Accessibility wheelchair corridor highlight path
		a11yGroup = buildA11yCorridorGuide(pal.a11yGlow);
		a11yGroup.visible = accessibilityMode;
		floorGroup.add(a11yGroup);

		updateRoomHighlights();
	}

	function buildStairwell(
		parent: THREE.Group,
		cx: number,
		cz: number,
		pal: ReturnType<typeof paletteForTheme>,
		stairId: 'north' | 'south'
	): void {
		if (!three) return;
		const padMat = new three.MeshStandardMaterial({
			color: 0xb54010,
			roughness: 0.7,
			transparent: true,
			opacity: 0.28
		});
		const pad = new three.Mesh(new three.BoxGeometry(2.8, 0.04, 2.8), padMat);
		pad.position.set(cx, 0.22, cz);
		pad.userData = { stairId };
		parent.add(pad);
		stairMeshes.push(pad);

		const mat = new three.MeshStandardMaterial({ color: pal.stair, roughness: 0.8 });
		for (let i = 0; i < 6; i++) {
			const step = new three.Mesh(new three.BoxGeometry(2.4, 0.14, 0.36), mat);
			step.position.set(cx, 0.26 + i * 0.14, cz - 0.9 + i * 0.36);
			step.receiveShadow = true;
			step.userData = { stairId };
			parent.add(step);
			stairMeshes.push(step);
		}
	}

	function buildA11yCorridorGuide(glowHex: number): THREE.Group {
		const grp = new three!.Group();
		if (!three) return grp;
		const mat = new three.MeshBasicMaterial({
			color: glowHex,
			transparent: true,
			opacity: 0.72
		});
		const segments: Array<[number, number, number, number]> = [
			[0, -6.9, 21.0, 0.32],
			[4.0, 0.5, 0.32, 14.5],
			[0, 7.4, 21.0, 0.32]
		];
		for (const [cx, cz, w, d] of segments) {
			const strip = new three.Mesh(new three.BoxGeometry(w, 0.05, d), mat);
			strip.position.set(cx, 0.24, cz);
			grp.add(strip);
		}
		return grp;
	}

	function addWallSegment(
		parent: THREE.Group,
		x: number,
		z: number,
		w: number,
		d: number,
		h: number,
		mat: THREE.Material
	): void {
		if (!three) return;
		const m = new three.Mesh(new three.BoxGeometry(w, h, d), mat);
		m.position.set(x, 0.2 + h / 2, z);
		m.castShadow = true;
		m.receiveShadow = true;
		parent.add(m);
	}

	function buildRoomModule(
		parent: THREE.Group,
		spec: A10RoomSpec,
		pal: ReturnType<typeof paletteForTheme>
	): void {
		if (!three) return;
		const { x, z, w, d } = spec.bounds;

		// Interactive room floor tile
		const tileGeo = new three.BoxGeometry(w - 0.16, 0.08, d - 0.16);
		const tileMat = new three.MeshStandardMaterial({
			color: pal.openFloor,
			roughness: 0.72
		});
		const tile = new three.Mesh(tileGeo, tileMat);
		tile.position.set(x, 0.22, z);
		tile.receiveShadow = true;
		tile.userData = { roomCode: spec.kode_ruang };
		parent.add(tile);
		roomFloorMeshes.set(spec.kode_ruang, tile);

		// Partition walls facing corridor with an actual doorway opening
		const wallMat = new three.MeshStandardMaterial({ color: pal.wallCut, roughness: 0.78 });
		const wallH = spec.furniture === 'auditorium' ? 1.55 : 1.18;
		const doorGap = spec.furniture === 'auditorium' ? 2.2 : 1.55;

		// Left/right dividers between neighboring rooms (skip solid full wall if door is on that side)
		if (spec.door.side !== 'w') {
			addWallSegment(parent, x - w / 2, z, 0.12, d, wallH * 0.9, wallMat);
		}
		if (spec.door.side !== 'e') {
			addWallSegment(parent, x + w / 2, z, 0.12, d, wallH * 0.9, wallMat);
		}

		if (spec.door.side === 's') {
			const leftSpan = Math.max(0.2, spec.door.x - doorGap / 2 - (x - w / 2));
			const rightSpan = Math.max(0.2, x + w / 2 - (spec.door.x + doorGap / 2));
			if (leftSpan > 0.25) {
				addWallSegment(parent, x - w / 2 + leftSpan / 2, z + d / 2, leftSpan, 0.12, wallH, wallMat);
			}
			if (rightSpan > 0.25) {
				addWallSegment(parent, x + w / 2 - rightSpan / 2, z + d / 2, rightSpan, 0.12, wallH, wallMat);
			}
		} else if (spec.door.side === 'n') {
			const leftSpan = Math.max(0.2, spec.door.x - doorGap / 2 - (x - w / 2));
			const rightSpan = Math.max(0.2, x + w / 2 - (spec.door.x + doorGap / 2));
			if (leftSpan > 0.25) {
				addWallSegment(parent, x - w / 2 + leftSpan / 2, z - d / 2, leftSpan, 0.12, wallH, wallMat);
			}
			if (rightSpan > 0.25) {
				addWallSegment(parent, x + w / 2 - rightSpan / 2, z - d / 2, rightSpan, 0.12, wallH, wallMat);
			}
		} else if (spec.door.side === 'w') {
			const topSpan = Math.max(0.2, spec.door.z - doorGap / 2 - (z - d / 2));
			const botSpan = Math.max(0.2, z + d / 2 - (spec.door.z + doorGap / 2));
			if (topSpan > 0.25) {
				addWallSegment(parent, x - w / 2, z - d / 2 + topSpan / 2, 0.12, topSpan, wallH, wallMat);
			}
			if (botSpan > 0.25) {
				addWallSegment(parent, x - w / 2, z + d / 2 - botSpan / 2, 0.12, botSpan, wallH, wallMat);
			}
		} else if (spec.door.side === 'e') {
			const topSpan = Math.max(0.2, spec.door.z - doorGap / 2 - (z - d / 2));
			const botSpan = Math.max(0.2, z + d / 2 - (spec.door.z + doorGap / 2));
			if (topSpan > 0.25) {
				addWallSegment(parent, x + w / 2, z - d / 2 + topSpan / 2, 0.12, topSpan, wallH, wallMat);
			}
			if (botSpan > 0.25) {
				addWallSegment(parent, x + w / 2, z + d / 2 - botSpan / 2, 0.12, botSpan, wallH, wallMat);
			}
		}

		buildRoomInterior(three, parent, spec, pal, roomsByCode.get(spec.kode_ruang)?.fasilitas);
	}

	function updateRoomHighlights(): void {
		if (!three) return;
		const pal = paletteForTheme(docTheme());
		if (a11yGroup) a11yGroup.visible = accessibilityMode;

		for (const [kode, mesh] of roomFloorMeshes.entries()) {
			const dbRoom = roomsByCode.get(kode);
			const spec = A10_SPEC_BY_CODE.get(kode);
			const isSelected = Boolean(dbRoom && selectedRoomId === dbRoom.id_ruang);
			const isBusy = dbRoom?.status_ruang === 'dipakai';
			const isA11y = accessibilityMode && (dbRoom?.ramah_difabel ?? spec?.ramah_difabel);

			const mat = mesh.material as THREE.MeshStandardMaterial;
			if (isSelected) {
				mat.color.setHex(pal.selectedFloor);
				mat.emissive.setHex(0xb54010);
				mat.emissiveIntensity = 0.22;
			} else if (isA11y) {
				mat.color.setHex(pal.a11yGlow);
				mat.emissive.setHex(pal.a11yGlow);
				mat.emissiveIntensity = 0.16;
			} else if (isBusy) {
				mat.color.setHex(pal.busyFloor);
				mat.emissive.setHex(0x000000);
				mat.emissiveIntensity = 0;
			} else {
				mat.color.setHex(pal.openFloor);
				mat.emissive.setHex(0x000000);
				mat.emissiveIntensity = 0;
			}
		}
	}

	function rebuildOccupants(): void {
		if (!three || !occupantGroup) return;
		disposeGroup(occupantGroup);
		occupantSpriteData.length = 0;

		const specs = getFloorRoomsSpec(activeFloor);
		for (const spec of specs) {
			const dbRoom = roomsByCode.get(spec.kode_ruang);
			const occupants = dbRoom?.occupants ?? [];
			occupants.forEach((occ, idx) => {
				const ox = spec.bounds.x - Math.min(1.2, spec.bounds.w * 0.22) + (idx % 3) * 0.85;
				const oz = spec.bounds.z + Math.floor(idx / 3) * 0.8;
				occupantSpriteData.push({
					id: `occ-${occ.id_kehadiran}`,
					name: occ.nama_lengkap.split(' ')[0],
					message: occ.status_pesan || 'Hadir di ruang',
					x: ox,
					z: oz
				});

				const spriteMat = new three!.SpriteMaterial({
					map: createPlaceholderTexture(),
					transparent: true,
					alphaTest: 0.06,
					depthWrite: false
				});
				const sp = new three!.Sprite(spriteMat);
				sp.scale.set(1.35, 2.02, 1);
				sp.position.set(ox, 1.24, oz);
				sp.renderOrder = 8;
				occupantGroup?.add(sp);

				const cfg: AvatarConfig = {
					...DEFAULT_AVATAR,
					...(occ.avatar_config && typeof occ.avatar_config === 'object'
						? (occ.avatar_config as Partial<AvatarConfig>)
						: {}),
					viewAngle: 'front'
				};
				void renderAvatarCanvas(cfg, 0.45)
					.then((canvas) => {
						if (disposed || !three) return;
						const tex = new three.CanvasTexture(canvas);
						tex.colorSpace = three.SRGBColorSpace;
						tex.needsUpdate = true;
						spriteMat.map?.dispose();
						spriteMat.map = tex;
						spriteMat.needsUpdate = true;
					})
					.catch(() => {});
			});
		}
	}

	function applyCameraPreset(mode: CameraMode, floor: FloorKey): void {
		if (mode === 'follow') {
			targetLook = { x: avatarPos.x, y: 0.7, z: avatarPos.z };
			targetRadius = compact ? 15 : 13.5;
			targetPolar = 0.94;
			return;
		}
		if (mode === 'room' && selectedRoomId) {
			const matchRoom = rooms.find((r) => r.id_ruang === selectedRoomId);
			const spec = matchRoom ? A10_SPEC_BY_CODE.get(matchRoom.kode_ruang) : null;
			if (spec) {
				targetLook = { x: spec.bounds.x, y: 0.6, z: spec.bounds.z };
				targetRadius = Math.max(12, Math.min(20, spec.bounds.w + 9));
				targetPolar = 0.86;
				return;
			}
		}
		if (floor === 'auditorium') {
			targetLook = { x: insetRightPx > 0 ? 4.8 : heroMode ? 1.5 : 2.6, y: 0.5, z: -9.5 };
			targetRadius = compact ? 23 : insetRightPx > 0 ? 27 : heroMode ? 28 : 22;
			targetPolar = 0.86;
			return;
		}
		targetLook = { x: insetRightPx > 0 ? 3.4 : heroMode ? 0.0 : 0.4, y: heroMode ? 0.2 : 0.4, z: heroMode ? 0.0 : 0.3 };
		targetRadius = compact ? 33 : insetRightPx > 0 ? 38.5 : heroMode ? 40.5 : 31;
		targetPolar = heroMode ? 0.88 : 0.84;
	}

	function currentFloorNumber(): number {
		if (activeFloor === 'auditorium') return 4;
		return Math.min(4, Math.max(1, Number(activeFloor) || 1));
	}

	function useStair(dir: 'up' | 'down'): void {
		if (!onfloorchange) return;
		const cur = currentFloorNumber();
		const nextNum = dir === 'up' ? Math.min(4, cur + 1) : Math.max(1, cur - 1);
		if (nextNum === cur) return;
		pendingStairSpawn = nearStair ?? 'north';
		onfloorchange(String(nextNum) as FloorKey);
	}

	function setWalkDestination(tx: number, tz: number): void {
		const spineX = 4.0;
		const northCorridorZ = -6.9;
		const southCorridorZ = 7.4;

		const fromRoom = findRoomAtPosition(activeFloor, avatarPos.x, avatarPos.z);
		const toRoom = findRoomAtPosition(activeFloor, tx, tz);
		const sameRoom = Boolean(fromRoom && toRoom && fromRoom.kode_ruang === toRoom.kode_ruang);

		const waypoints: Array<{ x: number; z: number }> = [];
		let startPt = { x: avatarPos.x, z: avatarPos.z };

		if (fromRoom && !sameRoom) {
			const fromDoor = getRoomDoorWaypoints(fromRoom);
			waypoints.push(fromDoor.inside, fromDoor.outside);
			startPt = fromDoor.outside;
		}

		const endDoor = toRoom && !sameRoom ? getRoomDoorWaypoints(toRoom) : null;
		const corrTarget = endDoor ? endDoor.outside : { x: tx, z: tz };

		const fromNorth = startPt.z < -4.5;
		const fromSouth = startPt.z > 5.5;
		const toNorth = corrTarget.z < -4.5;
		const toSouth = corrTarget.z > 5.5;

		// Route through East Spine corridor when crossing between North & South wings
		if ((fromNorth && !toNorth) || (fromSouth && !toSouth) || (toNorth && !fromNorth) || (toSouth && !fromSouth)) {
			if (fromNorth && (startPt.x < 2.5 || toSouth || corrTarget.x < 2.5)) {
				waypoints.push({ x: spineX, z: northCorridorZ });
			} else if (fromSouth && (startPt.x < 2.5 || toNorth || corrTarget.x < 2.5)) {
				waypoints.push({ x: spineX, z: southCorridorZ });
			}
			if (toNorth && !fromNorth) {
				waypoints.push({ x: spineX, z: northCorridorZ });
			} else if (toSouth && !fromSouth) {
				waypoints.push({ x: spineX, z: southCorridorZ });
			}
		}

		if (endDoor) {
			waypoints.push(endDoor.outside, endDoor.inside);
		}
		waypoints.push({ x: tx, z: tz });
		avatarWaypoints = waypoints;
	}

	export function focusOnRoomCode(kode: string, moveCamera = false): void {
		const spec = A10_SPEC_BY_CODE.get(kode);
		if (!spec) return;
		setWalkDestination(spec.bounds.x, spec.bounds.z);
		if (moveCamera) {
			targetLook = { x: spec.bounds.x, y: 0.5, z: spec.bounds.z };
			targetRadius = Math.max(12.5, Math.min(20, spec.bounds.w + 9));
			activeCamMode = 'room';
		}
	}

	export function setCameraPreset(mode: CameraMode): void {
		activeCamMode = mode;
		applyCameraPreset(mode, activeFloor);
	}

	export function adjustZoom(factor: number): void {
		targetRadius = Math.min(54, Math.max(9, targetRadius * factor));
	}

	function stepWalkDirection(dx: number, dz: number, dt: number): void {
		const speed = 3.5;
		// Project camera forward/right vectors onto XZ plane so WASD feels natural from any orbit angle.
		const sinA = Math.sin(currentAzimuth);
		const cosA = Math.cos(currentAzimuth);
		const worldDx = (dx * cosA + dz * sinA) * speed * dt;
		const worldDz = (-dx * sinA + dz * cosA) * speed * dt;

		const nextX = avatarPos.x + worldDx;
		const nextZ = avatarPos.z + worldDz;
		if (canMoveBetween(activeFloor, avatarPos.x, avatarPos.z, nextX, nextZ)) {
			avatarPos = { x: nextX, z: nextZ };
		} else if (canMoveBetween(activeFloor, avatarPos.x, avatarPos.z, nextX, avatarPos.z)) {
			avatarPos = { x: nextX, z: avatarPos.z };
		} else if (canMoveBetween(activeFloor, avatarPos.x, avatarPos.z, avatarPos.x, nextZ)) {
			avatarPos = { x: avatarPos.x, z: nextZ };
		}
		avatarWaypoints = [];
	}

	function tick(now: number): void {
		if (disposed || !renderer || !camera || !scene) return;
		rafId = requestAnimationFrame(tick);

		const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
		lastTime = now;

		let isWalking = false;

		// Keyboard & mobile D-pad movement
		let moveX = touchPadDir.dx;
		let moveZ = touchPadDir.dz;
		if (keysDown.has('KeyA') || keysDown.has('ArrowLeft')) moveX -= 1;
		if (keysDown.has('KeyD') || keysDown.has('ArrowRight')) moveX += 1;
		if (keysDown.has('KeyW') || keysDown.has('ArrowUp')) moveZ -= 1;
		if (keysDown.has('KeyS') || keysDown.has('ArrowDown')) moveZ += 1;

		if (moveX !== 0 || moveZ !== 0) {
			const len = Math.hypot(moveX, moveZ);
			stepWalkDirection(moveX / len, moveZ / len, dt);
			isWalking = true;
		} else if (avatarWaypoints.length > 0) {
			const currentTarget = avatarWaypoints[0];
			const dx = currentTarget.x - avatarPos.x;
			const dz = currentTarget.z - avatarPos.z;
			const dist = Math.hypot(dx, dz);
			if (dist < 0.22) {
				avatarPos = { ...currentTarget };
				avatarWaypoints.shift();
			} else {
				const step = Math.min(dist, 3.9 * dt);
				const nx = avatarPos.x + (dx / dist) * step;
				const nz = avatarPos.z + (dz / dist) * step;
				if (canMoveBetween(activeFloor, avatarPos.x, avatarPos.z, nx, nz)) {
					avatarPos = { x: nx, z: nz };
					isWalking = true;
				} else if (canMoveBetween(activeFloor, avatarPos.x, avatarPos.z, nx, avatarPos.z)) {
					avatarPos = { x: nx, z: avatarPos.z };
					isWalking = true;
				} else if (canMoveBetween(activeFloor, avatarPos.x, avatarPos.z, avatarPos.x, nz)) {
					avatarPos = { x: avatarPos.x, z: nz };
					isWalking = true;
				} else {
					avatarWaypoints = [];
				}
			}
		}

		// Update player sprite position + subtle walk gait
		if (playerSprite && playerShadow) {
			let bobY = 0;
			if (isWalking && !reducedMotion) {
				walkBobPhase += dt * 16;
				bobY = Math.abs(Math.sin(walkBobPhase)) * 0.16;
			} else if (!reducedMotion) {
				walkBobPhase += dt * 2.4;
				bobY = Math.sin(walkBobPhase) * 0.03;
			}
			playerSprite.position.set(avatarPos.x, 1.08 + bobY, avatarPos.z);
			playerShadow.position.set(avatarPos.x, 0.27, avatarPos.z);
			if (playerBeacon) {
				playerBeacon.position.set(avatarPos.x, 0.248, avatarPos.z);
				if (!reducedMotion) {
					const pulse = 1 + Math.sin(now * 0.004) * 0.1;
					playerBeacon.scale.set(pulse, 1, pulse);
				}
			}
		}

		// Detect room entry
		const insideSpec = findRoomAtPosition(activeFloor, avatarPos.x, avatarPos.z);
		const insideCode = insideSpec?.kode_ruang ?? null;
		if (insideCode !== lastAvatarEmitCode) {
			lastAvatarEmitCode = insideCode;
			currentAvatarRoomCode = insideCode;
			const matched = insideCode ? (roomsByCode.get(insideCode) ?? null) : null;
			onavatarroomchange?.(matched);
		}

		// Detect staircase proximity for floor navigation
		const dNorth = Math.hypot(
			avatarPos.x - BUILDING_FOOTPRINT.northStair.x,
			avatarPos.z - BUILDING_FOOTPRINT.northStair.z
		);
		const dSouth = Math.hypot(
			avatarPos.x - BUILDING_FOOTPRINT.southStair.x,
			avatarPos.z - BUILDING_FOOTPRINT.southStair.z
		);
		const nextStair = dNorth <= 2.4 ? 'north' : dSouth <= 2.4 ? 'south' : null;
		if (nextStair !== nearStair) nearStair = nextStair;

		// Follow camera smoothly tracks avatar
		if (activeCamMode === 'follow') {
			targetLook = { x: avatarPos.x, y: 0.7, z: avatarPos.z };
		}

		const k = reducedMotion ? 1 : 1 - Math.exp(-dt * 9);
		currentAzimuth += (targetAzimuth - currentAzimuth) * k;
		currentPolar += (targetPolar - currentPolar) * k;
		currentRadius += (targetRadius - currentRadius) * k;
		currentLook.x += (targetLook.x - currentLook.x) * k;
		currentLook.y += (targetLook.y - currentLook.y) * k;
		currentLook.z += (targetLook.z - currentLook.z) * k;

		const sinP = Math.sin(currentPolar);
		camera.position.set(
			currentLook.x + currentRadius * sinP * Math.sin(currentAzimuth),
			currentLook.y + currentRadius * Math.cos(currentPolar),
			currentLook.z + currentRadius * sinP * Math.cos(currentAzimuth)
		);
		camera.lookAt(currentLook.x, currentLook.y, currentLook.z);

		renderer.render(scene, camera);
		projectOverlayPins();
	}

	function projectOverlayPins(): void {
		if (!camera || !projVec) return;

		const specs = getFloorRoomsSpec(activeFloor);
		const nextRoomPins: ProjectedRoomPin[] = [];
		for (const spec of specs) {
			projVec.set(spec.bounds.x, spec.furniture === 'auditorium' ? 2.1 : 1.75, spec.bounds.z);
			projVec.project(camera);
			const visible = projVec.z > -1 && projVec.z < 1;
			const px = (projVec.x * 0.5 + 0.5) * viewW;
			const py = (-projVec.y * 0.5 + 0.5) * viewH;
			const dbRoom = roomsByCode.get(spec.kode_ruang);
			nextRoomPins.push({
				kode: spec.kode_ruang,
				nama: spec.nama_ruang,
				status: dbRoom?.status_ruang ?? 'kosong',
				ramahDifabel: dbRoom?.ramah_difabel ?? spec.ramah_difabel,
				occupantCount: dbRoom?.occupants?.length ?? 0,
				x: px,
				y: py,
				visible: visible && px > 32 && px < viewW - 32 && py > 22 && py < viewH - 22,
				roomId: dbRoom?.id_ruang ?? null
			});
		}
		roomPins = nextRoomPins;

		const nextBubbles: ProjectedBubblePin[] = [];
		// Player avatar overhead pill (placed clearly above sprite head)
		projVec.set(avatarPos.x, 2.55, avatarPos.z);
		projVec.project(camera);
		const pVis = projVec.z > -1 && projVec.z < 1;
		const floorLabel = activeFloor === 'auditorium' ? 'Auditorium' : `Lantai ${activeFloor}`;
		nextBubbles.push({
			id: 'self-avatar',
			name: 'Anda',
			message: currentAvatarRoomCode ? `Di ${currentAvatarRoomCode}` : floorLabel,
			isSelf: true,
			x: (projVec.x * 0.5 + 0.5) * viewW,
			y: (-projVec.y * 0.5 + 0.5) * viewH,
			visible: pVis
		});

		for (const occ of occupantSpriteData) {
			projVec.set(occ.x, 2.85, occ.z);
			projVec.project(camera);
			const oVis = projVec.z > -1 && projVec.z < 1;
			nextBubbles.push({
				id: occ.id,
				name: occ.name,
				message: occ.message,
				isSelf: false,
				x: (projVec.x * 0.5 + 0.5) * viewW,
				y: (-projVec.y * 0.5 + 0.5) * viewH,
				visible: oVis
			});
		}
		bubblePins = nextBubbles;

		const stairDefs: Array<{ id: 'north' | 'south'; label: string; x: number; z: number }> = [
			{ id: 'north', label: 'Tangga Utara', x: BUILDING_FOOTPRINT.northStair.x, z: BUILDING_FOOTPRINT.northStair.z },
			{ id: 'south', label: 'Tangga Selatan', x: BUILDING_FOOTPRINT.southStair.x, z: BUILDING_FOOTPRINT.southStair.z }
		];
		const nextStairPins = [];
		for (const st of stairDefs) {
			projVec.set(st.x, 1.5, st.z);
			projVec.project(camera);
			const sVis = projVec.z > -1 && projVec.z < 1;
			const sx = (projVec.x * 0.5 + 0.5) * viewW;
			const sy = (-projVec.y * 0.5 + 0.5) * viewH;
			nextStairPins.push({
				id: st.id,
				label: st.label,
				x: sx,
				y: sy,
				visible: sVis && sx > -40 && sx < viewW + 40 && sy > -20 && sy < viewH + 20
			});
		}
		stairPins = nextStairPins;
	}

	function handlePointerDown(event: PointerEvent): void {
		if (event.button !== 0) return;
		if ((event.target as HTMLElement).closest('button, a')) return;
		dragging = true;
		pointerMoved = false;
		downX = event.clientX;
		downY = event.clientY;
		lastX = event.clientX;
		lastY = event.clientY;
		(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
	}

	function handlePointerMove(event: PointerEvent): void {
		if (!dragging) {
			if (heroMode && containerEl && camera && raycaster && pointerVec) {
				const rect = containerEl.getBoundingClientRect();
				pointerVec.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
				pointerVec.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
				raycaster.setFromCamera(pointerVec, camera);
				const hits = raycaster.intersectObjects(Array.from(roomFloorMeshes.values()), false);
				const hitCode = hits.length > 0 ? ((hits[0].object.userData?.roomCode as string) ?? null) : null;
				if (hitCode !== hoveredRoomCode) hoveredRoomCode = hitCode;
			}
			return;
		}
		const dx = event.clientX - lastX;
		const dy = event.clientY - lastY;
		lastX = event.clientX;
		lastY = event.clientY;
		if (Math.hypot(event.clientX - downX, event.clientY - downY) > 5) {
			pointerMoved = true;
		}
		targetAzimuth -= dx * 0.0065;
		targetPolar = Math.min(1.32, Math.max(0.45, targetPolar + dy * 0.005));
	}

	function handlePointerUp(event: PointerEvent): void {
		if (!dragging) return;
		dragging = false;
		const el = event.currentTarget as HTMLElement;
		if (el.hasPointerCapture(event.pointerId)) {
			el.releasePointerCapture(event.pointerId);
		}
		if (!pointerMoved) {
			handleCanvasTap(event.clientX, event.clientY);
		}
	}

	function handleCanvasTap(clientX: number, clientY: number): void {
		if (!containerEl || !camera || !raycaster || !pointerVec) return;
		const rect = containerEl.getBoundingClientRect();
		pointerVec.x = ((clientX - rect.left) / rect.width) * 2 - 1;
		pointerVec.y = -((clientY - rect.top) / rect.height) * 2 + 1;
		raycaster.setFromCamera(pointerVec, camera);

		// Check staircase click -> walk directly to staircase
		if (stairMeshes.length > 0) {
			const stairHits = raycaster.intersectObjects(stairMeshes, false);
			if (stairHits.length > 0) {
				const stairId = stairHits[0].object.userData?.stairId as 'north' | 'south' | undefined;
				if (stairId === 'north') {
					setWalkDestination(BUILDING_FOOTPRINT.northStair.x, -6.4);
					return;
				}
				if (stairId === 'south') {
					setWalkDestination(BUILDING_FOOTPRINT.southStair.x, BUILDING_FOOTPRINT.southStair.z);
					return;
				}
			}
		}

		// First test clickable room floor tiles
		const meshes = Array.from(roomFloorMeshes.values());
		const hits = raycaster.intersectObjects(meshes, false);
		if (hits.length > 0) {
			const kode = hits[0].object.userData?.roomCode as string | undefined;
			if (kode) {
				const spec = A10_SPEC_BY_CODE.get(kode);
				const dbRoom = roomsByCode.get(kode);
				if (spec) {
					setWalkDestination(spec.bounds.x, spec.bounds.z);
				}
				if (dbRoom) onselectroom?.(dbRoom);
				return;
			}
		}

		// Otherwise walk toward clicked point on floor slab / corridor
		if (walkPlane) {
			const floorHits = raycaster.intersectObject(walkPlane, false);
			if (floorHits.length > 0) {
				const pt = floorHits[0].point;
				if (isWalkablePoint(pt.x, pt.z)) {
					setWalkDestination(pt.x, pt.z);
				}
			}
		}
	}

	function handleWheel(event: WheelEvent): void {
		event.preventDefault();
		adjustZoom(1 + event.deltaY * 0.001);
	}

	function isEditableActive(): boolean {
		const el = document.activeElement;
		if (!el) return false;
		const tag = el.tagName;
		return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || Boolean(el.closest('dialog'));
	}

	function handleKeyDown(event: KeyboardEvent): void {
		if (isEditableActive() || compact) return;
		if (
			['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(
				event.code
			)
		) {
			if (event.code.startsWith('Arrow')) event.preventDefault();
			keysDown.add(event.code);
		} else if (nearStair && onfloorchange) {
			if (event.code === 'KeyE' || event.code === 'PageUp') {
				event.preventDefault();
				useStair('up');
			} else if (event.code === 'KeyQ' || event.code === 'PageDown') {
				event.preventDefault();
				useStair('down');
			}
		}
	}

	function handleKeyUp(event: KeyboardEvent): void {
		keysDown.delete(event.code);
	}

	function disposeGroup(group: THREE.Group): void {
		group.traverse((child) => {
			const mesh = child as THREE.Mesh;
			if (mesh.geometry) mesh.geometry.dispose();
			const mat = mesh.material;
			if (Array.isArray(mat)) mat.forEach((m) => disposeMat(m));
			else if (mat) disposeMat(mat);
		});
		group.clear();
	}

	function disposeMat(mat: THREE.Material): void {
		const m = mat as THREE.Material & { map?: THREE.Texture | null };
		m.map?.dispose();
		mat.dispose();
	}
</script>

<div
	class="diorama-stage"
	class:is-compact={compact}
	class:is-hero={heroMode}
	bind:this={containerEl}
	role="region"
	aria-label={`Diorama 3D Gedung A10 Lantai ${activeFloor}. Seret untuk memutar, klik ruangan untuk berjalan dan memilih ruang.`}
	onpointerdown={handlePointerDown}
	onpointermove={handlePointerMove}
	onpointerup={handlePointerUp}
	onpointercancel={handlePointerUp}
	onpointerleave={() => (hoveredRoomCode = null)}
>
	<canvas bind:this={canvasEl} class="diorama-canvas"></canvas>

	{#if !webglReady && !webglError}
		<div class="diorama-status" role="status">Memuat peta 3D Gedung A10...</div>
	{:else if webglError}
		<div class="diorama-status is-error" role="alert">{webglError}</div>
	{/if}

	<!-- Projected Room Architectural Labels (clickable via 3D room slab or #jump-room) -->
	<div class="diorama-pins" aria-hidden="true">
		{#each roomPins as pin (pin.kode)}
			{@const isSel = selectedRoomId !== null && pin.roomId === selectedRoomId}
			{@const showPin = !heroMode || isSel || hoveredRoomCode === pin.kode || pin.occupantCount > 0}
			{#if pin.visible && showPin}
				<span
					class="room-pin"
					class:is-busy={pin.status === 'dipakai'}
					class:is-selected={isSel}
					class:is-a11y={accessibilityMode && pin.ramahDifabel}
					style:transform={`translate3d(${pin.x.toFixed(1)}px, ${pin.y.toFixed(1)}px, 0) translate(-50%, -100%)`}
				>
					<span class="room-pin__dot"></span>
					<span class="room-pin__code font-mono">{pin.kode}</span>
					{#if pin.occupantCount > 0}
						<span class="room-pin__occ font-mono">{pin.occupantCount}</span>
					{/if}
				</span>
			{/if}
		{/each}

		{#each stairPins as st (st.id)}
			{#if st.visible && (!heroMode || nearStair === st.id)}
				<span
					class="stair-pin"
					class:is-near={nearStair === st.id}
					style:transform={`translate3d(${st.x.toFixed(1)}px, ${st.y.toFixed(1)}px, 0) translate(-50%, -100%)`}
				>
					<span class="stair-pin__code font-mono">{st.label}</span>
				</span>
			{/if}
		{/each}

		{#each bubblePins as b (b.id)}
			{#if b.visible}
				<div
					class="avatar-bubble"
					class:is-self={b.isSelf}
					style:transform={`translate3d(${b.x.toFixed(1)}px, ${b.y.toFixed(1)}px, 0) translate(-50%, -100%)`}
				>
					<strong>{b.name}:</strong>
					<span>{b.message}</span>
				</div>
			{/if}
		{/each}
	</div>

	{#if nearStair && onfloorchange && !compact}
		{@const floorNum = currentFloorNumber()}
		<div class="stair-prompt" role="region" aria-label="Navigasi lantai melalui tangga">
			<span class="stair-prompt__title">
				{nearStair === 'north' ? 'Tangga Utara' : 'Tangga Selatan'} · Lantai {floorNum}
			</span>
			<div class="stair-prompt__actions">
				{#if floorNum < 4}
					<button type="button" class="btn btn-primary btn-sm" onclick={() => useStair('up')}>
						▲ Naik Lt. {floorNum + 1} (E)
					</button>
				{/if}
				{#if floorNum > 1}
					<button type="button" class="btn btn-outline btn-sm" onclick={() => useStair('down')}>
						▼ Turun Lt. {floorNum - 1} (Q)
					</button>
				{/if}
			</div>
		</div>
	{/if}

	{#if !compact && !heroMode}
		<div
			class="diorama-controls"
			style:--controls-right={insetRightPx > 0 ? `${insetRightPx + 16}px` : '14px'}
		>
			<div class="cam-pills" role="group" aria-label="Mode kamera diorama 3D">
				<button
					type="button"
					class="hud-btn"
					class:is-active={activeCamMode === 'overview'}
					onclick={() => setCameraPreset('overview')}
				>
					Tampak Lantai
				</button>
				<button
					type="button"
					class="hud-btn"
					class:is-active={activeCamMode === 'follow'}
					onclick={() => setCameraPreset('follow')}
				>
					Ikuti Avatar
				</button>
				<button
					type="button"
					class="hud-btn"
					aria-label="Perbesar kamera 3D"
					onclick={() => adjustZoom(0.84)}
				>
					+
				</button>
				<button
					type="button"
					class="hud-btn"
					aria-label="Perkecil kamera 3D"
					onclick={() => adjustZoom(1.18)}
				>
					-
				</button>
			</div>

			<!-- Touch & pointer directional pad for walking avatar on any device -->
			<div class="walk-pad" role="group" aria-label="Kontrol jalan avatar (WASD atau tombol arah)">
				<button
					type="button"
					class="pad-btn"
					aria-label="Jalan maju"
					onpointerdown={() => (touchPadDir.dz = -1)}
					onpointerup={() => (touchPadDir.dz = 0)}
					onpointerleave={() => (touchPadDir.dz = 0)}
					onclick={() => stepWalkDirection(0, -1, 0.15)}
				>
					Maju
				</button>
				<div class="pad-mid">
					<button
						type="button"
						class="pad-btn"
						aria-label="Jalan kiri"
						onpointerdown={() => (touchPadDir.dx = -1)}
						onpointerup={() => (touchPadDir.dx = 0)}
						onpointerleave={() => (touchPadDir.dx = 0)}
						onclick={() => stepWalkDirection(-1, 0, 0.15)}
					>
						Kiri
					</button>
					<button
						type="button"
						class="pad-btn"
						aria-label="Jalan mundur"
						onpointerdown={() => (touchPadDir.dz = 1)}
						onpointerup={() => (touchPadDir.dz = 0)}
						onpointerleave={() => (touchPadDir.dz = 0)}
						onclick={() => stepWalkDirection(0, 1, 0.15)}
					>
						Mundur
					</button>
					<button
						type="button"
						class="pad-btn"
						aria-label="Jalan kanan"
						onpointerdown={() => (touchPadDir.dx = 1)}
						onpointerup={() => (touchPadDir.dx = 0)}
						onpointerleave={() => (touchPadDir.dx = 0)}
						onclick={() => stepWalkDirection(1, 0, 0.15)}
					>
						Kanan
					</button>
				</div>
			</div>
		</div>
	{/if}
</div>

<style>
	.diorama-stage {
		position: relative;
		width: 100%;
		height: 100%;
		min-height: 360px;
		border-radius: var(--radius-lg);
		overflow: hidden;
		background:
			radial-gradient(circle at 50% 24%, var(--brand-cobalt-soft), transparent 68%),
			var(--bg-sunken);
		border: 1px solid var(--border-subtle);
		cursor: grab;
		touch-action: none;
		user-select: none;
	}

	.diorama-stage:active {
		cursor: grabbing;
	}

	.diorama-stage.is-compact {
		min-height: 360px;
		height: 380px;
	}

	.diorama-stage.is-hero {
		background: transparent;
		border: 0;
		border-radius: 0;
		height: 100%;
		min-height: 100%;
	}

	.diorama-canvas {
		position: absolute;
		inset: 0;
		display: block;
		width: 100% !important;
		height: 100% !important;
	}

	.diorama-status {
		position: absolute;
		top: 50%;
		left: 50%;
		transform: translate(-50%, -50%);
		padding: 12px 18px;
		border-radius: var(--radius-md);
		background: var(--bg-surface);
		border: 1px solid var(--border-subtle);
		color: var(--text-primary);
		font-size: 0.88rem;
		font-weight: 600;
	}

	.diorama-status.is-error {
		color: var(--state-danger);
		border-color: var(--state-danger);
	}

	.diorama-pins {
		position: absolute;
		inset: 0;
		pointer-events: none;
		z-index: 3;
	}

	.room-pin {
		position: absolute;
		top: 0;
		left: 0;
		pointer-events: none;
		display: inline-flex;
		align-items: center;
		gap: 5px;
		padding: 3px 7px;
		border-radius: var(--radius-xs);
		border: 1.5px solid var(--border-strong);
		background: var(--bg-surface);
		color: var(--text-primary);
		box-shadow: 0 3px 10px rgba(15, 23, 42, 0.14);
	}

	.room-pin.is-selected {
		border-color: var(--accent-terracotta);
		background: var(--accent-terracotta);
		color: #ffffff;
		z-index: 7;
	}

	:global([data-theme='dark']) .room-pin.is-selected {
		color: #0b101b;
	}

	.room-pin.is-a11y:not(.is-selected) {
		border-color: var(--state-a11y);
	}

	.room-pin__dot {
		width: 7px;
		height: 7px;
		border-radius: 50%;
		background: var(--state-open);
		flex-shrink: 0;
	}

	.room-pin.is-busy .room-pin__dot {
		background: var(--state-busy);
	}

	.room-pin.is-selected .room-pin__dot {
		background: currentColor;
	}

	.room-pin__code {
		font-size: 0.7rem;
		font-weight: 700;
		white-space: nowrap;
	}

	.room-pin__occ {
		padding: 0 4px;
		border-radius: 3px;
		background: var(--brand-cobalt-soft);
		color: var(--brand-cobalt);
		font-size: 0.65rem;
		font-weight: 700;
	}

	.avatar-bubble {
		position: absolute;
		top: 0;
		left: 0;
		pointer-events: none;
		display: inline-flex;
		align-items: center;
		gap: 4px;
		max-width: 190px;
		padding: 4px 9px;
		border-radius: var(--radius-sm);
		background: var(--bg-surface);
		border: 1.5px solid var(--brand-cobalt);
		color: var(--text-primary);
		font-size: 0.72rem;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
		box-shadow: 0 4px 12px rgba(15, 23, 42, 0.16);
		z-index: 8;
	}

	.avatar-bubble.is-self {
		border-color: var(--accent-terracotta);
	}

	.diorama-controls {
		position: absolute;
		left: 14px;
		right: var(--controls-right, 14px);
		bottom: 14px;
		z-index: 5;
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		justify-content: space-between;
		gap: 10px;
		pointer-events: none;
		transition: right 200ms ease;
	}

	@media (min-width: 1080px) {
		.diorama-controls {
			left: var(--controls-left, 14px);
		}
	}

	.cam-pills,
	.walk-pad {
		pointer-events: auto;
	}

	.cam-pills {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
		padding: 6px;
		background: var(--bg-surface);
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-md);
		box-shadow: var(--shadow-drawer);
	}

	.hud-btn {
		min-height: 36px;
		min-width: 36px;
		padding: 6px 11px;
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-sm);
		background: var(--bg-sunken);
		color: var(--text-primary);
		font-family: var(--font-sans);
		font-size: 0.78rem;
		font-weight: 600;
	}

	.hud-btn.is-active {
		background: var(--brand-cobalt);
		border-color: var(--brand-cobalt);
		color: var(--text-on-brand);
	}

	.walk-pad {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 4px;
		padding: 6px;
		background: var(--bg-surface);
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-md);
		box-shadow: var(--shadow-drawer);
	}

	.pad-mid {
		display: flex;
		gap: 4px;
	}

	.pad-btn {
		min-height: 36px;
		min-width: 54px;
		padding: 5px 8px;
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-xs);
		background: var(--bg-sunken);
		color: var(--text-primary);
		font-family: var(--font-sans);
		font-size: 0.72rem;
		font-weight: 600;
	}

	.pad-btn:active {
		background: var(--accent-terracotta);
		color: #ffffff;
	}

	.stair-pin {
		position: absolute;
		top: 0;
		left: 0;
		pointer-events: none;
		padding: 3px 7px;
		border-radius: var(--radius-xs);
		background: var(--bg-surface);
		border: 1px solid var(--border-strong);
		color: var(--text-secondary);
		font-size: 0.66rem;
		font-weight: 700;
		white-space: nowrap;
		box-shadow: 0 3px 8px rgba(15, 23, 42, 0.14);
	}

	.stair-pin.is-near {
		border-color: var(--accent-terracotta);
		background: var(--accent-terracotta-soft);
		color: var(--accent-terracotta);
	}

	.stair-prompt {
		position: absolute;
		left: 50%;
		bottom: 72px;
		transform: translateX(-50%);
		z-index: 9;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: center;
		gap: 8px 12px;
		padding: 9px 14px;
		border-radius: var(--radius-md);
		background: var(--bg-surface);
		border: 1.5px solid var(--accent-terracotta);
		box-shadow: var(--shadow-drawer);
	}

	.stair-prompt__title {
		font-size: 0.82rem;
		font-weight: 700;
		color: var(--text-primary);
	}

	.stair-prompt__actions {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
	}

	@media (max-width: 680px) {
		.diorama-stage {
			min-height: 410px;
		}

		.diorama-stage.is-compact {
			min-height: 300px;
			height: 310px;
		}

		.room-pin {
			padding: 2px 5px;
			gap: 4px;
		}

		.room-pin__code {
			font-size: 0.62rem;
		}

		.diorama-controls {
			left: 6px;
			right: 6px;
			bottom: 8px;
			gap: 6px;
			flex-wrap: nowrap;
			align-items: flex-end;
		}

		.cam-pills,
		.walk-pad {
			padding: 3px;
			gap: 3px;
			border-radius: 10px;
			background: color-mix(in srgb, var(--bg-surface) 84%, transparent);
			backdrop-filter: blur(6px);
		}

		.cam-pills {
			max-width: 56%;
		}

		.hud-btn {
			min-height: 28px;
			min-width: 26px;
			padding: 3px 6px;
			font-size: 0.66rem;
			border-radius: 6px;
		}

		.pad-mid {
			gap: 3px;
		}

		.pad-btn {
			min-height: 26px;
			min-width: 36px;
			padding: 2px 5px;
			font-size: 0.63rem;
		}

		.stair-prompt {
			bottom: 84px;
			padding: 6px 10px;
		}
	}
</style>
