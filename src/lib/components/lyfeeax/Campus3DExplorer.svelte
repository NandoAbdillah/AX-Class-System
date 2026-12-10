<script lang="ts">
	import { onMount } from 'svelte';
	import type * as THREE from 'three';
	import type { TwinRoom } from '#lib/components/lyfeeax/IsometricCampusTwin.svelte';
	import AvatarCustomizerModal from '#lib/components/lyfeeax/AvatarCustomizerModal.svelte';
	import ChibiMiniAvatar from '#lib/components/lyfeeax/ChibiMiniAvatar.svelte';
	import {
		buildAvatarTextureSet,
		disposeAvatarTextureSet,
		type AvatarTextureSet
	} from '#lib/campus3d/avatarSpriteBuilder.ts';
	import {
		buildCollisionGridFromObject,
		createFallbackCollisionGrid,
		findNearestWalkable,
		resolveCircleMove,
		type CollisionGrid
	} from '#lib/campus3d/collisionGrid.ts';
	import {
		createCampusEnvironment,
		createChibiActor,
		createClickTargetMarker,
		createDustPool,
		createTokenProp,
		createZoneBeacon,
		type CampusEnvironmentHandle,
		type ChibiActorHandle,
		type ClickTargetMarkerHandle,
		type DustPoolHandle,
		type TokenPropHandle,
		type ZoneBeaconHandle
	} from '#lib/campus3d/sceneBuilder.ts';
	import type { ActiveInteraction, CameraMode, CampusNpc, CampusZone } from '#lib/campus3d/types.ts';
	import {
		BUILDING_TARGET_SPAN,
		CAMPUS_NPCS,
		CAMPUS_ZONES,
		COLLECTIBLE_TOKENS,
		GRAVITY,
		JUMP_VELOCITY,
		PLAYER_HEIGHT,
		PLAYER_RADIUS,
		PLAYER_START,
		SPRINT_SPEED,
		WALK_SPEED,
		WORLD_HALF_EXTENT
	} from '#lib/campus3d/worldData.ts';
	import { BUILDING_ASSET } from '#lib/studio/data/assetManifest.ts';
	import { subscribeFrame } from '#lib/studio/engine/rafLoop.ts';
	import { playSfx, setSfxEnabled } from '#lib/studio/engine/sfx.ts';
	import { DEFAULT_AVATAR } from '#lib/studio/stores/studio.svelte.ts';
	import type { AvatarConfig, ExpressionId, Gender, OutfitId } from '#lib/studio/types.ts';

	type ThreeModule = typeof import('three');
	type GlbStatus = 'loading' | 'ready' | 'error';

	interface Props {
		rooms?: TwinRoom[];
		initialAvatar?: Partial<AvatarConfig> | Record<string, unknown> | null;
		isLoggedIn?: boolean;
		onselectroom?: (room: TwinRoom) => void;
	}

	let {
		rooms = [],
		initialAvatar = null,
		isLoggedIn = false,
		onselectroom
	}: Props = $props();

	const TAU = Math.PI * 2;
	const FOV = 42;
	const BYTES_PER_MB = 1024 * 1024;
	const FALLBACK_MB = 43.4;

	const QUICK_EMOTES: { id: ExpressionId; emoji: string; label: string }[] = [
		{ id: 'happy', emoji: '😊', label: 'Ceria' },
		{ id: 'thinking', emoji: '🤔', label: 'Berpikir' },
		{ id: 'shy', emoji: '😳', label: 'Malu' },
		{ id: 'neutral', emoji: '🙂', label: 'Santai' }
	];

	let rootEl = $state<HTMLDivElement>();
	let stageEl = $state<HTMLDivElement>();
	let canvasEl = $state<HTMLCanvasElement>();

	let avatarConfig = $state<AvatarConfig>({ ...DEFAULT_AVATAR });
	let avatarModalOpen = $state(false);
	let avatarLoading = $state(false);

	let glbStatus = $state<GlbStatus>('loading');
	let glbPercent = $state(0);
	let glbLoadedMB = $state(0);
	let glbTotalMB = $state(0);

	let cameraMode = $state<CameraMode>('follow');
	let sfxOn = $state(false);
	let isFullscreen = $state(false);
	let showPad = $state(false);

	let playerX = $state(PLAYER_START.x);
	let playerZ = $state(PLAYER_START.z);
	let playerYaw = $state(Math.PI);

	let discoveredIds = $state<string[]>([]);
	let collectedIds = $state<string[]>([]);
	let scoreXp = $state(0);
	let elapsedSecDisplay = $state(0);
	let missionComplete = $state(false);

	let nearZone = $state<CampusZone | null>(null);
	let nearNpc = $state<CampusNpc | null>(null);
	let activeInteraction = $state<ActiveInteraction | null>(null);
	let toastMessage = $state('');
	let emoteBubble = $state('');

	let three: ThreeModule | null = null;
	let renderer: THREE.WebGLRenderer | null = null;
	let scene: THREE.Scene | null = null;
	let camera: THREE.PerspectiveCamera | null = null;
	let hemisphere: THREE.HemisphereLight | null = null;
	let keyLight: THREE.DirectionalLight | null = null;
	let fillLight: THREE.DirectionalLight | null = null;

	let envHandle: CampusEnvironmentHandle | null = null;
	let buildingGroup: THREE.Group | null = null;
	let buildingRoot: THREE.Object3D | null = null;
	let playerHandle: ChibiActorHandle | null = null;
	let playerTextureSet: AvatarTextureSet | null = null;
	let npcHandles: { npc: CampusNpc; actor: ChibiActorHandle; tex: AvatarTextureSet | null }[] = [];
	let zoneHandles: { zone: CampusZone; beacon: ZoneBeaconHandle }[] = [];
	let tokenHandles: { token: (typeof COLLECTIBLE_TOKENS)[number]; prop: TokenPropHandle }[] = [];
	let clickMarker: ClickTargetMarkerHandle | null = null;
	let dustPool: DustPoolHandle | null = null;

	let collisionGrid: CollisionGrid = createFallbackCollisionGrid();

	let resizeObserver: ResizeObserver | null = null;
	let intersectionObserver: IntersectionObserver | null = null;
	let themeObserver: MutationObserver | null = null;
	let unsubscribeFrame: (() => void) | null = null;

	let disposed = false;
	let visible = true;
	let reducedMotion = false;
	let viewWidth = 1;
	let viewHeight = 1;

	// Physics & camera mutable simulation vars (non-reactive for 60fps loop)
	let simX = PLAYER_START.x;
	let simZ = PLAYER_START.z;
	let simYaw = Math.PI;
	let simJumpY = 0;
	let simJumpVel = 0;
	let walkTarget: { x: number; z: number } | null = null;
	let dustAccum = 0;
	let totalElapsedSec = 0;
	let runStartSec = 0;
	let buildingScaleProgress = 1;
	let buildingPopIn = false;

	let camAzimuth = 0.22;
	let targetCamAzimuth = 0.22;
	let camPolar = 0.88;
	let targetCamPolar = 0.88;
	let camRadius = 12.5;
	let targetCamRadius = 12.5;
	let camLookX = PLAYER_START.x;
	let camLookY = 1.1;
	let camLookZ = PLAYER_START.z;

	let pointerDown = false;
	let pointerMoved = false;
	let downX = 0;
	let downY = 0;
	let lastX = 0;
	let lastY = 0;

	const pressedKeys = new Set<string>();
	const padDir = { up: false, down: false, left: false, right: false };

	let toastTimer: ReturnType<typeof setTimeout> | null = null;
	let emoteTimer: ReturnType<typeof setTimeout> | null = null;
	let avatarBuildNonce = 0;

	const discoveredSet = $derived(new Set(discoveredIds));
	const collectedSet = $derived(new Set(collectedIds));

	const activeZoneRooms = $derived.by(() => {
		if (!activeInteraction || activeInteraction.kind !== 'zone') return [];
		const fp = activeInteraction.zone.floorParam;
		if (fp === 'auditorium') {
			return rooms.filter((r) => r.tipe_ruang === 'auditorium');
		}
		return rooms.filter((r) => String(r.lantai) === fp && r.tipe_ruang !== 'auditorium');
	});

	const activeZoneOpenCount = $derived(
		activeZoneRooms.filter((r) => r.status_ruang === 'kosong').length
	);

	function currentDocTheme(): 'light' | 'dark' {
		if (typeof document === 'undefined') return 'light';
		return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
	}

	function resolveInitialAvatar(): AvatarConfig {
		let localCfg: Partial<AvatarConfig> | null = null;
		if (typeof localStorage !== 'undefined') {
			try {
				const raw = localStorage.getItem('lyfeeax-avatar');
				if (raw) localCfg = JSON.parse(raw) as Partial<AvatarConfig>;
			} catch {}
		}
		return {
			...DEFAULT_AVATAR,
			...(localCfg ?? {}),
			...(initialAvatar && typeof initialAvatar === 'object'
				? (initialAvatar as Partial<AvatarConfig>)
				: {})
		};
	}

	function showToast(msg: string): void {
		toastMessage = msg;
		if (toastTimer) clearTimeout(toastTimer);
		toastTimer = setTimeout(() => {
			toastMessage = '';
		}, 2800);
	}

	function showEmoteBubble(msg: string): void {
		emoteBubble = msg;
		if (emoteTimer) clearTimeout(emoteTimer);
		emoteTimer = setTimeout(() => {
			emoteBubble = '';
		}, 2400);
	}

	function formatTime(totalSec: number): string {
		const m = Math.floor(totalSec / 60);
		const s = Math.floor(totalSec % 60);
		return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
	}

	function worldToMini(x: number, z: number): { x: number; y: number } {
		const normX = (x + WORLD_HALF_EXTENT) / (WORLD_HALF_EXTENT * 2);
		const normY = (z + WORLD_HALF_EXTENT) / (WORLD_HALF_EXTENT * 2);
		return {
			x: Math.max(4, Math.min(96, normX * 100)),
			y: Math.max(4, Math.min(96, normY * 100))
		};
	}

	onMount(() => {
		disposed = false;
		avatarConfig = resolveInitialAvatar();
		reducedMotion =
			typeof window !== 'undefined' &&
			window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		showPad = typeof window !== 'undefined' && window.innerWidth <= 760;

		void setupScene();

		themeObserver = new MutationObserver(() => {
			applyTheme(currentDocTheme());
		});
		themeObserver.observe(document.documentElement, {
			attributes: true,
			attributeFilter: ['data-theme']
		});

		window.addEventListener('keydown', handleKeyDown);
		window.addEventListener('keyup', handleKeyUp);
		window.addEventListener('blur', handleWindowBlur);
		document.addEventListener('fullscreenchange', handleFullscreenChange);

		return () => {
			disposed = true;
			if (toastTimer) clearTimeout(toastTimer);
			if (emoteTimer) clearTimeout(emoteTimer);
			unsubscribeFrame?.();
			unsubscribeFrame = null;
			resizeObserver?.disconnect();
			resizeObserver = null;
			intersectionObserver?.disconnect();
			intersectionObserver = null;
			themeObserver?.disconnect();
			themeObserver = null;
			window.removeEventListener('keydown', handleKeyDown);
			window.removeEventListener('keyup', handleKeyUp);
			window.removeEventListener('blur', handleWindowBlur);
			document.removeEventListener('fullscreenchange', handleFullscreenChange);
			stageEl?.removeEventListener('wheel', handleWheel);

			disposeAvatarTextureSet(playerTextureSet);
			playerTextureSet = null;
			playerHandle?.dispose();
			for (const entry of npcHandles) {
				disposeAvatarTextureSet(entry.tex);
				entry.actor.dispose();
			}
			npcHandles = [];
			for (const z of zoneHandles) z.beacon.dispose();
			zoneHandles = [];
			for (const t of tokenHandles) t.prop.dispose();
			tokenHandles = [];
			clickMarker?.dispose();
			dustPool?.dispose();
			envHandle?.dispose();
			disposeBuilding();
			scene?.clear();
			scene = null;
			camera = null;
			renderer?.dispose();
			renderer = null;
			three = null;
		};
	});

	async function setupScene(): Promise<void> {
		if (!canvasEl || !stageEl) return;

		try {
			three = await import('three');
		} catch (err) {
			console.error('Gagal memuat three.js:', err);
			glbStatus = 'error';
			return;
		}
		if (disposed || !canvasEl || !stageEl) return;

		const rect = stageEl.getBoundingClientRect();
		viewWidth = Math.max(1, rect.width);
		viewHeight = Math.max(1, rect.height);

		try {
			renderer = new three.WebGLRenderer({
				canvas: canvasEl,
				antialias: true,
				powerPreference: 'high-performance'
			});
		} catch (err) {
			console.error('WebGL tidak tersedia:', err);
			glbStatus = 'error';
			return;
		}

		renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
		renderer.outputColorSpace = three.SRGBColorSpace;
		renderer.setSize(viewWidth, viewHeight, false);

		scene = new three.Scene();
		camera = new three.PerspectiveCamera(FOV, viewWidth / viewHeight, 0.1, 220);

		hemisphere = new three.HemisphereLight(0xdbeafe, 0x3b4d6e, 1.1);
		keyLight = new three.DirectionalLight(0xfffdf6, 1.85);
		keyLight.position.set(16, 28, 18);
		fillLight = new three.DirectionalLight(0xf26b30, 0.55);
		fillLight.position.set(-16, 12, -14);
		scene.add(hemisphere, keyLight, fillLight);

		envHandle = createCampusEnvironment(three);
		scene.add(envHandle.group);

		buildingGroup = new three.Group();
		scene.add(buildingGroup);

		for (const zone of CAMPUS_ZONES) {
			const beacon = createZoneBeacon(three, zone);
			scene.add(beacon.group);
			zoneHandles.push({ zone, beacon });
		}

		for (const token of COLLECTIBLE_TOKENS) {
			const prop = createTokenProp(three, token);
			scene.add(prop.group);
			tokenHandles.push({ token, prop });
		}

		clickMarker = createClickTargetMarker(three);
		scene.add(clickMarker.group);

		dustPool = createDustPool(three, 14);
		scene.add(dustPool.group);

		playerHandle = createChibiActor(three, PLAYER_HEIGHT);
		playerHandle.root.position.set(simX, 0, simZ);
		scene.add(playerHandle.root);

		for (const npc of CAMPUS_NPCS) {
			const actor = createChibiActor(three, PLAYER_HEIGHT * 0.96);
			actor.root.position.set(npc.position.x, 0, npc.position.z);
			scene.add(actor.root);
			npcHandles.push({ npc, actor, tex: null });
		}

		applyTheme(currentDocTheme());
		updateCameraPosition();

		resizeObserver = new ResizeObserver(handleResize);
		resizeObserver.observe(stageEl);

		intersectionObserver = new IntersectionObserver(
			(entries) => {
				visible = entries[0]?.isIntersecting ?? true;
			},
			{ threshold: 0.05 }
		);
		intersectionObserver.observe(stageEl);

		stageEl.addEventListener('wheel', handleWheel, { passive: false });

		unsubscribeFrame = subscribeFrame(frame);

		void refreshPlayerTextures(avatarConfig);
		void loadNpcTextures();
		void loadBuildingGlb();
	}

	async function refreshPlayerTextures(cfg: AvatarConfig): Promise<void> {
		if (!three || !playerHandle || disposed) return;
		const nonce = ++avatarBuildNonce;
		avatarLoading = true;
		try {
			const nextSet = await buildAvatarTextureSet(three, cfg);
			if (disposed || nonce !== avatarBuildNonce) {
				disposeAvatarTextureSet(nextSet);
				return;
			}
			const prev = playerTextureSet;
			playerTextureSet = nextSet;
			playerHandle.setTextures(nextSet);
			disposeAvatarTextureSet(prev);
		} finally {
			if (nonce === avatarBuildNonce) avatarLoading = false;
		}
	}

	async function loadNpcTextures(): Promise<void> {
		if (!three || disposed) return;
		for (const entry of npcHandles) {
			if (disposed) return;
			const set = await buildAvatarTextureSet(three, entry.npc.avatar);
			if (disposed) {
				disposeAvatarTextureSet(set);
				return;
			}
			entry.tex = set;
			entry.actor.setTextures(set);
		}
	}

	async function loadBuildingGlb(): Promise<void> {
		if (!three || !buildingGroup || disposed) return;
		glbStatus = 'loading';
		glbPercent = 0;
		glbLoadedMB = 0;
		glbTotalMB = 0;

		try {
			const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
			if (disposed) return;
			const loader = new GLTFLoader();
			loader.load(
				BUILDING_ASSET.src,
				(gltf) => {
					if (disposed || !three || !buildingGroup) {
						disposeObjectTree(gltf.scene);
						return;
					}
					mountBuilding(gltf.scene);
				},
				(event: ProgressEvent) => {
					const loaded = event.loaded || 0;
					const total = event.total || 0;
					glbLoadedMB = loaded / BYTES_PER_MB;
					glbTotalMB = total / BYTES_PER_MB;
					glbPercent = total > 0 ? Math.min(100, (loaded / total) * 100) : 0;
				},
				(error: unknown) => {
					console.error('Gagal memuat A10.glb di beranda:', error);
					glbStatus = 'error';
				}
			);
		} catch (err) {
			console.error('GLTFLoader gagal dimuat:', err);
			glbStatus = 'error';
		}
	}

	function mountBuilding(root: THREE.Object3D): void {
		if (!three || !buildingGroup) return;
		disposeBuilding();

		const rawBox = new three.Box3().setFromObject(root);
		const rawSize = rawBox.getSize(new three.Vector3());
		const rawCenter = rawBox.getCenter(new three.Vector3());
		const maxHoriz = Math.max(rawSize.x, rawSize.z) || 1;
		const uniformScale = BUILDING_TARGET_SPAN / maxHoriz;

		root.scale.setScalar(uniformScale);
		root.position.set(
			-rawCenter.x * uniformScale,
			-rawBox.min.y * uniformScale + 0.01,
			-rawCenter.z * uniformScale
		);

		buildingRoot = root;
		buildingGroup.add(root);

		collisionGrid = buildCollisionGridFromObject(three, root, 64);

		buildingScaleProgress = reducedMotion ? 1 : 0.92;
		buildingPopIn = !reducedMotion;
		buildingGroup.scale.setScalar(buildingScaleProgress);

		glbStatus = 'ready';
		showToast('Model 3D Gedung A10.glb siap dijelajahi!');
	}

	function disposeBuilding(): void {
		if (buildingRoot) {
			disposeObjectTree(buildingRoot);
			buildingRoot = null;
		}
	}

	function disposeObjectTree(root: THREE.Object3D): void {
		root.traverse((child) => {
			const mesh = child as THREE.Mesh;
			if (mesh.geometry) mesh.geometry.dispose();
			const material = mesh.material;
			if (Array.isArray(material)) {
				for (const mat of material) disposeMaterial(mat);
			} else if (material) {
				disposeMaterial(material);
			}
		});
		root.removeFromParent();
	}

	function disposeMaterial(material: THREE.Material): void {
		for (const val of Object.values(material)) {
			const tex = val as { isTexture?: boolean; dispose?: () => void } | null;
			if (tex?.isTexture && typeof tex.dispose === 'function') tex.dispose();
		}
		material.dispose();
	}

	function applyTheme(theme: 'light' | 'dark'): void {
		if (!scene || !three || !hemisphere || !keyLight || !fillLight) return;
		envHandle?.updateTheme(theme);

		if (theme === 'dark') {
			scene.background = new three.Color(0x0b101b);
			scene.fog = new three.FogExp2(0x0b101b, 0.011);
			hemisphere.color.setHex(0x6d9cf8);
			hemisphere.groundColor.setHex(0x0b101b);
			hemisphere.intensity = 1.0;
			keyLight.color.setHex(0xcbe2ff);
			keyLight.intensity = 1.45;
			fillLight.color.setHex(0xf26b30);
			fillLight.intensity = 0.72;
		} else {
			scene.background = new three.Color(0xdfe9f5);
			scene.fog = new three.FogExp2(0xdfe9f5, 0.0085);
			hemisphere.color.setHex(0xeaf4ff);
			hemisphere.groundColor.setHex(0x8899b3);
			hemisphere.intensity = 1.15;
			keyLight.color.setHex(0xfffdf6);
			keyLight.intensity = 1.85;
			fillLight.color.setHex(0xc84b15);
			fillLight.intensity = 0.55;
		}
	}

	function handleResize(entries: ResizeObserverEntry[]): void {
		const entry = entries[0];
		if (!entry || !camera || !renderer) return;
		const { width, height } = entry.contentRect;
		if (width < 1 || height < 1) return;
		viewWidth = width;
		viewHeight = height;
		camera.aspect = width / height;
		camera.updateProjectionMatrix();
		renderer.setSize(width, height, false);
	}

	function shortestAngleDelta(delta: number): number {
		return (((delta + Math.PI) % TAU) + TAU) % TAU - Math.PI;
	}

	function clamp(val: number, min: number, max: number): number {
		return Math.min(max, Math.max(min, val));
	}

	function updateCameraPosition(): void {
		if (!camera) return;
		const sinPolar = Math.sin(camPolar);
		const cx = camLookX + camRadius * sinPolar * Math.sin(camAzimuth);
		const cy = Math.max(0.6, camLookY + camRadius * Math.cos(camPolar));
		const cz = camLookZ + camRadius * sinPolar * Math.cos(camAzimuth);
		camera.position.set(cx, cy, cz);
		camera.lookAt(camLookX, camLookY, camLookZ);
	}

	function frame(dtMs: number): void {
		if (disposed || !renderer || !scene || !camera) return;
		if (!visible || document.hidden) return;
		const dt = Math.min(dtMs, 50) / 1000;
		if (dt <= 0) return;

		totalElapsedSec += dt;
		if (!missionComplete) {
			const nextSec = Math.floor(totalElapsedSec - runStartSec);
			if (nextSec !== elapsedSecDisplay) elapsedSecDisplay = nextSec;
		}

		// Building pop-in settle
		if (buildingPopIn && buildingGroup) {
			buildingScaleProgress = Math.min(1, buildingScaleProgress + dt * 0.48);
			buildingGroup.scale.setScalar(buildingScaleProgress);
			if (buildingScaleProgress >= 1) buildingPopIn = false;
		}

		// Keyboard + virtual D-pad input relative to camera azimuth
		let inputForward = 0;
		let inputRight = 0;
		if (pressedKeys.has('KeyW') || pressedKeys.has('ArrowUp') || padDir.up) inputForward += 1;
		if (pressedKeys.has('KeyS') || pressedKeys.has('ArrowDown') || padDir.down) inputForward -= 1;
		if (pressedKeys.has('KeyD') || pressedKeys.has('ArrowRight') || padDir.right) inputRight += 1;
		if (pressedKeys.has('KeyA') || pressedKeys.has('ArrowLeft') || padDir.left) inputRight -= 1;

		let moveX = 0;
		let moveZ = 0;
		const hasManualInput = inputForward !== 0 || inputRight !== 0;

		if (hasManualInput) {
			walkTarget = null;
			clickMarker?.hide();

			// Camera looks from (sin(az), cos(az)) toward target, so forward on screen is (-sin(az), -cos(az))
			const fwdX = -Math.sin(camAzimuth);
			const fwdZ = -Math.cos(camAzimuth);
			const rightX = Math.cos(camAzimuth);
			const rightZ = -Math.sin(camAzimuth);

			moveX = fwdX * inputForward + rightX * inputRight;
			moveZ = fwdZ * inputForward + rightZ * inputRight;
			const len = Math.hypot(moveX, moveZ) || 1;
			moveX /= len;
			moveZ /= len;
		} else if (walkTarget) {
			const dx = walkTarget.x - simX;
			const dz = walkTarget.z - simZ;
			const dist = Math.hypot(dx, dz);
			if (dist < 0.24) {
				walkTarget = null;
				clickMarker?.hide();
			} else {
				moveX = dx / dist;
				moveZ = dz / dist;
			}
		}

		const sprinting = pressedKeys.has('ShiftLeft') || pressedKeys.has('ShiftRight');
		const speed = sprinting ? SPRINT_SPEED : WALK_SPEED;
		const isMoving = moveX !== 0 || moveZ !== 0;

		if (isMoving) {
			const nextX = simX + moveX * speed * dt;
			const nextZ = simZ + moveZ * speed * dt;
			const resolved = resolveCircleMove(
				collisionGrid,
				simX,
				simZ,
				nextX,
				nextZ,
				PLAYER_RADIUS,
				WORLD_HALF_EXTENT
			);
			const actuallyMoved = Math.hypot(resolved.x - simX, resolved.z - simZ);
			simX = resolved.x;
			simZ = resolved.z;

			if (walkTarget && actuallyMoved < 0.002) {
				walkTarget = null;
				clickMarker?.hide();
			}

			const desiredYaw = Math.atan2(moveX, moveZ);
			simYaw += shortestAngleDelta(desiredYaw - simYaw) * Math.min(1, dt * 14);

			if (simJumpY <= 0.01 && !reducedMotion) {
				dustAccum += dt * (sprinting ? 11 : 6.5);
				if (dustAccum >= 1) {
					dustAccum = 0;
					dustPool?.spawn(simX, simZ, 1);
				}
			}
		}

		// Jump physics
		if (simJumpY > 0 || simJumpVel > 0) {
			simJumpY += simJumpVel * dt;
			simJumpVel -= GRAVITY * dt;
			if (simJumpY <= 0) {
				simJumpY = 0;
				simJumpVel = 0;
			}
		}

		// Sync reactive coords cleanly only when changed meaningfully
		if (Math.abs(simX - playerX) > 0.05) playerX = simX;
		if (Math.abs(simZ - playerZ) > 0.05) playerZ = simZ;
		if (Math.abs(shortestAngleDelta(simYaw - playerYaw)) > 0.04) playerYaw = simYaw;

		// Proximity checks for zones, NPCs, tokens
		checkProximity();

		// Update 3D props & actors
		if (playerHandle) {
			playerHandle.root.position.set(simX, 0, simZ);
			playerHandle.updateVisual(dt, {
				cameraAzimuth: camAzimuth,
				yaw: simYaw,
				speedRatio: isMoving ? (sprinting ? 1.5 : 1.0) : 0,
				jumpY: simJumpY,
				isMoving,
				reducedMotion
			});
		}

		for (const entry of npcHandles) {
			const dx = simX - entry.npc.position.x;
			const dz = simZ - entry.npc.position.z;
			const dist = Math.hypot(dx, dz);
			const faceYaw = dist < 4.5 ? Math.atan2(dx, dz) : entry.npc.yaw;
			entry.actor.updateVisual(dt, {
				cameraAzimuth: camAzimuth,
				yaw: faceYaw,
				speedRatio: 0,
				jumpY: 0,
				isMoving: false,
				reducedMotion
			});
		}

		for (const z of zoneHandles) {
			z.beacon.update(totalElapsedSec);
		}
		for (const t of tokenHandles) {
			t.prop.update(totalElapsedSec);
		}
		clickMarker?.update(dt);
		dustPool?.update(dt);

		// Smooth camera spring
		const camK = reducedMotion ? 1 : 1 - Math.exp(-dt * 10);
		camAzimuth += shortestAngleDelta(targetCamAzimuth - camAzimuth) * camK;
		camPolar += (targetCamPolar - camPolar) * camK;
		camRadius += (targetCamRadius - camRadius) * camK;

		const goalLookX = cameraMode === 'follow' ? simX : 0;
		const goalLookY = cameraMode === 'follow' ? 1.05 + simJumpY * 0.25 : 2.2;
		const goalLookZ = cameraMode === 'follow' ? simZ : 0;

		const lookK = reducedMotion ? 1 : 1 - Math.exp(-dt * 8.5);
		camLookX += (goalLookX - camLookX) * lookK;
		camLookY += (goalLookY - camLookY) * lookK;
		camLookZ += (goalLookZ - camLookZ) * lookK;

		updateCameraPosition();
		renderer.render(scene, camera);
	}

	function checkProximity(): void {
		let closestZone: CampusZone | null = null;
		let closestZoneDist = Infinity;

		for (const item of zoneHandles) {
			const d = Math.hypot(simX - item.zone.position.x, simZ - item.zone.position.z);
			const inside = d <= item.zone.radius;
			item.beacon.setHighlighted(inside);
			if (inside && d < closestZoneDist) {
				closestZoneDist = d;
				closestZone = item.zone;
			}
		}

		if (closestZone && !discoveredSet.has(closestZone.id)) {
			discoveredIds = [...discoveredIds, closestZone.id];
			scoreXp += closestZone.xp;
			const foundBeacon = zoneHandles.find((z) => z.zone.id === closestZone?.id);
			foundBeacon?.beacon.setDiscovered(true);
			playSfx('success');
			showToast(`Zona ditemukan: ${closestZone.title} (+${closestZone.xp} XP)`);
			checkCompletion();
		}

		if (nearZone?.id !== closestZone?.id) {
			nearZone = closestZone;
		}

		let closestNpc: CampusNpc | null = null;
		let closestNpcDist = Infinity;
		for (const entry of npcHandles) {
			const d = Math.hypot(simX - entry.npc.position.x, simZ - entry.npc.position.z);
			if (d <= entry.npc.radius && d < closestNpcDist) {
				closestNpcDist = d;
				closestNpc = entry.npc;
			}
		}
		if (nearNpc?.id !== closestNpc?.id) {
			nearNpc = closestNpc;
		}

		// Collect tokens automatically on touch
		for (const item of tokenHandles) {
			if (collectedSet.has(item.token.id)) continue;
			const d = Math.hypot(simX - item.token.position.x, simZ - item.token.position.z);
			if (d <= 1.25) {
				collectedIds = [...collectedIds, item.token.id];
				scoreXp += item.token.xp;
				item.prop.setCollected(true);
				playSfx('equip');
				showToast(`${item.token.label} terkumpul! (+${item.token.xp} XP)`);
				checkCompletion();
			}
		}
	}

	function checkCompletion(): void {
		if (
			!missionComplete &&
			discoveredIds.length === CAMPUS_ZONES.length &&
			collectedIds.length === COLLECTIBLE_TOKENS.length
		) {
			missionComplete = true;
			playSfx('success');
			showToast('Semua zona & Token A10 selesai dikumpulkan!');
		}
	}

	function triggerJump(): void {
		if (simJumpY <= 0.02) {
			simJumpVel = JUMP_VELOCITY;
			dustPool?.spawn(simX, simZ, 3);
			playSfx('whoosh');
		}
	}

	function triggerInteract(): void {
		if (nearNpc) {
			if (activeInteraction?.kind === 'npc' && activeInteraction.npc.id === nearNpc.id) {
				const nextIdx = activeInteraction.lineIndex + 1;
				if (nextIdx >= nearNpc.lines.length) {
					activeInteraction = null;
				} else {
					activeInteraction = { kind: 'npc', npc: nearNpc, lineIndex: nextIdx };
					playSfx('type');
				}
			} else {
				activeInteraction = { kind: 'npc', npc: nearNpc, lineIndex: 0 };
				playSfx('click');
			}
			return;
		}

		if (nearZone) {
			if (activeInteraction?.kind === 'zone' && activeInteraction.zone.id === nearZone.id) {
				activeInteraction = null;
			} else {
				activeInteraction = { kind: 'zone', zone: nearZone };
				playSfx('click');
			}
		}
	}

	function walkToPoint(tx: number, tz: number): void {
		const target = findNearestWalkable(
			collisionGrid,
			tx,
			tz,
			PLAYER_RADIUS,
			WORLD_HALF_EXTENT
		);
		walkTarget = target;
		clickMarker?.trigger(target.x, target.z);
	}

	function handleKeyDown(event: KeyboardEvent): void {
		if (avatarModalOpen) return;
		const active = document.activeElement as HTMLElement | null;
		if (
			active &&
			(active.tagName === 'INPUT' ||
				active.tagName === 'TEXTAREA' ||
				active.tagName === 'SELECT' ||
				active.isContentEditable)
		) {
			return;
		}

		const code = event.code;
		const isNavKey =
			code === 'KeyW' ||
			code === 'KeyA' ||
			code === 'KeyS' ||
			code === 'KeyD' ||
			code === 'ArrowUp' ||
			code === 'ArrowDown' ||
			code === 'ArrowLeft' ||
			code === 'ArrowRight' ||
			code === 'Space' ||
			code === 'ShiftLeft' ||
			code === 'ShiftRight';

		const stageFocused = Boolean(
			rootEl && (rootEl.contains(document.activeElement) || isFullscreen)
		);

		if (
			stageFocused &&
			(code === 'ArrowUp' ||
				code === 'ArrowDown' ||
				code === 'ArrowLeft' ||
				code === 'ArrowRight' ||
				code === 'Space')
		) {
			event.preventDefault();
		}

		if (isNavKey) {
			pressedKeys.add(code);
		}

		if (code === 'Space' && stageFocused) {
			triggerJump();
		} else if ((code === 'KeyE' || code === 'Enter') && (nearNpc || nearZone) && stageFocused) {
			event.preventDefault();
			triggerInteract();
		} else if (code === 'Escape' && activeInteraction) {
			activeInteraction = null;
		}
	}

	function handleKeyUp(event: KeyboardEvent): void {
		pressedKeys.delete(event.code);
	}

	function handleWindowBlur(): void {
		pressedKeys.clear();
		padDir.up = false;
		padDir.down = false;
		padDir.left = false;
		padDir.right = false;
	}

	function handlePointerDown(event: PointerEvent): void {
		if (event.button !== 0) return;
		if ((event.target as HTMLElement).closest('button, a, .hud-panel, .minimap-card')) return;
		stageEl?.focus();
		pointerDown = true;
		pointerMoved = false;
		downX = event.clientX;
		downY = event.clientY;
		lastX = event.clientX;
		lastY = event.clientY;
		(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
	}

	function handlePointerMove(event: PointerEvent): void {
		if (!pointerDown) return;
		const dx = event.clientX - lastX;
		const dy = event.clientY - lastY;
		lastX = event.clientX;
		lastY = event.clientY;

		if (Math.hypot(event.clientX - downX, event.clientY - downY) > 6) {
			pointerMoved = true;
		}

		if (pointerMoved) {
			targetCamAzimuth -= dx * 0.0065;
			targetCamPolar = clamp(targetCamPolar + dy * 0.0045, 0.38, 1.32);
		}
	}

	function handlePointerUp(event: PointerEvent): void {
		if (!pointerDown) return;
		pointerDown = false;
		const targetEl = event.currentTarget as HTMLElement;
		if (targetEl.hasPointerCapture(event.pointerId)) {
			targetEl.releasePointerCapture(event.pointerId);
		}

		if (!pointerMoved && three && camera && stageEl) {
			const rect = stageEl.getBoundingClientRect();
			const ndcX = ((event.clientX - rect.left) / rect.width) * 2 - 1;
			const ndcY = -((event.clientY - rect.top) / rect.height) * 2 + 1;

			const raycaster = new three.Raycaster();
			raycaster.setFromCamera(new three.Vector2(ndcX, ndcY), camera);
			const groundPlane = new three.Plane(new three.Vector3(0, 1, 0), 0);
			const hit = new three.Vector3();
			if (raycaster.ray.intersectPlane(groundPlane, hit)) {
				walkToPoint(hit.x, hit.z);
				playSfx('click');
			}
		}
	}

	function handleWheel(event: WheelEvent): void {
		event.preventDefault();
		targetCamRadius = clamp(targetCamRadius * (1 + event.deltaY * 0.001), 7.0, 34.0);
	}

	function toggleCameraMode(): void {
		cameraMode = cameraMode === 'follow' ? 'orbit' : 'follow';
		targetCamRadius = cameraMode === 'follow' ? 12.5 : 23.0;
		targetCamPolar = cameraMode === 'follow' ? 0.88 : 0.96;
		playSfx('click');
	}

	function toggleSfx(): void {
		sfxOn = !sfxOn;
		setSfxEnabled(sfxOn);
		if (sfxOn) playSfx('success');
	}

	function resetPosition(): void {
		simX = PLAYER_START.x;
		simZ = PLAYER_START.z;
		simYaw = Math.PI;
		simJumpY = 0;
		simJumpVel = 0;
		walkTarget = null;
		clickMarker?.hide();
		playerX = simX;
		playerZ = simZ;
		playerYaw = simYaw;
		cameraMode = 'follow';
		targetCamRadius = 12.5;
		targetCamAzimuth = 0.22;
		showToast('Avatar kembali ke Pintu Utama Gedung A10.');
		playSfx('click');
	}

	function replayMinigame(): void {
		discoveredIds = [];
		collectedIds = [];
		scoreXp = 0;
		missionComplete = false;
		runStartSec = totalElapsedSec;
		elapsedSecDisplay = 0;
		activeInteraction = null;
		for (const z of zoneHandles) z.beacon.setDiscovered(false);
		for (const t of tokenHandles) t.prop.setCollected(false);
		resetPosition();
	}

	async function toggleFullscreen(): Promise<void> {
		if (!rootEl || typeof document === 'undefined') return;
		try {
			if (!document.fullscreenElement) {
				await rootEl.requestFullscreen();
			} else {
				await document.exitFullscreen();
			}
		} catch (err) {
			console.warn('Fullscreen tidak didukung:', err);
		}
	}

	function handleFullscreenChange(): void {
		isFullscreen = typeof document !== 'undefined' && document.fullscreenElement === rootEl;
	}

	function setGender(gender: Gender): void {
		if (avatarConfig.gender === gender) return;
		const next = { ...avatarConfig, gender };
		avatarConfig = next;
		persistLocalAvatar(next);
		void refreshPlayerTextures(next);
		playSfx('equip');
	}

	function setOutfit(outfit: OutfitId): void {
		if (avatarConfig.outfit === outfit) return;
		const next = { ...avatarConfig, outfit };
		avatarConfig = next;
		persistLocalAvatar(next);
		void refreshPlayerTextures(next);
		playSfx('equip');
	}

	function triggerQuickEmote(expr: ExpressionId, label: string, emoji: string): void {
		const next = { ...avatarConfig, expression: expr };
		avatarConfig = next;
		persistLocalAvatar(next);
		void refreshPlayerTextures(next);
		showEmoteBubble(`${emoji} ${label}!`);
		playSfx('equip');
	}

	function handleModalSaved(next: AvatarConfig): void {
		avatarConfig = { ...next };
		void refreshPlayerTextures(avatarConfig);
		showToast('Tampilan avatar 3D diperbarui.');
	}

	function persistLocalAvatar(cfg: AvatarConfig): void {
		if (typeof localStorage === 'undefined') return;
		try {
			localStorage.setItem('lyfeeax-avatar', JSON.stringify(cfg));
		} catch {}
	}

	function openRoomFloor(floorParam: CampusZone['floorParam']): void {
		if (!onselectroom) return;
		const match =
			floorParam === 'auditorium'
				? rooms.find((r) => r.tipe_ruang === 'auditorium')
				: rooms.find((r) => String(r.lantai) === floorParam && r.tipe_ruang !== 'auditorium');
		if (match) onselectroom(match);
	}
</script>

<div class="explorer" class:is-fullscreen={isFullscreen} bind:this={rootEl}>
	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
	<div
		class="explorer__stage"
		bind:this={stageEl}
		tabindex="0"
		role="application"
		aria-label="Peta 3D interaktif Gedung A10. Gunakan WASD atau klik lantai untuk menggerakkan avatar, seret untuk memutar kamera, dan tekan E untuk berinteraksi."
		onpointerdown={handlePointerDown}
		onpointermove={handlePointerMove}
		onpointerup={handlePointerUp}
		onpointercancel={handlePointerUp}
	>
		<canvas bind:this={canvasEl} class="explorer__canvas"></canvas>

		<!-- TOP HUD BAR -->
		<div class="hud-top">
			<div class="hud-top__left">
				<span class="hud-badge">PETA 3D · GEDUNG A10</span>
				{#if glbStatus === 'loading'}
					<span class="hud-pill hud-pill--loading font-mono">
						A10.glb {Math.round(glbPercent)}% ({glbLoadedMB.toFixed(1)}/{glbTotalMB > 0
							? glbTotalMB.toFixed(1)
							: FALLBACK_MB} MB)
					</span>
				{:else if glbStatus === 'ready'}
					<!-- <span class="hud-pill hud-pill--ready font-mono">A10.glb Aktif</span> -->
				{:else}
					<button type="button" class="hud-pill hud-pill--error" onclick={loadBuildingGlb}>
						Gagal muat GLB · Coba lagi
					</button>
				{/if}
				<!-- <span class="hud-pill font-mono hide-sm"> -->
					<!-- X {playerX >= 0 ? '+' : ''}{playerX.toFixed(1)} · Z {playerZ >= 0 ? '+' : ''}{playerZ.toFixed(1)} -->
				<!-- </span> -->
			</div>

			<div class="hud-top__right">
				<span class="hud-stat font-mono" title="Zona dijelajahi">
					Zona {discoveredIds.length}/{CAMPUS_ZONES.length}
				</span>
				<span class="hud-stat font-mono" title="Token AX terkumpul">
					Token {collectedIds.length}/{COLLECTIBLE_TOKENS.length}
				</span>
				<span class="hud-stat hud-stat--xp font-mono">{scoreXp} XP</span>

				<button type="button" class="hud-btn" onclick={toggleCameraMode}>
					{cameraMode === 'follow' ? 'Kamera: Ikuti' : 'Kamera: Orbit'}
				</button>
				<button type="button" class="hud-btn hide-sm" onclick={() => (showPad = !showPad)}>
					{showPad ? 'Sembunyi Pad' : 'Pad Sentuh'}
				</button>
				<button type="button" class="hud-btn" onclick={toggleSfx} aria-pressed={sfxOn}>
					{sfxOn ? 'SFX On' : 'SFX Off'}
				</button>
				<button type="button" class="hud-btn" onclick={resetPosition} title="Kembali ke Pintu Utama">
					Reset
				</button>
				<button type="button" class="hud-btn" onclick={toggleFullscreen}>
					{isFullscreen ? 'Keluar Penuh' : 'Layar Penuh'}
				</button>
			</div>
		</div>

		<!-- TOAST & EMOTE BUBBLE -->
		{#if toastMessage}
			<div class="hud-toast" role="status" aria-live="polite">{toastMessage}</div>
		{/if}

		{#if emoteBubble}
			<div class="hud-emote-bubble" aria-live="polite">{emoteBubble}</div>
		{/if}

		<!-- MISSION COMPLETE BANNER -->
		{#if missionComplete}
			<div class="hud-complete hud-panel" role="status">
				<div>
					<strong>Tur Mini-Game Gedung A10 Selesai!</strong>
					<p class="font-mono">
						{CAMPUS_ZONES.length} Zona · {COLLECTIBLE_TOKENS.length} Token · {scoreXp} XP · Waktu {formatTime(
							elapsedSecDisplay
						)}
					</p>
				</div>
				<button type="button" class="btn btn-primary btn-sm" onclick={replayMinigame}>
					Main Ulang Tur
				</button>
			</div>
		{/if}

		<!-- PROXIMITY ACTION PILL -->
		{#if (nearNpc || nearZone) && !activeInteraction}
			<button type="button" class="hud-prompt" onclick={triggerInteract}>
				<span class="hud-prompt__key font-mono">E</span>
				<span>
					{#if nearNpc}
						Bicara dengan {nearNpc.name}
					{:else if nearZone}
						Lihat Info: {nearZone.title}
					{/if}
				</span>
			</button>
		{/if}

		<!-- INTERACTION DIALOGUE / ZONE INFO POPOVER -->
		{#if activeInteraction}
			<div class="hud-dialog hud-panel" role="dialog" aria-label="Informasi Lokasi atau Karakter">
				{#if activeInteraction.kind === 'npc'}
					<div class="hud-dialog__npc">
						<ChibiMiniAvatar config={activeInteraction.npc.avatar} size={52} />
						<div class="hud-dialog__body">
							<div class="hud-dialog__head">
								<strong>{activeInteraction.npc.name}</strong>
								<span class="code-tag">{activeInteraction.npc.role}</span>
							</div>
							<p>{activeInteraction.npc.lines[activeInteraction.lineIndex]}</p>
						</div>
					</div>
					<div class="hud-dialog__foot">
						<span class="font-mono muted-txt">
							{activeInteraction.lineIndex + 1} / {activeInteraction.npc.lines.length}
						</span>
						<div class="hud-dialog__actions">
							<button type="button" class="btn btn-outline btn-sm" onclick={() => (activeInteraction = null)}>
								Tutup
							</button>
							<button type="button" class="btn btn-primary btn-sm" onclick={triggerInteract}>
								{activeInteraction.lineIndex + 1 < activeInteraction.npc.lines.length
									? 'Lanjut (E)'
									: 'Selesai'}
							</button>
						</div>
					</div>
				{:else}
					{@const zone = activeInteraction.zone}
					<div class="hud-dialog__zone">
						<div class="hud-dialog__head">
							<span class="code-tag">{zone.code}</span>
							<strong>{zone.title}</strong>
						</div>
						<p class="hud-dialog__sub">{zone.subtitle}</p>
						<p>{zone.description}</p>
						<div class="hud-dialog__stats font-mono">
							{#if activeZoneRooms.length > 0}
								<span>{activeZoneOpenCount} / {activeZoneRooms.length} ruang kosong</span>
							{:else}
								<span>Zona Eksplorasi Gedung A10</span>
							{/if}
						</div>
						<div class="hud-dialog__foot">
							<button type="button" class="btn btn-outline btn-sm" onclick={() => (activeInteraction = null)}>
								Tutup
							</button>
							<div class="hud-dialog__actions">
								<a href={`/studio?floor=${zone.floorParam}`} class="btn btn-primary btn-sm">
									Buka Lantai di Studio
								</a>
								{#if onselectroom && activeZoneRooms[0]}
									<button
										type="button"
										class="btn btn-outline btn-sm"
										onclick={() => openRoomFloor(zone.floorParam)}
									>
										Detail Ruang
									</button>
								{/if}
							</div>
						</div>
					</div>
				{/if}
			</div>
		{/if}

		<!-- BOTTOM-LEFT QUICK AVATAR SWITCHER -->
		<div class="hud-avatar hud-panel">
			<div class="hud-avatar__top">
				<ChibiMiniAvatar config={avatarConfig} size={46} />
				<div class="hud-avatar__meta">
					<div class="seg-row" role="group" aria-label="Pilih gender avatar">
						<button
							type="button"
							class="seg-btn"
							class:is-active={avatarConfig.gender === 'male'}
							onclick={() => setGender('male')}
						>
							Cowok
						</button>
						<button
							type="button"
							class="seg-btn"
							class:is-active={avatarConfig.gender === 'female'}
							onclick={() => setGender('female')}
						>
							Cewek
						</button>
					</div>

					<div class="seg-row" role="group" aria-label="Pilih seragam avatar">
						<button
							type="button"
							class="seg-btn"
							class:is-active={avatarConfig.outfit === 'almamater'}
							onclick={() => setOutfit('almamater')}
						>
							Almamater
						</button>
						<button
							type="button"
							class="seg-btn"
							class:is-active={avatarConfig.outfit === 'informatics-pdh'}
							onclick={() => setOutfit('informatics-pdh')}
						>
							PDH
						</button>
						<button
							type="button"
							class="seg-btn"
							class:is-active={avatarConfig.outfit === 'casual'}
							onclick={() => setOutfit('casual')}
						>
							Casual
						</button>
					</div>
				</div>
			</div>

			<div class="hud-avatar__bottom">
				<div class="emote-row" role="group" aria-label="Ekspresi cepat">
					{#each QUICK_EMOTES as em (em.id)}
						<button
							type="button"
							class="emote-btn"
							class:is-active={avatarConfig.expression === em.id}
							title={em.label}
							aria-label={`Ekspresi ${em.label}`}
							onclick={() => triggerQuickEmote(em.id, em.label, em.emoji)}
						>
							{em.emoji}
						</button>
					{/each}
				</div>
				<button
					type="button"
					class="btn btn-outline btn-xs"
					disabled={avatarLoading}
					onclick={() => (avatarModalOpen = true)}
				>
					Kustomisasi
				</button>
			</div>
		</div>

		<!-- ON-SCREEN VIRTUAL D-PAD -->
		{#if showPad}
			<div class="hud-pad" aria-label="Kontrol gerak sentuh">
				<div class="dpad">
					<button
						type="button"
						class="dpad__btn dpad__up"
						aria-label="Maju"
						onpointerdown={() => (padDir.up = true)}
						onpointerup={() => (padDir.up = false)}
						onpointerleave={() => (padDir.up = false)}
						onpointercancel={() => (padDir.up = false)}
					>
						▲
					</button>
					<button
						type="button"
						class="dpad__btn dpad__left"
						aria-label="Kiri"
						onpointerdown={() => (padDir.left = true)}
						onpointerup={() => (padDir.left = false)}
						onpointerleave={() => (padDir.left = false)}
						onpointercancel={() => (padDir.left = false)}
					>
						◀
					</button>
					<button
						type="button"
						class="dpad__btn dpad__right"
						aria-label="Kanan"
						onpointerdown={() => (padDir.right = true)}
						onpointerup={() => (padDir.right = false)}
						onpointerleave={() => (padDir.right = false)}
						onpointercancel={() => (padDir.right = false)}
					>
						▶
					</button>
					<button
						type="button"
						class="dpad__btn dpad__down"
						aria-label="Mundur"
						onpointerdown={() => (padDir.down = true)}
						onpointerup={() => (padDir.down = false)}
						onpointerleave={() => (padDir.down = false)}
						onpointercancel={() => (padDir.down = false)}
					>
						▼
					</button>
				</div>
				<div class="pad-actions">
					<button type="button" class="pad-action-btn" onclick={triggerJump}>Lompat</button>
					{#if nearNpc || nearZone}
						<button type="button" class="pad-action-btn pad-action-btn--accent" onclick={triggerInteract}>
							E
						</button>
					{/if}
				</div>
			</div>
		{/if}

		<!-- BOTTOM-RIGHT INTERACTIVE MINIMAP -->
		<div class="minimap-card" aria-label="Minimap Gedung A10 (klik zona untuk berjalan ke sana)">
			<div class="minimap-head font-mono">
				<span>RADAR A10</span>
				<span>{formatTime(elapsedSecDisplay)}</span>
			</div>
			<svg viewBox="0 0 100 100" class="minimap-svg">
				<!-- Outer plaza border -->
				<rect x="4" y="4" width="92" height="92" rx="4" class="mini-plaza" />

				<!-- U-shaped A10 silhouette scaled to WORLD_HALF_EXTENT=18.2 -->
				<path
					d="M 23 22 L 42 22 L 42 65 L 58 65 L 58 22 L 77 22 L 77 76 L 58 76 L 58 78 L 42 78 L 42 76 L 23 76 Z"
					class="mini-building"
				/>

				<!-- Collectible Tokens -->
				{#each COLLECTIBLE_TOKENS as tok (tok.id)}
					{#if !collectedSet.has(tok.id)}
						{@const pt = worldToMini(tok.position.x, tok.position.z)}
						<circle cx={pt.x} cy={pt.y} r="1.9" class="mini-token" />
					{/if}
				{/each}

				<!-- NPCs -->
				{#each CAMPUS_NPCS as npc (npc.id)}
					{@const pt = worldToMini(npc.position.x, npc.position.z)}
					<circle cx={pt.x} cy={pt.y} r="2.1" class="mini-npc" />
				{/each}

				<!-- Clickable Zone Pins -->
				{#each CAMPUS_ZONES as z (z.id)}
					{@const pt = worldToMini(z.position.x, z.position.z)}
					<g
						class="mini-zone-pin"
						class:is-done={discoveredSet.has(z.id)}
						role="button"
						tabindex="0"
						aria-label={`Berjalan ke ${z.title}`}
						onclick={() => walkToPoint(z.position.x, z.position.z)}
						onkeydown={(e) => {
							if (e.key === 'Enter' || e.key === ' ') {
								e.preventDefault();
								walkToPoint(z.position.x, z.position.z);
							}
						}}
					>
						<circle cx={pt.x} cy={pt.y} r="3.4" />
						<title>{z.title}</title>
					</g>
				{/each}

				<!-- Player Arrow -->
				{#key `${playerX.toFixed(1)},${playerZ.toFixed(1)},${playerYaw.toFixed(1)}`}
					{@const pPt = worldToMini(playerX, playerZ)}
					<g transform={`translate(${pPt.x}, ${pPt.y}) rotate(${(playerYaw * 180) / Math.PI})`}>
						<polygon points="0,4.5 -2.8,-3 2.8,-3" class="mini-player" />
					</g>
				{/key}
			</svg>
		</div>

		<!-- BOTTOM HINT -->
		<p class="hud-hint font-mono hide-sm" aria-hidden="true">
			WASD / Panah: Jalan · Shift: Lari · Spasi: Lompat · E: Interaksi · Klik Lantai: Auto-jalan · Seret: Putar Kamera
		</p>
	</div>

	<AvatarCustomizerModal
		open={avatarModalOpen}
		initialConfig={avatarConfig}
		{isLoggedIn}
		onclose={() => (avatarModalOpen = false)}
		onsaved={handleModalSaved}
	/>
</div>

<style>
	.explorer {
		position: relative;
		width: 100%;
	}

	.explorer.is-fullscreen {
		position: fixed;
		inset: 0;
		z-index: 120;
		background: var(--bg-canvas);
	}

	.explorer__stage {
		position: relative;
		width: 100%;
		height: clamp(490px, 66vh, 680px);
		border-radius: var(--radius-md);
		border: 1px solid var(--border-subtle);
		overflow: hidden;
		background: var(--bg-sunken);
		touch-action: none;
		cursor: grab;
		outline: none;
	}

	.explorer.is-fullscreen .explorer__stage {
		height: 100vh;
		border-radius: 0;
		border: 0;
	}

	.explorer__stage:active {
		cursor: grabbing;
	}

	.explorer__stage:focus-visible {
		outline: 2px solid var(--brand-cobalt);
		outline-offset: -2px;
	}

	.explorer__canvas {
		display: block;
		width: 100%;
		height: 100%;
	}

	.hud-panel {
		background: color-mix(in srgb, var(--bg-surface) 92%, transparent);
		backdrop-filter: blur(8px);
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-md);
		box-shadow: var(--shadow-drawer);
	}

	.hud-top {
		position: absolute;
		top: 12px;
		left: 12px;
		right: 12px;
		z-index: 6;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		pointer-events: none;
	}

	.hud-top__left,
	.hud-top__right {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 6px;
		pointer-events: auto;
	}

	.hud-badge {
		padding: 5px 10px;
		border-radius: var(--radius-xs);
		background: var(--brand-cobalt);
		color: var(--text-on-brand);
		font-family: var(--font-display);
		font-size: 0.75rem;
		font-weight: 700;
		letter-spacing: 0.03em;
	}

	.hud-pill,
	.hud-stat,
	.hud-btn {
		padding: 5px 9px;
		border-radius: var(--radius-xs);
		border: 1px solid var(--border-subtle);
		background: color-mix(in srgb, var(--bg-surface) 92%, transparent);
		color: var(--text-primary);
		font-size: 0.74rem;
		font-weight: 600;
		line-height: 1.2;
	}

	.hud-pill--loading {
		border-color: var(--accent-terracotta);
		color: var(--accent-terracotta);
	}

	.hud-pill--ready {
		border-color: var(--state-open);
		color: var(--state-open);
		background: var(--state-open-bg);
	}

	.hud-pill--error {
		border-color: var(--state-danger);
		color: var(--state-danger);
		background: var(--state-danger-bg);
	}

	.hud-stat--xp {
		border-color: var(--brand-cobalt);
		color: var(--brand-cobalt);
		background: var(--brand-cobalt-soft);
	}

	.hud-btn {
		transition:
			background-color 140ms ease,
			border-color 140ms ease;
	}

	.hud-btn:hover {
		background: var(--bg-sunken);
		border-color: var(--border-strong);
	}

	.hud-toast {
		position: absolute;
		top: 58px;
		left: 50%;
		transform: translateX(-50%);
		z-index: 8;
		padding: 7px 14px;
		border-radius: 999px;
		background: var(--brand-cobalt);
		color: var(--text-on-brand);
		font-size: 0.8rem;
		font-weight: 600;
		box-shadow: var(--shadow-drawer);
		pointer-events: none;
		white-space: nowrap;
	}

	.hud-emote-bubble {
		position: absolute;
		top: 34%;
		left: 50%;
		transform: translate(-50%, -100%);
		z-index: 7;
		padding: 5px 12px;
		border-radius: 999px;
		background: var(--bg-surface);
		border: 1.5px solid var(--accent-terracotta);
		color: var(--text-primary);
		font-size: 0.82rem;
		font-weight: 700;
		pointer-events: none;
		box-shadow: var(--shadow-drawer);
	}

	.hud-complete {
		position: absolute;
		top: 56px;
		right: 12px;
		z-index: 8;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 12px;
		padding: 10px 14px;
		border-color: var(--state-open);
	}

	.hud-complete strong {
		display: block;
		font-size: 0.85rem;
		color: var(--state-open);
	}

	.hud-complete p {
		font-size: 0.74rem;
		color: var(--text-secondary);
	}

	.hud-prompt {
		position: absolute;
		bottom: 44px;
		left: 50%;
		transform: translateX(-50%);
		z-index: 7;
		display: inline-flex;
		align-items: center;
		gap: 8px;
		padding: 8px 14px;
		border-radius: 999px;
		border: 1.5px solid var(--accent-terracotta);
		background: var(--bg-surface);
		color: var(--text-primary);
		font-size: 0.82rem;
		font-weight: 700;
		box-shadow: var(--shadow-drawer);
	}

	.hud-prompt__key {
		display: inline-grid;
		place-items: center;
		width: 22px;
		height: 22px;
		border-radius: 4px;
		background: var(--accent-terracotta);
		color: var(--text-on-brand);
		font-size: 0.75rem;
	}

	.hud-dialog {
		position: absolute;
		bottom: 48px;
		left: 50%;
		transform: translateX(-50%);
		z-index: 9;
		width: min(440px, calc(100% - 24px));
		padding: 14px 16px;
		display: flex;
		flex-direction: column;
		gap: 10px;
	}

	.hud-dialog__npc {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		gap: 12px;
		align-items: start;
	}

	.hud-dialog__body p,
	.hud-dialog__zone p {
		font-size: 0.84rem;
		line-height: 1.5;
		color: var(--text-secondary);
	}

	.hud-dialog__head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 6px;
		margin-bottom: 4px;
	}

	.hud-dialog__sub {
		font-weight: 600;
		color: var(--text-primary) !important;
		margin-bottom: 4px;
	}

	.hud-dialog__stats {
		font-size: 0.76rem;
		color: var(--brand-cobalt);
		margin: 6px 0;
	}

	.hud-dialog__foot {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		margin-top: 4px;
	}

	.hud-dialog__actions {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
	}

	.muted-txt {
		font-size: 0.75rem;
		color: var(--text-muted);
	}

	.hud-avatar {
		position: absolute;
		left: 12px;
		bottom: 12px;
		z-index: 7;
		padding: 10px;
		display: flex;
		flex-direction: column;
		gap: 8px;
		max-width: min(295px, calc(100% - 172px));
	}

	.hud-avatar__top {
		display: flex;
		align-items: center;
		gap: 10px;
	}

	.hud-avatar__meta {
		display: flex;
		flex-direction: column;
		gap: 5px;
		min-width: 0;
	}

	.seg-row {
		display: flex;
		flex-wrap: wrap;
		gap: 4px;
	}

	.seg-btn {
		padding: 3px 7px;
		border-radius: var(--radius-xs);
		border: 1px solid var(--border-subtle);
		background: var(--bg-sunken);
		color: var(--text-secondary);
		font-size: 0.7rem;
		font-weight: 600;
	}

	.seg-btn.is-active {
		background: var(--brand-cobalt);
		border-color: var(--brand-cobalt);
		color: var(--text-on-brand);
	}

	.hud-avatar__bottom {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
	}

	.emote-row {
		display: flex;
		gap: 4px;
	}

	.emote-btn {
		width: 26px;
		height: 26px;
		display: inline-grid;
		place-items: center;
		border-radius: var(--radius-xs);
		border: 1px solid var(--border-subtle);
		background: var(--bg-sunken);
		font-size: 0.85rem;
	}

	.emote-btn.is-active {
		border-color: var(--accent-terracotta);
		background: var(--accent-terracotta-soft);
	}

	.btn-xs {
		padding: 4px 8px;
		font-size: 0.72rem;
		min-height: 26px;
	}

	.hud-pad {
		position: absolute;
		right: 12px;
		bottom: 164px;
		z-index: 7;
		display: flex;
		align-items: flex-end;
		gap: 8px;
	}

	.dpad {
		display: grid;
		grid-template-columns: repeat(3, 34px);
		grid-template-rows: repeat(3, 34px);
		gap: 3px;
	}

	.dpad__btn {
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-xs);
		background: color-mix(in srgb, var(--bg-surface) 90%, transparent);
		color: var(--text-primary);
		font-size: 0.78rem;
		font-weight: 700;
		touch-action: none;
	}

	.dpad__up {
		grid-column: 2;
		grid-row: 1;
	}
	.dpad__left {
		grid-column: 1;
		grid-row: 2;
	}
	.dpad__right {
		grid-column: 3;
		grid-row: 2;
	}
	.dpad__down {
		grid-column: 2;
		grid-row: 3;
	}

	.pad-actions {
		display: flex;
		flex-direction: column;
		gap: 5px;
	}

	.pad-action-btn {
		padding: 7px 10px;
		border-radius: var(--radius-xs);
		border: 1px solid var(--border-subtle);
		background: var(--bg-surface);
		color: var(--text-primary);
		font-size: 0.72rem;
		font-weight: 700;
	}

	.pad-action-btn--accent {
		background: var(--accent-terracotta);
		border-color: var(--accent-terracotta);
		color: var(--text-on-brand);
	}

	.minimap-card {
		position: absolute;
		right: 12px;
		bottom: 12px;
		z-index: 7;
		width: 144px;
		padding: 6px;
		border-radius: var(--radius-md);
		border: 1px solid var(--border-subtle);
		background: color-mix(in srgb, var(--bg-surface) 92%, transparent);
		backdrop-filter: blur(8px);
		box-shadow: var(--shadow-drawer);
	}

	.minimap-head {
		display: flex;
		justify-content: space-between;
		font-size: 0.64rem;
		font-weight: 700;
		color: var(--text-muted);
		margin-bottom: 4px;
	}

	.minimap-svg {
		display: block;
		width: 100%;
		height: auto;
	}

	.mini-plaza {
		fill: var(--bg-sunken);
		stroke: var(--border-subtle);
		stroke-width: 1;
	}

	.mini-building {
		fill: var(--border-strong);
		opacity: 0.65;
	}

	.mini-token {
		fill: #f59e0b;
	}

	.mini-npc {
		fill: var(--brand-cobalt);
	}

	.mini-zone-pin {
		cursor: pointer;
	}

	.mini-zone-pin circle {
		fill: var(--accent-terracotta);
		stroke: var(--bg-surface);
		stroke-width: 1.1;
	}

	.mini-zone-pin.is-done circle {
		fill: var(--state-open);
	}

	.mini-player {
		fill: var(--brand-cobalt);
		stroke: var(--bg-surface);
		stroke-width: 0.9;
	}

	.hud-hint {
		position: absolute;
		bottom: 12px;
		left: 50%;
		transform: translateX(-50%);
		z-index: 5;
		margin: 0;
		padding: 4px 10px;
		border-radius: var(--radius-xs);
		background: color-mix(in srgb, var(--bg-surface) 84%, transparent);
		border: 1px solid var(--border-subtle);
		color: var(--text-muted);
		font-size: 0.68rem;
		white-space: nowrap;
		pointer-events: none;
	}

	@media (max-width: 760px) {
		.explorer__stage {
			height: 480px;
		}

		.hide-sm {
			display: none;
		}

		.minimap-card {
			width: 112px;
		}

		.hud-avatar {
			max-width: calc(100% - 140px);
			padding: 8px;
		}

		.hud-pad {
			bottom: 132px;
		}
	}
</style>
