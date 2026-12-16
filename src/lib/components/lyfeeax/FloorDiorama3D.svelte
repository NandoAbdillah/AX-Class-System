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
	import {
		buildRoomInterior,
		createRoomMaterials,
		type RoomMaterials
	} from '#lib/campus3d/roomFurnitureBuilder.ts';
	import {
		createDioramaTextureSet,
		createDoorPlaqueTexture,
		type DioramaTextureSet
	} from '#lib/campus3d/proceduralTextures.ts';
	import { buildFloorShell } from '#lib/campus3d/floorArchitectureBuilder.ts';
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
		onready?: () => void;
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
		onfloorchange,
		onready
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
	let walkTargetRing: THREE.Mesh | null = null;
	let playerTexture: THREE.CanvasTexture | null = null;
	let texSet: DioramaTextureSet | null = null;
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
	let needsRender = true;
	let shadowNeedsUpdate = true;
	let readyNotified = false;
	let inTick = false;
	let lastRoomPinKey = '';
	let lastBubblePinKey = '';
	let lastStairPinKey = '';

	function requestRender(withShadow = false): void {
		if (withShadow) shadowNeedsUpdate = true;
		needsRender = true;
		if (!disposed && webglReady && !inTick && rafId === 0) {
			lastTime = performance.now() - 16.67;
			rafId = requestAnimationFrame(tick);
		}
	}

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
			requestRender(true);
		});
	});

	$effect(() => {
		const ready = webglReady;
		const sel = selectedRoomId;
		const hov = hoveredRoomCode;
		const a11y = accessibilityMode;
		const rList = rooms;
		if (!ready || !three || !scene) return;
		void sel;
		void hov;
		void a11y;
		void rList;
		updateRoomHighlights();
		rebuildOccupants();
		requestRender(false);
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
			const nextTheme = docTheme();
			if (renderer) {
				renderer.toneMappingExposure = nextTheme === 'dark' ? 1.12 : 1.04;
			}
			texSet?.dispose();
			texSet = createDioramaTextureSet(three, nextTheme);
			applyThemeLights(nextTheme);
			rebuildFloor(activeFloor);
			requestRender(true);
		});
		themeObs.observe(document.documentElement, {
			attributes: true,
			attributeFilter: ['data-theme']
		});

		const onContextLost = (e: Event) => {
			e.preventDefault();
			webglError = 'Konteks WebGL terhenti sementara. Memulihkan tampilan 3D...';
		};
		const onContextRestored = () => {
			webglError = '';
			if (three && scene) {
				rebuildFloor(activeFloor);
				rebuildOccupants();
				requestRender(true);
			}
		};
		canvasEl?.addEventListener('webglcontextlost', onContextLost);
		canvasEl?.addEventListener('webglcontextrestored', onContextRestored);

		window.addEventListener('keydown', handleKeyDown);
		window.addEventListener('keyup', handleKeyUp);

		return () => {
			disposed = true;
			cancelAnimationFrame(rafId);
			window.removeEventListener('keydown', handleKeyDown);
			window.removeEventListener('keyup', handleKeyUp);
			canvasEl?.removeEventListener('webglcontextlost', onContextLost);
			canvasEl?.removeEventListener('webglcontextrestored', onContextRestored);
			resizeObs?.disconnect();
			themeObs?.disconnect();
			containerEl?.removeEventListener('wheel', handleWheel);

			if (floorGroup) disposeGroup(floorGroup);
			if (occupantGroup) disposeGroup(occupantGroup);
			playerTexture?.dispose();
			texSet?.dispose();
			renderer?.dispose();
			scene?.clear();
			three = null;
			renderer = null;
			scene = null;
			camera = null;
			texSet = null;
			walkTargetRing = null;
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

		renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, viewW < 768 ? 1.25 : 1.5));
		renderer.setClearColor(0x000000, 0);
		renderer.outputColorSpace = three.SRGBColorSpace;
		renderer.toneMapping = three.ACESFilmicToneMapping;
		renderer.toneMappingExposure = docTheme() === 'dark' ? 1.12 : 1.04;
		renderer.shadowMap.enabled = true;
		renderer.shadowMap.type = three.PCFShadowMap;
		renderer.shadowMap.autoUpdate = false;
		renderer.shadowMap.needsUpdate = true;
		renderer.setSize(viewW, viewH, false);

		scene = new three.Scene();
		camera = new three.PerspectiveCamera(heroMode ? 35 : compact ? 36 : 38, viewW / viewH, 0.2, 200);
		updateHeroCameraOffset();

		hemiLight = new three.HemisphereLight(0xf0f6ff, 0x334155, 1.15);
		sunLight = new three.DirectionalLight(0xfffaf0, 1.45);
		sunLight.position.set(18, 32, 22);
		sunLight.castShadow = true;
		const shadowDim = viewW < 768 ? 512 : 1024;
		sunLight.shadow.mapSize.set(shadowDim, shadowDim);
		sunLight.shadow.bias = -0.0005;
		sunLight.shadow.normalBias = 0.03;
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

		const targetRingGeo = new three.RingGeometry(0.28, 0.42, 28);
		targetRingGeo.rotateX(-Math.PI / 2);
		walkTargetRing = new three.Mesh(
			targetRingGeo,
			new three.MeshBasicMaterial({
				color: 0x38bdf8,
				transparent: true,
				opacity: 0.72,
				depthWrite: false
			})
		);
		walkTargetRing.visible = false;
		scene.add(playerShadow, playerBeacon, walkTargetRing, playerSprite);

		const initTheme = docTheme();
		texSet = createDioramaTextureSet(three, initTheme);
		applyThemeLights(initTheme);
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
			renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, width < 768 ? 1.25 : 1.5));
			renderer.setSize(width, height, false);
			requestRender(false);
		});
		resizeObs.observe(containerEl);
		containerEl.addEventListener('wheel', handleWheel, { passive: false });

		webglReady = true;
		requestRender(true);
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
			requestRender(false);
		} catch {
			// Fallback placeholder remains intact if an offline sprite fails.
		}
	}

	function updateHeroCameraOffset(): void {
		if (!camera) return;
		if (heroMode && viewW >= 1140) {
			camera.setViewOffset(viewW, viewH, -viewW * 0.145, viewH * 0.03, viewW, viewH);
		} else {
			camera.clearViewOffset();
		}
		camera.updateProjectionMatrix();
	}

	function applyThemeLights(theme: 'light' | 'dark'): void {
		if (!hemiLight || !sunLight || !fillLight) return;
		if (theme === 'dark') {
			hemiLight.color.set(0xc2dcff);
			hemiLight.groundColor.set(0x1b2436);
			hemiLight.intensity = 1.28;
			sunLight.color.set(0xffe7c2);
			sunLight.intensity = 1.76;
			fillLight.color.set(0xf59e0b);
			fillLight.intensity = 0.74;
		} else {
			hemiLight.color.set(0xffffff);
			hemiLight.groundColor.set(0x64748b);
			hemiLight.intensity = 1.28;
			sunLight.color.set(0xfff9ee);
			sunLight.intensity = 1.58;
			fillLight.color.set(0xc84b15);
			fillLight.intensity = 0.36;
		}
		const warmIntensity = theme === 'dark' ? 3.5 : 1.35;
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

		const theme = docTheme();
		const pal = paletteForTheme(theme);
		if (!texSet) {
			texSet = createDioramaTextureSet(three, theme);
		}
		const specs = getFloorRoomsSpec(floor);

		buildFloorShell(three, floorGroup, floor, theme, pal, texSet, stairMeshes, roomWarmLights);

		const roomMats = createRoomMaterials(three, pal, texSet);
		for (const spec of specs) {
			buildRoomModule(floorGroup, spec, pal, roomMats, theme);
		}

		// Accessibility wheelchair corridor highlight path
		a11yGroup = buildA11yCorridorGuide(pal.a11yGlow);
		a11yGroup.visible = accessibilityMode;
		floorGroup.add(a11yGroup);

		updateRoomHighlights();
	}

	function buildA11yCorridorGuide(glowHex: number): THREE.Group {
		const grp = new three!.Group();
		if (!three) return grp;
		const mat = new three.MeshBasicMaterial({
			color: glowHex,
			transparent: true,
			opacity: 0.74
		});
		const segments: Array<[number, number, number, number]> = [
			[0, -6.9, 21.0, 0.34],
			[4.0, 0.5, 0.34, 14.5],
			[0, 7.4, 21.0, 0.34]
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
		mat: THREE.Material,
		capMat?: THREE.Material
	): void {
		if (!three) return;
		const m = new three.Mesh(new three.BoxGeometry(w, h, d), mat);
		m.position.set(x, 0.2 + h / 2, z);
		m.castShadow = true;
		m.receiveShadow = true;
		parent.add(m);
		if (capMat) {
			const cap = new three.Mesh(new three.BoxGeometry(w + 0.02, 0.045, d + 0.02), capMat);
			cap.position.set(x, 0.2 + h + 0.022, z);
			cap.castShadow = true;
			parent.add(cap);
		}
	}

	function addDoorwayTrim(
		parent: THREE.Group,
		spec: A10RoomSpec,
		doorGap: number,
		wallH: number,
		roomMats: RoomMaterials,
		theme: 'light' | 'dark'
	): void {
		if (!three) return;
		const { x, z, side } = spec.door;
		const horiz = side === 's' || side === 'n';
		const frameH = Math.min(wallH, 1.05);
		const jambOff = doorGap / 2 - 0.04;

		// Doorway jamb posts & subtle floor threshold strip
		for (const sign of [-1, 1]) {
			const post = new three.Mesh(new three.BoxGeometry(0.11, frameH, 0.16), roomMats.walnut);
			post.position.set(
				horiz ? x + sign * jambOff : x,
				0.2 + frameH / 2,
				horiz ? z : z + sign * jambOff
			);
			post.castShadow = true;
			parent.add(post);
		}
		const threshold = new three.Mesh(
			new three.BoxGeometry(horiz ? doorGap : 0.22, 0.03, horiz ? 0.22 : doorGap),
			roomMats.wood
		);
		threshold.position.set(x, 0.235, z);
		parent.add(threshold);

		// Crisp wall-mounted room code plaque next to the doorway
		const accent =
			spec.tipe_ruang === 'auditorium'
				? '#f59e0b'
				: spec.tipe_ruang === 'lab'
					? '#38bdf8'
					: spec.tipe_ruang === 'dosen'
						? '#a855f7'
						: spec.tipe_ruang === 'fasilitas'
							? '#64748b'
							: '#22c55e';
		const plaqueTex = createDoorPlaqueTexture(three, spec.kode_ruang, accent);
		const plaqueMat = new three.MeshBasicMaterial({ map: plaqueTex });
		const plaque = new three.Mesh(new three.BoxGeometry(0.76, 0.27, 0.03), plaqueMat);
		const plaqueOffset = jambOff + 0.56;
		const wallOut = theme === 'dark' ? 0.08 : 0.08;
		if (side === 's') {
			plaque.position.set(x + plaqueOffset, 0.2 + frameH * 0.72, z + wallOut);
		} else if (side === 'n') {
			plaque.position.set(x + plaqueOffset, 0.2 + frameH * 0.72, z - wallOut);
			plaque.rotation.y = Math.PI;
		} else if (side === 'w') {
			plaque.position.set(x - wallOut, 0.2 + frameH * 0.72, z + plaqueOffset);
			plaque.rotation.y = -Math.PI / 2;
		} else {
			plaque.position.set(x + wallOut, 0.2 + frameH * 0.72, z + plaqueOffset);
			plaque.rotation.y = Math.PI / 2;
		}
		parent.add(plaque);
	}

	function floorMapForSpec(spec: A10RoomSpec): THREE.CanvasTexture | null {
		if (!texSet) return null;
		if (
			spec.furniture === 'auditorium' ||
			spec.furniture === 'coworking' ||
			spec.kode_ruang === 'A10.02.01'
		) {
			return texSet.woodParquetMap;
		}
		if (
			spec.furniture === 'lab-pc' ||
			spec.furniture === 'lab-multimedia' ||
			spec.furniture === 'lab-network' ||
			spec.furniture === 'lab-research' ||
			spec.furniture === 'mechanical'
		) {
			return texSet.labFloorMap;
		}
		return texSet.classroomFloorMap;
	}

	function buildRoomModule(
		parent: THREE.Group,
		spec: A10RoomSpec,
		pal: ReturnType<typeof paletteForTheme>,
		roomMats: RoomMaterials,
		theme: 'light' | 'dark'
	): void {
		if (!three) return;
		const { x, z, w, d } = spec.bounds;

		// Interactive room floor tile with surface-specific texture
		const tileGeo = new three.BoxGeometry(w - 0.16, 0.08, d - 0.16);
		const floorTex = floorMapForSpec(spec);
		const tileMat = new three.MeshStandardMaterial({
			map: floorTex,
			color: pal.openFloor,
			roughness: spec.furniture === 'auditorium' ? 0.62 : 0.72
		});
		const tile = new three.Mesh(tileGeo, tileMat);
		tile.position.set(x, 0.22, z);
		tile.receiveShadow = true;
		tile.userData = { roomCode: spec.kode_ruang };
		parent.add(tile);
		roomFloorMeshes.set(spec.kode_ruang, tile);

		// Partition walls facing corridor with crisp top-cap cutaway trim & doorway opening
		const wallMat = new three.MeshStandardMaterial({ color: pal.wallCut, roughness: 0.76 });
		const capMat = new three.MeshStandardMaterial({
			color: theme === 'dark' ? 0x1e293b : 0x64748b,
			roughness: 0.45,
			metalness: 0.2
		});
		const wallH = spec.furniture === 'auditorium' ? 1.55 : 1.18;
		const doorGap = spec.furniture === 'auditorium' ? 2.2 : 1.55;

		if (spec.door.side !== 'w') {
			addWallSegment(parent, x - w / 2, z, 0.12, d, wallH * 0.9, wallMat, capMat);
		}
		if (spec.door.side !== 'e') {
			addWallSegment(parent, x + w / 2, z, 0.12, d, wallH * 0.9, wallMat, capMat);
		}

		if (spec.door.side === 's') {
			const leftSpan = Math.max(0.2, spec.door.x - doorGap / 2 - (x - w / 2));
			const rightSpan = Math.max(0.2, x + w / 2 - (spec.door.x + doorGap / 2));
			if (leftSpan > 0.25) {
				addWallSegment(parent, x - w / 2 + leftSpan / 2, z + d / 2, leftSpan, 0.12, wallH, wallMat, capMat);
			}
			if (rightSpan > 0.25) {
				addWallSegment(parent, x + w / 2 - rightSpan / 2, z + d / 2, rightSpan, 0.12, wallH, wallMat, capMat);
			}
		} else if (spec.door.side === 'n') {
			const leftSpan = Math.max(0.2, spec.door.x - doorGap / 2 - (x - w / 2));
			const rightSpan = Math.max(0.2, x + w / 2 - (spec.door.x + doorGap / 2));
			if (leftSpan > 0.25) {
				addWallSegment(parent, x - w / 2 + leftSpan / 2, z - d / 2, leftSpan, 0.12, wallH, wallMat, capMat);
			}
			if (rightSpan > 0.25) {
				addWallSegment(parent, x + w / 2 - rightSpan / 2, z - d / 2, rightSpan, 0.12, wallH, wallMat, capMat);
			}
		} else if (spec.door.side === 'w') {
			const topSpan = Math.max(0.2, spec.door.z - doorGap / 2 - (z - d / 2));
			const botSpan = Math.max(0.2, z + d / 2 - (spec.door.z + doorGap / 2));
			if (topSpan > 0.25) {
				addWallSegment(parent, x - w / 2, z - d / 2 + topSpan / 2, 0.12, topSpan, wallH, wallMat, capMat);
			}
			if (botSpan > 0.25) {
				addWallSegment(parent, x - w / 2, z + d / 2 - botSpan / 2, 0.12, botSpan, wallH, wallMat, capMat);
			}
		} else if (spec.door.side === 'e') {
			const topSpan = Math.max(0.2, spec.door.z - doorGap / 2 - (z - d / 2));
			const botSpan = Math.max(0.2, z + d / 2 - (spec.door.z + doorGap / 2));
			if (topSpan > 0.25) {
				addWallSegment(parent, x + w / 2, z - d / 2 + topSpan / 2, 0.12, topSpan, wallH, wallMat, capMat);
			}
			if (botSpan > 0.25) {
				addWallSegment(parent, x + w / 2, z + d / 2 - botSpan / 2, 0.12, botSpan, wallH, wallMat, capMat);
			}
		}

		addDoorwayTrim(parent, spec, doorGap, wallH, roomMats, theme);
		buildRoomInterior(three, parent, spec, pal, roomsByCode.get(spec.kode_ruang)?.fasilitas, roomMats);
	}

	function updateRoomHighlights(): void {
		if (!three) return;
		const theme = docTheme();
		const pal = paletteForTheme(theme);
		if (a11yGroup) a11yGroup.visible = accessibilityMode;

		for (const [kode, mesh] of roomFloorMeshes.entries()) {
			const dbRoom = roomsByCode.get(kode);
			const spec = A10_SPEC_BY_CODE.get(kode);
			const isSelected = Boolean(dbRoom && selectedRoomId === dbRoom.id_ruang);
			const isHovered = hoveredRoomCode === kode;
			const isBusy = dbRoom?.status_ruang === 'dipakai';
			const isA11y = accessibilityMode && (dbRoom?.ramah_difabel ?? spec?.ramah_difabel);

			const mat = mesh.material as THREE.MeshStandardMaterial;
			const baseOpen = theme === 'dark' ? 0x62758f : pal.openFloor;
			const baseBusy = theme === 'dark' ? 0xa4622b : pal.busyFloor;
			const baseSelected = theme === 'dark' ? 0x3b82f6 : pal.selectedFloor;

			if (isSelected) {
				mat.color.setHex(baseSelected);
				mat.emissive.setHex(0xb54010);
				mat.emissiveIntensity = 0.24;
			} else if (isA11y) {
				mat.color.setHex(pal.a11yGlow);
				mat.emissive.setHex(pal.a11yGlow);
				mat.emissiveIntensity = isHovered ? 0.28 : 0.16;
			} else if (isBusy) {
				mat.color.setHex(baseBusy);
				mat.emissive.setHex(isHovered ? 0xf59e0b : 0x000000);
				mat.emissiveIntensity = isHovered ? 0.14 : 0;
			} else {
				mat.color.setHex(baseOpen);
				mat.emissive.setHex(isHovered ? 0x38bdf8 : 0x000000);
				mat.emissiveIntensity = isHovered ? 0.16 : 0;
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
						requestRender(false);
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
		targetRadius = compact ? 33 : insetRightPx > 0 ? 38.5 : heroMode ? 43.2 : 32.5;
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
		if (walkTargetRing) {
			walkTargetRing.position.set(tx, 0.275, tz);
			walkTargetRing.visible = true;
		}
		requestRender(false);
	}

	export function focusOnRoomCode(kode: string, moveCamera = false): void {
		const spec = A10_SPEC_BY_CODE.get(kode);
		if (!spec) return;
		setWalkDestination(spec.bounds.x, spec.bounds.z);
		if (moveCamera) {
			targetLook = { x: spec.bounds.x, y: 0.5, z: spec.bounds.z };
			targetRadius = Math.max(12.5, Math.min(20, spec.bounds.w + 9));
			activeCamMode = 'room';
			requestRender(false);
		}
	}

	export function setCameraPreset(mode: CameraMode): void {
		activeCamMode = mode;
		applyCameraPreset(mode, activeFloor);
		requestRender(false);
	}

	export function adjustZoom(factor: number): void {
		targetRadius = Math.min(54, Math.max(9, targetRadius * factor));
		requestRender(false);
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
		if (rafId === 0) {
			requestRender(false);
		}
	}

	function tick(now: number): void {
		rafId = 0;
		if (disposed || !renderer || !camera || !scene) {
			inTick = false;
			return;
		}
		inTick = true;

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
			while (avatarWaypoints.length > 0) {
				const wp = avatarWaypoints[0];
				if (Math.hypot(wp.x - avatarPos.x, wp.z - avatarPos.z) >= 0.22) break;
				avatarPos = { ...wp };
				avatarWaypoints.shift();
				needsRender = true;
			}
			if (avatarWaypoints.length > 0) {
				const currentTarget = avatarWaypoints[0];
				const dx = currentTarget.x - avatarPos.x;
				const dz = currentTarget.z - avatarPos.z;
				const dist = Math.hypot(dx, dz);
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
			if (walkTargetRing) {
				if (avatarWaypoints.length > 0) {
					const ringPulse = 1 + Math.sin(now * 0.008) * 0.14;
					walkTargetRing.scale.set(ringPulse, 1, ringPulse);
				} else {
					walkTargetRing.visible = false;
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
		const dAz = targetAzimuth - currentAzimuth;
		const dPo = targetPolar - currentPolar;
		const dRa = targetRadius - currentRadius;
		const dLx = targetLook.x - currentLook.x;
		const dLy = targetLook.y - currentLook.y;
		const dLz = targetLook.z - currentLook.z;
		const hasCameraDelta =
			Math.abs(dAz) > 0.0006 ||
			Math.abs(dPo) > 0.0006 ||
			Math.abs(dRa) > 0.001 ||
			Math.abs(dLx) > 0.001 ||
			Math.abs(dLy) > 0.001 ||
			Math.abs(dLz) > 0.001;

		if (!isWalking && avatarWaypoints.length === 0 && !hasCameraDelta && !needsRender && !shadowNeedsUpdate) {
			inTick = false;
			return;
		}

		currentAzimuth += dAz * k;
		currentPolar += dPo * k;
		currentRadius += dRa * k;
		currentLook.x += dLx * k;
		currentLook.y += dLy * k;
		currentLook.z += dLz * k;

		const sinP = Math.sin(currentPolar);
		camera.position.set(
			currentLook.x + currentRadius * sinP * Math.sin(currentAzimuth),
			currentLook.y + currentRadius * Math.cos(currentPolar),
			currentLook.z + currentRadius * sinP * Math.cos(currentAzimuth)
		);
		camera.lookAt(currentLook.x, currentLook.y, currentLook.z);

		if (shadowNeedsUpdate) {
			renderer.shadowMap.needsUpdate = true;
			shadowNeedsUpdate = false;
		}
		renderer.render(scene, camera);
		needsRender = false;
		projectOverlayPins();

		if (!readyNotified) {
			readyNotified = true;
			onready?.();
		}

		const stillMovingCamera =
			Math.abs(targetAzimuth - currentAzimuth) > 0.0006 ||
			Math.abs(targetPolar - currentPolar) > 0.0006 ||
			Math.abs(targetRadius - currentRadius) > 0.001 ||
			Math.abs(targetLook.x - currentLook.x) > 0.001 ||
			Math.abs(targetLook.y - currentLook.y) > 0.001 ||
			Math.abs(targetLook.z - currentLook.z) > 0.001;

		inTick = false;
		if (
			!disposed &&
			rafId === 0 &&
			(isWalking ||
				dragging ||
				keysDown.size > 0 ||
				touchPadDir.dx !== 0 ||
				touchPadDir.dz !== 0 ||
				avatarWaypoints.length > 0 ||
				stillMovingCamera ||
				needsRender)
		) {
			rafId = requestAnimationFrame(tick);
		}
	}

	function projectOverlayPins(): void {
		if (!camera || !projVec) return;

		const specs = getFloorRoomsSpec(activeFloor);
		const nextRoomPins: ProjectedRoomPin[] = [];
		let roomKey = `${activeFloor}|${selectedRoomId ?? ''}|${hoveredRoomCode ?? ''}|${accessibilityMode ? 1 : 0}|`;
		for (const spec of specs) {
			projVec.set(spec.bounds.x, spec.furniture === 'auditorium' ? 2.1 : 1.75, spec.bounds.z);
			projVec.project(camera);
			const visible = projVec.z > -1 && projVec.z < 1;
			const px = (projVec.x * 0.5 + 0.5) * viewW;
			const py = (-projVec.y * 0.5 + 0.5) * viewH;
			const dbRoom = roomsByCode.get(spec.kode_ruang);
			const isVis = visible && px > 32 && px < viewW - 32 && py > 22 && py < viewH - 22;
			const status = dbRoom?.status_ruang ?? 'kosong';
			const occCount = dbRoom?.occupants?.length ?? 0;
			roomKey += `${spec.kode_ruang}:${px.toFixed(1)},${py.toFixed(1)},${isVis ? 1 : 0},${status},${occCount};`;
			nextRoomPins.push({
				kode: spec.kode_ruang,
				nama: spec.nama_ruang,
				status,
				ramahDifabel: dbRoom?.ramah_difabel ?? spec.ramah_difabel,
				occupantCount: occCount,
				x: px,
				y: py,
				visible: isVis,
				roomId: dbRoom?.id_ruang ?? null
			});
		}

		const nextBubbles: ProjectedBubblePin[] = [];
		let bubbleKey = '';
		// Player avatar overhead pill (placed clearly above sprite head)
		projVec.set(avatarPos.x, 2.55, avatarPos.z);
		projVec.project(camera);
		const pVis = projVec.z > -1 && projVec.z < 1;
		const floorLabel = activeFloor === 'auditorium' ? 'Auditorium' : `Lantai ${activeFloor}`;
		const bx = (projVec.x * 0.5 + 0.5) * viewW;
		const by = (-projVec.y * 0.5 + 0.5) * viewH;
		const msg = currentAvatarRoomCode ? `Di ${currentAvatarRoomCode}` : floorLabel;
		bubbleKey += `B:${bx.toFixed(1)},${by.toFixed(1)},${pVis ? 1 : 0},${msg}`;
		nextBubbles.push({
			id: 'self-avatar',
			name: 'Anda',
			message: msg,
			isSelf: true,
			x: bx,
			y: by,
			visible: pVis
		});

		for (const occ of occupantSpriteData) {
			projVec.set(occ.x, 2.85, occ.z);
			projVec.project(camera);
			const oVis = projVec.z > -1 && projVec.z < 1;
			const ox = (projVec.x * 0.5 + 0.5) * viewW;
			const oy = (-projVec.y * 0.5 + 0.5) * viewH;
			bubbleKey += `;${occ.id}:${ox.toFixed(1)},${oy.toFixed(1)},${oVis ? 1 : 0}`;
			nextBubbles.push({
				id: occ.id,
				name: occ.name,
				message: occ.message,
				isSelf: false,
				x: ox,
				y: oy,
				visible: oVis
			});
		}

		const stairDefs: Array<{ id: 'north' | 'south'; label: string; x: number; z: number }> = [
			{ id: 'north', label: 'Tangga Utara', x: BUILDING_FOOTPRINT.northStair.x, z: BUILDING_FOOTPRINT.northStair.z },
			{ id: 'south', label: 'Tangga Selatan', x: BUILDING_FOOTPRINT.southStair.x, z: BUILDING_FOOTPRINT.southStair.z }
		];
		const nextStairPins = [];
		let stairKey = '';
		for (const st of stairDefs) {
			projVec.set(st.x, 1.5, st.z);
			projVec.project(camera);
			const sVis = projVec.z > -1 && projVec.z < 1;
			const sx = (projVec.x * 0.5 + 0.5) * viewW;
			const sy = (-projVec.y * 0.5 + 0.5) * viewH;
			const vis = sVis && sx > -40 && sx < viewW + 40 && sy > -20 && sy < viewH + 20;
			stairKey += `${st.id}:${sx.toFixed(1)},${sy.toFixed(1)},${vis ? 1 : 0};`;
			nextStairPins.push({
				id: st.id,
				label: st.label,
				x: sx,
				y: sy,
				visible: vis
			});
		}

		if (roomKey !== lastRoomPinKey) {
			lastRoomPinKey = roomKey;
			roomPins = nextRoomPins;
		}
		if (bubbleKey !== lastBubblePinKey) {
			lastBubblePinKey = bubbleKey;
			bubblePins = nextBubbles;
		}
		if (stairKey !== lastStairPinKey) {
			lastStairPinKey = stairKey;
			stairPins = nextStairPins;
		}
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
			if (containerEl && camera && raycaster && pointerVec) {
				const rect = containerEl.getBoundingClientRect();
				pointerVec.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
				pointerVec.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
				raycaster.setFromCamera(pointerVec, camera);
				const hits = raycaster.intersectObjects(Array.from(roomFloorMeshes.values()), false);
				const hitCode = hits.length > 0 ? ((hits[0].object.userData?.roomCode as string) ?? null) : null;
				if (hitCode !== hoveredRoomCode) {
					hoveredRoomCode = hitCode;
					updateRoomHighlights();
					requestRender(false);
				}
			}
			return;
		}
		const dx = event.clientX - lastX;
		const dy = event.clientY - lastY;
		lastX = event.clientX;
		lastY = event.clientY;
		if (!pointerMoved && Math.hypot(event.clientX - downX, event.clientY - downY) > 8) {
			pointerMoved = true;
		}
		if (pointerMoved) {
			targetAzimuth -= dx * 0.0065;
			targetPolar = Math.min(1.32, Math.max(0.45, targetPolar + dy * 0.005));
			requestRender(false);
		}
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
			if (keysDown.has(event.code)) return;
			keysDown.add(event.code);
			requestRender(false);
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
		const m = mat as THREE.Material & {
			map?: THREE.Texture | null;
			bumpMap?: THREE.Texture | null;
			emissiveMap?: THREE.Texture | null;
		};
		if (m.map && !m.map.userData?.shared) m.map.dispose();
		if (m.bumpMap && !m.bumpMap.userData?.shared) m.bumpMap.dispose();
		if (m.emissiveMap && !m.emissiveMap.userData?.shared) m.emissiveMap.dispose();
		mat.dispose();
	}
</script>

<div
	class="diorama-stage"
	class:is-compact={compact}
	class:is-hero={heroMode}
	class:is-hovering-room={Boolean(hoveredRoomCode)}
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
			style:--controls-right={insetRightPx > 0 ? `${insetRightPx + 16}px` : '248px'}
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
					onpointerdown={() => {
						touchPadDir.dz = -1;
						requestRender(false);
					}}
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
						onpointerdown={() => {
							touchPadDir.dx = -1;
							requestRender(false);
						}}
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
						onpointerdown={() => {
							touchPadDir.dz = 1;
							requestRender(false);
						}}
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
						onpointerdown={() => {
							touchPadDir.dx = 1;
							requestRender(false);
						}}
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

	.diorama-stage.is-hovering-room:not(:active) {
		cursor: pointer;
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
		gap: 4px;
		padding: 2px 6px;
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
