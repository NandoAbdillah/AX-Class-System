<script lang="ts">
	/**
	 * Campus 3D viewer for Gedung A10.
	 *
	 * three.js is imported dynamically inside `onMount` so SSR never touches
	 * WebGL and the ~43 MB GLB is only fetched when the 3D tab mounts.
	 * Every three.js resource (geometries, materials, textures, renderer) is
	 * disposed on destroy along with all DOM observers and frame subscriptions.
	 */
	import { onMount } from 'svelte';
	import type * as THREE from 'three';
	import { BUILDING_ASSET } from '../../data/assetManifest';
	import { BUILDING_HOTSPOTS, type HotspotProjection } from '../../data/hotspots';
	import { subscribeFrame } from '../../engine/rafLoop';
	import { studio } from '../../stores/studio.svelte.ts';

	type ThreeModule = typeof import('three');
	type LoadStatus = 'loading' | 'ready' | 'error';

	interface Props {
		azimuth: number;
		onazimuthchange?: (azimuth: number) => void;
		onhotspots?: (pins: HotspotProjection[]) => void;
	}

	let { azimuth, onazimuthchange, onhotspots }: Props = $props();

	const FOV = 35;
	const TAU = Math.PI * 2;
	const ROTATE_SPEED = 0.006;
	const WHEEL_ZOOM = 0.0011;
	const POLAR_SPEED = 0.004;
	const POLAR_MIN = 0.7;
	const POLAR_MAX = 1.5;
	const SPRING_MS = 90;
	const PIN_EPSILON = 0.5;
	const BYTES_PER_MB = 1024 * 1024;
	const FALLBACK_MB = 43.4;
	const FIT_MARGIN = 1.15;
	const MIN_RADIUS_RATIO = 0.6;
	const MAX_RADIUS_RATIO = 1.9;

	let containerEl = $state<HTMLDivElement>();
	let canvasEl = $state<HTMLCanvasElement>();
	let tiltEl = $state<HTMLDivElement>();

	let status = $state<LoadStatus>('loading');
	let percent = $state(0);
	let loadedMB = $state(0);
	let totalMB = $state(0);
	let errorMessage = $state('');

	// three.js objects stay outside reactive state so per-frame mutation never triggers Svelte updates.
	let three: ThreeModule | null = null;
	let renderer: THREE.WebGLRenderer | null = null;
	let scene: THREE.Scene | null = null;
	let camera: THREE.PerspectiveCamera | null = null;
	let modelGroup: THREE.Group | null = null;
	let modelRoot: THREE.Object3D | null = null;
	let modelBox: THREE.Box3 | null = null;
	let hemisphere: THREE.HemisphereLight | null = null;
	let keyLight: THREE.DirectionalLight | null = null;
	let fillLight: THREE.DirectionalLight | null = null;

	let worldVec: THREE.Vector3 | null = null;
	let projectedVec: THREE.Vector3 | null = null;
	let boxHit: THREE.Vector3 | null = null;
	let boxSize: THREE.Vector3 | null = null;
	let worldBox: THREE.Box3 | null = null;
	let ray: THREE.Ray | null = null;

	let resizeObserver: ResizeObserver | null = null;
	let intersectionObserver: IntersectionObserver | null = null;
	let themeObserver: MutationObserver | null = null;
	let unsubscribeFrame: (() => void) | null = null;

	let disposed = false;
	let loadingModel = false;
	let visible = true;
	let dragging = false;
	let viewWidth = 1;
	let viewHeight = 1;
	let lastPointerX = 0;
	let lastPointerY = 0;
	let targetAzimuth = 0;
	let currentAzimuth = 0;
	let targetPolar = 1.12;
	let currentPolar = 1.12;
	let targetRadius = 1;
	let currentRadius = 1;
	let minRadius = 1;
	let maxRadius = 1;
	let bobPhase = 0;
	let bobAmplitude = 0;

	const pinBuffer: HotspotProjection[] = BUILDING_HOTSPOTS.map((hotspot) => ({
		id: hotspot.id,
		x: 0,
		y: 0,
		visible: false
	}));

	$effect(() => {
		targetAzimuth = azimuth;
	});

	function currentDocTheme(): 'light' | 'dark' {
		if (typeof document === 'undefined') return 'light';
		return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
	}

	onMount(() => {
		disposed = false;
		void setup();

		themeObserver = new MutationObserver(() => {
			applyThemeLights(currentDocTheme());
		});
		themeObserver.observe(document.documentElement, {
			attributes: true,
			attributeFilter: ['data-theme']
		});

		return () => {
			disposed = true;
			unsubscribeFrame?.();
			unsubscribeFrame = null;
			resizeObserver?.disconnect();
			resizeObserver = null;
			intersectionObserver?.disconnect();
			intersectionObserver = null;
			themeObserver?.disconnect();
			themeObserver = null;
			if (typeof document !== 'undefined') {
				document.removeEventListener('visibilitychange', handleVisibility);
			}
			containerEl?.removeEventListener('wheel', handleWheel);
			disposeModel();
			scene?.clear();
			scene = null;
			camera = null;
			renderer?.dispose();
			renderer = null;
			three = null;
		};
	});

	async function setup(): Promise<void> {
		if (!canvasEl || !containerEl) return;

		try {
			three = await import('three');
		} catch (error) {
			failLoad('three.js gagal dimuat. Periksa koneksi lalu coba lagi.', error);
			return;
		}
		if (disposed || !canvasEl || !containerEl) return;

		const rect = containerEl.getBoundingClientRect();
		viewWidth = Math.max(1, rect.width);
		viewHeight = Math.max(1, rect.height);

		try {
			renderer = new three.WebGLRenderer({
				canvas: canvasEl,
				alpha: true,
				antialias: true,
				powerPreference: 'high-performance'
			});
		} catch (error) {
			failLoad('WebGL tidak tersedia pada peramban ini.', error);
			return;
		}

		renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
		renderer.setClearColor(0x000000, 0);
		renderer.outputColorSpace = three.SRGBColorSpace;
		renderer.setSize(viewWidth, viewHeight, false);

		scene = new three.Scene();
		camera = new three.PerspectiveCamera(FOV, viewWidth / viewHeight, 0.1, 5000);
		camera.position.set(0, 3, 6);

		hemisphere = new three.HemisphereLight(0xd6eeff, 0x0b2d6b, 1);
		keyLight = new three.DirectionalLight(0xfffdf5, 2);
		keyLight.position.set(6, 10, 8);
		fillLight = new three.DirectionalLight(0xc84b15, 0.8);
		fillLight.position.set(-8, 4, -6);
		scene.add(hemisphere, keyLight, fillLight);

		modelGroup = new three.Group();
		scene.add(modelGroup);

		worldVec = new three.Vector3();
		projectedVec = new three.Vector3();
		boxHit = new three.Vector3();
		boxSize = new three.Vector3();
		worldBox = new three.Box3();
		ray = new three.Ray();

		applyThemeLights(currentDocTheme());
		updateCamera();

		resizeObserver = new ResizeObserver(handleResize);
		resizeObserver.observe(containerEl);

		intersectionObserver = new IntersectionObserver(handleIntersection, { threshold: 0.05 });
		intersectionObserver.observe(containerEl);

		document.addEventListener('visibilitychange', handleVisibility);
		containerEl.addEventListener('wheel', handleWheel, { passive: false });

		unsubscribeFrame = subscribeFrame(frame);
		await loadModel();
	}

	function failLoad(message: string, error: unknown): void {
		console.error('LyfeeAX: gagal memuat viewer 3D Gedung A10', error);
		errorMessage = message;
		status = 'error';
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

	function handleIntersection(entries: IntersectionObserverEntry[]): void {
		visible = entries[0]?.isIntersecting ?? true;
	}

	function handleVisibility(): void {
		if (document.hidden) resetTilt();
	}

	async function loadModel(): Promise<void> {
		if (loadingModel || disposed || !modelGroup || !three) return;
		loadingModel = true;
		status = 'loading';
		percent = 0;
		loadedMB = 0;
		totalMB = 0;
		errorMessage = '';
		disposeModel();
		resetPins();

		try {
			const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
			if (disposed) {
				loadingModel = false;
				return;
			}
			const loader = new GLTFLoader();
			loader.load(
				BUILDING_ASSET.src,
				(gltf) => {
					loadingModel = false;
					if (disposed) {
						disposeObject(gltf.scene);
						return;
					}
					handleModelLoaded(gltf.scene);
				},
				(event: ProgressEvent) => {
					const loaded = event.loaded || 0;
					const total = event.total || 0;
					loadedMB = loaded / BYTES_PER_MB;
					totalMB = total / BYTES_PER_MB;
					percent = total > 0 ? Math.min(100, (loaded / total) * 100) : 0;
				},
				(error: unknown) => {
					loadingModel = false;
					status = 'error';
					failLoad('Berkas A10.glb gagal dimuat dari /studio/models/A10.glb.', error);
				}
			);
		} catch (error) {
			loadingModel = false;
			failLoad('Loader GLTF gagal dimuat. Periksa koneksi lalu coba lagi.', error);
		}
	}

	function retry(): void {
		if (disposed) return;
		void loadModel();
	}

	function handleModelLoaded(root: THREE.Object3D): void {
		if (!three || !modelGroup || !camera) {
			disposeObject(root);
			return;
		}

		const box = new three.Box3().setFromObject(root);
		const size = box.getSize(new three.Vector3());
		const center = box.getCenter(new three.Vector3());
		root.position.sub(center);
		modelRoot = root;
		modelGroup.add(root);

		modelBox = new three.Box3(
			new three.Vector3(-size.x / 2, -size.y / 2, -size.z / 2),
			new three.Vector3(size.x / 2, size.y / 2, size.z / 2)
		);

		const sphere = modelBox.getBoundingSphere(new three.Sphere());
		const fit = sphere.radius / Math.sin(((FOV / 2) * Math.PI) / 180);
		targetRadius = fit * FIT_MARGIN;
		currentRadius = targetRadius;
		minRadius = fit * MIN_RADIUS_RATIO;
		maxRadius = fit * MAX_RADIUS_RATIO;
		bobAmplitude = sphere.radius * 0.01;

		camera.near = Math.max(0.01, sphere.radius * 0.01);
		camera.far = sphere.radius * 20;
		camera.updateProjectionMatrix();

		updateCamera();
		status = 'ready';
	}

	function updateCamera(): void {
		if (!camera) return;
		const sinPolar = Math.sin(currentPolar);
		camera.position.set(
			currentRadius * sinPolar * Math.sin(currentAzimuth),
			currentRadius * Math.cos(currentPolar),
			currentRadius * sinPolar * Math.cos(currentAzimuth)
		);
		camera.lookAt(0, 0, 0);
	}

	function frame(dtMs: number): void {
		if (disposed || !renderer || !camera || !scene) return;
		if (!visible || document.hidden) return;
		const dt = Math.min(dtMs, 50);
		if (dt <= 0) return;

		const k = studio.reducedMotion ? 1 : 1 - Math.exp(-dt / SPRING_MS);
		currentAzimuth += shortestDelta(targetAzimuth - currentAzimuth) * k;
		currentPolar += (targetPolar - currentPolar) * k;
		currentRadius += (targetRadius - currentRadius) * k;

		if (modelGroup) {
			if (studio.reducedMotion) {
				modelGroup.position.y = 0;
			} else {
				bobPhase += dt * 0.001;
				modelGroup.position.y = Math.sin(bobPhase) * bobAmplitude;
			}
		}

		updateCamera();
		renderer.render(scene, camera);
		projectPins();
	}

	function projectPins(): void {
		if (
			!camera ||
			!modelBox ||
			!modelGroup ||
			!worldVec ||
			!projectedVec ||
			!boxHit ||
			!boxSize ||
			!worldBox ||
			!ray ||
			!onhotspots
		) {
			return;
		}

		modelBox.getSize(boxSize);
		worldBox.min.set(-boxSize.x / 2, -boxSize.y / 2, -boxSize.z / 2);
		worldBox.max.set(boxSize.x / 2, boxSize.y / 2, boxSize.z / 2);
		worldBox.translate(modelGroup.position);

		let changed = false;
		for (let index = 0; index < BUILDING_HOTSPOTS.length; index += 1) {
			const anchor = BUILDING_HOTSPOTS[index].anchor;
			worldVec.set(
				(anchor.x * boxSize.x) / 2,
				(anchor.y * boxSize.y) / 2,
				(anchor.z * boxSize.z) / 2
			);
			worldVec.applyMatrix4(modelGroup.matrixWorld);

			const distance = worldVec.distanceTo(camera.position);
			projectedVec.copy(worldVec).project(camera);

			const inFrustum =
				projectedVec.z > -1 &&
				projectedVec.z < 1 &&
				Math.abs(projectedVec.x) < 1.15 &&
				Math.abs(projectedVec.y) < 1.15;

			let occluded = false;
			if (inFrustum) {
				ray.origin.copy(camera.position);
				ray.direction.copy(worldVec).sub(camera.position).normalize();
				const hit = ray.intersectBox(worldBox, boxHit);
				// Anchors on the far face hit the near bounding plane well before reaching the anchor.
				const epsilon = Math.max(0.01, distance * 0.02);
				occluded = hit !== null && hit.distanceTo(camera.position) < distance - epsilon;
			}

			const x = (projectedVec.x * 0.5 + 0.5) * viewWidth;
			const y = (-projectedVec.y * 0.5 + 0.5) * viewHeight;
			const shown =
				inFrustum && !occluded && x > -24 && x < viewWidth + 24 && y > -24 && y < viewHeight + 24;

			const pin = pinBuffer[index];
			if (
				Math.abs(pin.x - x) > PIN_EPSILON ||
				Math.abs(pin.y - y) > PIN_EPSILON ||
				pin.visible !== shown
			) {
				pin.x = x;
				pin.y = y;
				pin.visible = shown;
				changed = true;
			}
		}

		if (changed) onhotspots(pinBuffer.map((pin) => ({ ...pin })));
	}

	function resetPins(): void {
		for (const pin of pinBuffer) {
			pin.x = 0;
			pin.y = 0;
			pin.visible = false;
		}
	}

	function handlePointerDown(event: PointerEvent): void {
		if (event.button !== 0) return;
		if ((event.target as HTMLElement).closest('button')) return;
		dragging = true;
		lastPointerX = event.clientX;
		lastPointerY = event.clientY;
		(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
		resetTilt();
	}

	function handlePointerMove(event: PointerEvent): void {
		if (dragging) {
			const dx = event.clientX - lastPointerX;
			const dy = event.clientY - lastPointerY;
			lastPointerX = event.clientX;
			lastPointerY = event.clientY;
			targetAzimuth = normalize(targetAzimuth - dx * ROTATE_SPEED);
			targetPolar = clamp(targetPolar + dy * POLAR_SPEED, POLAR_MIN, POLAR_MAX);
			onazimuthchange?.(targetAzimuth);
			return;
		}
		applyTilt(event);
	}

	function handlePointerUp(event: PointerEvent): void {
		if (!dragging) return;
		dragging = false;
		const element = event.currentTarget as HTMLElement;
		if (element.hasPointerCapture(event.pointerId)) {
			element.releasePointerCapture(event.pointerId);
		}
	}

	function handlePointerLeave(): void {
		if (!dragging) resetTilt();
	}

	function handleWheel(event: WheelEvent): void {
		event.preventDefault();
		if (status !== 'ready') return;
		targetRadius = clamp(targetRadius * (1 + event.deltaY * WHEEL_ZOOM), minRadius, maxRadius);
	}

	function rotateBy(delta: number): void {
		targetAzimuth = normalize(targetAzimuth + delta);
		onazimuthchange?.(targetAzimuth);
	}

	function applyTilt(event: PointerEvent): void {
		if (!tiltEl || dragging || studio.reducedMotion || !containerEl) return;
		const rect = containerEl.getBoundingClientRect();
		if (rect.width === 0 || rect.height === 0) return;
		const x = (event.clientX - rect.left) / rect.width - 0.5;
		const y = (event.clientY - rect.top) / rect.height - 0.5;
		tiltEl.style.setProperty('--tilt-x', `${(-y * 2.2).toFixed(2)}deg`);
		tiltEl.style.setProperty('--tilt-y', `${(x * 2.6).toFixed(2)}deg`);
	}

	function resetTilt(): void {
		tiltEl?.style.setProperty('--tilt-x', '0deg');
		tiltEl?.style.setProperty('--tilt-y', '0deg');
	}

	function applyThemeLights(theme: 'light' | 'dark'): void {
		if (!hemisphere || !keyLight || !fillLight) return;
		if (theme === 'dark') {
			hemisphere.color.set(0x3a70d6);
			hemisphere.groundColor.set(0x0b101b);
			hemisphere.intensity = 1.05;
			keyLight.color.set(0xb9d8ff);
			keyLight.intensity = 1.45;
			fillLight.color.set(0xf26b30);
			fillLight.intensity = 0.85;
		} else {
			hemisphere.color.set(0xdbeafe);
			hemisphere.groundColor.set(0x173f8a);
			hemisphere.intensity = 1.05;
			keyLight.color.set(0xfffdf6);
			keyLight.intensity = 2.0;
			fillLight.color.set(0xc84b15);
			fillLight.intensity = 0.78;
		}
	}

	function normalize(angle: number): number {
		return ((angle % TAU) + TAU) % TAU;
	}

	function shortestDelta(delta: number): number {
		return (((delta + Math.PI) % TAU) + TAU) % TAU - Math.PI;
	}

	function clamp(value: number, min: number, max: number): number {
		return Math.min(max, Math.max(min, value));
	}

	function disposeModel(): void {
		if (modelRoot) {
			disposeObject(modelRoot);
			modelRoot = null;
		}
		modelBox = null;
	}

	function disposeObject(root: THREE.Object3D): void {
		root.traverse((child) => {
			const mesh = child as THREE.Mesh;
			if (mesh.geometry) mesh.geometry.dispose();
			const material = mesh.material;
			if (Array.isArray(material)) material.forEach(disposeMaterial);
			else if (material) disposeMaterial(material);
		});
		root.removeFromParent();
	}

	function disposeMaterial(material: THREE.Material): void {
		for (const value of Object.values(material)) {
			const candidate = value as { isTexture?: boolean; dispose?: () => void } | null;
			if (candidate?.isTexture && typeof candidate.dispose === 'function') candidate.dispose();
		}
		material.dispose();
	}
</script>

<div
	class="viewer"
	bind:this={containerEl}
	role="group"
	aria-label="Model 3D Gedung A10. Seret untuk memutar, gulir untuk memperbesar, atau gunakan tombol putar."
	onpointerdown={handlePointerDown}
	onpointermove={handlePointerMove}
	onpointerup={handlePointerUp}
	onpointercancel={handlePointerUp}
	onpointerleave={handlePointerLeave}
>
	<div class="viewer__shadow" aria-hidden="true"></div>

	<div class="viewer__tilt" bind:this={tiltEl}>
		<canvas bind:this={canvasEl} class="viewer__canvas" aria-hidden="true"></canvas>
	</div>

	{#if status === 'loading'}
		<div class="viewer__overlay" role="status" aria-live="polite">
			<p class="viewer__overlay-title">Memuat Model 3D Gedung A10</p>
			<div
				class="viewer__progress"
				role="progressbar"
				aria-valuemin={0}
				aria-valuemax={100}
				aria-valuenow={Math.round(percent)}
				aria-label="Progres pemuatan A10.glb"
			>
				<span class="viewer__progress-bar" style:width={`${Math.max(4, percent)}%`}></span>
			</div>
			<p class="viewer__overlay-meta font-mono">
				{loadedMB.toFixed(1)} / {totalMB > 0 ? totalMB.toFixed(1) : FALLBACK_MB} MB · A10.glb
			</p>
		</div>
	{:else if status === 'error'}
		<div class="viewer__overlay viewer__overlay--error" role="alert">
			<p class="viewer__overlay-title">Gagal Memuat A10.glb</p>
			<p class="viewer__overlay-meta">{errorMessage}</p>
			<button type="button" class="btn btn-primary btn-sm" onclick={retry}>Muat Ulang</button>
		</div>
	{:else}
		<p class="viewer__hint font-mono" aria-hidden="true">
			Seret untuk putar · Gulir untuk zoom · A10.glb
		</p>
	{/if}

	<div class="viewer__rotate">
		<button
			type="button"
			class="viewer__rotate-btn"
			aria-label="Putar gedung ke kiri"
			title="Putar ke kiri"
			onclick={() => rotateBy(-Math.PI / 8)}
		>
			<svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
				<path
					d="M15 18L9 12L15 6"
					stroke="currentColor"
					stroke-width="2.2"
					stroke-linecap="round"
					stroke-linejoin="round"
				/>
			</svg>
		</button>
		<button
			type="button"
			class="viewer__rotate-btn"
			aria-label="Putar gedung ke kanan"
			title="Putar ke kanan"
			onclick={() => rotateBy(Math.PI / 8)}
		>
			<svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
				<path
					d="M9 18L15 12L9 6"
					stroke="currentColor"
					stroke-width="2.2"
					stroke-linecap="round"
					stroke-linejoin="round"
				/>
			</svg>
		</button>
	</div>
</div>

<style>
	.viewer {
		position: relative;
		width: 100%;
		height: 100%;
		min-height: 440px;
		overflow: hidden;
		touch-action: none;
		cursor: grab;
		background:
			radial-gradient(circle at 50% 35%, var(--brand-cobalt-soft), transparent 65%),
			var(--bg-sunken);
		border-radius: var(--radius-md);
		border: 1px solid var(--border-subtle);
		contain: layout style paint;
	}

	.viewer:active {
		cursor: grabbing;
	}

	.viewer__shadow {
		position: absolute;
		left: 50%;
		bottom: 9%;
		z-index: 0;
		width: 48%;
		height: 22px;
		border-radius: 50%;
		background: radial-gradient(ellipse at center, rgba(18, 24, 38, 0.24), transparent 72%);
		transform: translateX(-50%);
		pointer-events: none;
	}

	.viewer__tilt {
		--tilt-x: 0deg;
		--tilt-y: 0deg;
		position: absolute;
		inset: 0;
		z-index: 1;
		transform: perspective(960px) rotateX(var(--tilt-x)) rotateY(var(--tilt-y));
		transform-style: preserve-3d;
		transition: transform 160ms ease-out;
		will-change: transform;
	}

	.viewer__canvas {
		display: block;
		width: 100%;
		height: 100%;
	}

	.viewer__overlay {
		position: absolute;
		top: 50%;
		left: 50%;
		z-index: 5;
		display: grid;
		gap: 10px;
		width: min(320px, calc(100% - 28px));
		padding: 16px 18px;
		background: var(--bg-surface);
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-md);
		box-shadow: var(--shadow-drawer);
		transform: translate(-50%, -50%);
	}

	.viewer__overlay--error {
		justify-items: start;
	}

	.viewer__overlay-title {
		margin: 0;
		font-size: 0.9rem;
		font-weight: 700;
		color: var(--text-primary);
	}

	.viewer__progress {
		width: 100%;
		height: 8px;
		border-radius: 999px;
		background: var(--bg-sunken);
		border: 1px solid var(--border-subtle);
		overflow: hidden;
	}

	.viewer__progress-bar {
		display: block;
		height: 100%;
		background: var(--accent-terracotta);
		border-radius: 999px;
		transition: width 140ms ease;
	}

	.viewer__overlay-meta {
		margin: 0;
		font-size: 0.78rem;
		line-height: 1.5;
		color: var(--text-muted);
		overflow-wrap: anywhere;
	}

	.viewer__hint {
		position: absolute;
		left: 14px;
		bottom: 14px;
		z-index: 4;
		margin: 0;
		padding: 6px 10px;
		background: var(--bg-surface);
		color: var(--text-secondary);
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-xs);
		font-size: 0.72rem;
		pointer-events: none;
	}

	.viewer__rotate {
		position: absolute;
		right: 14px;
		bottom: 14px;
		z-index: 4;
		display: flex;
		gap: 8px;
	}

	.viewer__rotate-btn {
		display: inline-grid;
		place-items: center;
		width: 38px;
		height: 38px;
		padding: 0;
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-sm);
		background: var(--bg-surface);
		color: var(--text-primary);
		transition:
			background-color 140ms ease,
			border-color 140ms ease,
			transform 120ms ease;
	}

	.viewer__rotate-btn:hover {
		background: var(--bg-sunken);
		border-color: var(--border-strong);
	}

	.viewer__rotate-btn:active {
		transform: translateY(1px);
	}

	@media (max-width: 520px) {
		.viewer {
			min-height: 340px;
		}

		.viewer__hint {
			display: none;
		}
	}
</style>
