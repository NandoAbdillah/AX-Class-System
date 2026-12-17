<script lang="ts">
	import { onMount, type Component } from 'svelte';
	import { goto } from '$app/navigation';
	import type { TwinRoom } from '#lib/components/lyfeeax/FloorDiorama3D.svelte';
	import AxIcon from '#lib/components/AxIcon.svelte';
	import { OFFICIAL_PRODI, PRODI_SHORT } from '#lib/prodi.js';
	import { JTIF_LOGO, PRODI_LOGOS } from '#lib/prodiLogos.js';
	import { AVATAR_PRESETS, campusUi } from '#lib/stores/campusUi.svelte.ts';
	import type { FloorKey } from '#lib/studio/data/a10FloorPlans.ts';
	import heroDioramaDark from '#lib/assets/hero-diorama-dark.webp';
	import heroDioramaLight from '#lib/assets/hero-diorama-light.webp';
	import presetExplorer from '#lib/assets/thumbs/preset-explorer.webp';
	import presetScholar from '#lib/assets/thumbs/preset-scholar.webp';
	import presetGamer from '#lib/assets/thumbs/preset-gamer.webp';
	import presetTechie from '#lib/assets/thumbs/preset-techie.webp';

	const PRESET_THUMBS: Record<string, string> = {
		explorer: presetExplorer,
		scholar: presetScholar,
		gamer: presetGamer,
		techie: presetTechie
	};

	let { data } = $props();

	type StageTab = FloorKey | '3d';
	type DioramaExports = { focusOnRoomCode?: (code: string, scroll?: boolean) => void };

	let activeTab = $state<StageTab>('1');
	let selectedPreviewRoomId = $state<number | null>(null);
	let previewA11y = $state(false);
	let avatarModalOpen = $state(false);
	let avatarInsideRoom = $state<TwinRoom | null>(null);
	let dioramaRef = $state<(DioramaExports & Record<string, any>) | null>(null);
	let FloorDioramaComp = $state<Component<any, DioramaExports> | null>(null);
	let ChibiMiniAvatarComp = $state<Component<any> | null>(null);
	let dioramaReady = $state(false);
	let heroTheme = $state<'dark' | 'light'>('dark');
	let Campus3DComp = $state<Component<any> | null>(null);
	let AvatarModalComp = $state<Component<any> | null>(null);
	let heroEl = $state<HTMLElement | null>(null);
	let canvasLayerEl = $state<HTMLDivElement | null>(null);
	let stageFocused = $state(false);
	let scrolledPastTop = $state(false);
	type MotionAnimateFn = (
		el: Element,
		keyframes: Record<string, unknown>,
		opts?: Record<string, unknown>
	) => unknown;
	let motionAnimate: MotionAnimateFn | null = null;
	let motionPromise: Promise<MotionAnimateFn | null> | null = null;
	let triggerDioramaLoad: (() => void) | null = null;

	const hideHeroLockup = $derived(stageFocused || scrolledPastTop);

	const rooms = $derived((data.rooms ?? []) as TwinRoom[]);
	const openCount = $derived(rooms.filter((r) => r.status_ruang === 'kosong').length);
	const activeCheckinCount = $derived(
		rooms.reduce((sum, r) => sum + (r.occupants?.length ?? 0), 0)
	);
	const accessibleRooms = $derived(rooms.filter((r) => r.ramah_difabel));
	const featuredAccessibleRooms = $derived(
		[...accessibleRooms]
			.sort((a, b) => Number(b.tarif_sewa > 0) - Number(a.tarif_sewa > 0) || b.kapasitas - a.kapasitas)
			.slice(0, 5)
	);

	const effectiveAvatar = $derived(campusUi.avatarConfig);

	const HERO_FLOORS: { id: StageTab; code: string; label: string }[] = [
		{ id: '1', code: '01', label: 'LANTAI 1' },
		{ id: '2', code: '02', label: 'LANTAI 2' },
		{ id: '3', code: '03', label: 'LANTAI 3' },
		{ id: '4', code: '04', label: 'LANTAI 4' },
		{ id: 'auditorium', code: 'AUD', label: 'AUDITORIUM' },
		{ id: '3d', code: '3D', label: 'EKSTERIOR' }
	];

	const CATEGORY_LABELS: Record<string, string> = {
		info_ruang: 'Info Ruang',
		diskusi: 'Diskusi',
		showcase: 'Showcase',
		cari_tim: 'Cari Tim'
	};

	const activeFloorLabel = $derived(
		HERO_FLOORS.find((f) => f.id === activeTab)?.label ?? 'LANTAI 1'
	);
	const activeFloorIndex = $derived(
		Math.max(0, HERO_FLOORS.findIndex((f) => f.id === activeTab))
	);
	const ARC_STOPS = [
		{ x: 54, y: 24 },
		{ x: 42.5, y: 100.4 },
		{ x: 36.7, y: 176.8 },
		{ x: 36.7, y: 253.2 },
		{ x: 42.5, y: 329.6 },
		{ x: 54, y: 406 }
	];
	const activeArcPoint = $derived(ARC_STOPS[activeFloorIndex] ?? ARC_STOPS[0]);
	const arcDashOffset = $derived(100 - activeFloorIndex * 20);

	function floorOpenCount(floorId: StageTab): number {
		if (floorId === '3d') return openCount;
		const subset =
			floorId === 'auditorium'
				? rooms.filter((r) => r.tipe_ruang === 'auditorium')
				: rooms.filter((r) => String(r.lantai) === floorId);
		return subset.filter((r) => r.status_ruang === 'kosong').length;
	}

	function shouldReduceMotion(): boolean {
		if (campusUi.a11yStopMotion) return true;
		if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
			return true;
		}
		return false;
	}

	async function ensureMotionAnimate(): Promise<MotionAnimateFn | null> {
		if (motionAnimate) return motionAnimate;
		if (!motionPromise) {
			motionPromise = import('motion')
				.then((pkg) => {
					motionAnimate = pkg.animate as unknown as MotionAnimateFn;
					return motionAnimate;
				})
				.catch(() => null);
		}
		return motionPromise;
	}

	function triggerFloorSelect(floorId: StageTab, btn?: HTMLButtonElement | null) {
		activeTab = floorId;
		avatarInsideRoom = null;
		stageFocused = false;
		if (floorId !== '3d') triggerDioramaLoad?.();
		if (btn && !shouldReduceMotion()) {
			void ensureMotionAnimate().then((anim) => {
				anim?.(btn, { scale: [0.94, 1.04, 1], x: [0, 6, 0] }, { duration: 0.34 });
			});
		}
	}

	function triggerPresetSelect(presetId: string, btn?: HTMLButtonElement | null) {
		stageFocused = false;
		campusUi.selectPreset(presetId);
		triggerDioramaLoad?.();
		if (btn && !shouldReduceMotion()) {
			void ensureMotionAnimate().then((anim) => {
				anim?.(btn, { scale: [0.92, 1.07, 1], y: [2, -4, 0] }, { duration: 0.36 });
			});
		}
	}

	function handleHeroAccessibility() {
		previewA11y = !previewA11y;
		triggerDioramaLoad?.();
		campusUi.a11yPanelOpen = true;
	}

	function openRoomInTwin(room: TwinRoom) {
		const floorParam = room.tipe_ruang === 'auditorium' ? 'auditorium' : String(room.lantai);
		void goto(`/studio?floor=${encodeURIComponent(floorParam)}&room=${encodeURIComponent(room.kode_ruang)}`);
	}

	function formatWaktu(value: string | Date): string {
		return new Intl.DateTimeFormat('id-ID', {
			day: '2-digit',
			month: 'short',
			hour: '2-digit',
			minute: '2-digit',
			timeZone: 'Asia/Jakarta'
		}).format(new Date(value));
	}

	function formatRupiah(nominal: number): string {
		return new Intl.NumberFormat('id-ID', {
			style: 'currency',
			currency: 'IDR',
			maximumFractionDigits: 0
		}).format(nominal);
	}

	function labelStatus(status: string): string {
		return status.replaceAll('_', ' ');
	}

	let lastHomeActionSeq = 0;
	$effect(() => {
		const pending = campusUi.pendingAction;
		if (!pending || pending.seq === lastHomeActionSeq) return;
		lastHomeActionSeq = pending.seq;
		const act = pending.action;
		if (act.type === 'focus_floor') {
			activeTab = act.floor;
			if (act.floor !== '3d') triggerDioramaLoad?.();
		} else if (act.type === 'focus_room') {
			const match = rooms.find((r) => r.kode_ruang === act.kode_ruang);
			if (match) {
				activeTab = match.tipe_ruang === 'auditorium' ? 'auditorium' : (String(match.lantai) as StageTab);
				selectedPreviewRoomId = match.id_ruang;
				triggerDioramaLoad?.();
				dioramaRef?.focusOnRoomCode?.(match.kode_ruang, false);
			}
		} else if (act.type === 'toggle_a11y') {
			previewA11y = act.enabled ?? !previewA11y;
			triggerDioramaLoad?.();
		} else if (act.type === 'open_avatar_customizer') {
			avatarModalOpen = true;
		}
	});

	onMount(() => {
		if (data?.user?.avatar_config) {
			campusUi.setAvatar(data.user.avatar_config, false);
		}

		let revertGsap: (() => void) | undefined;
		let alive = true;
		let gsapLoaded = false;

		heroTheme = document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
		const themeObserver = new MutationObserver(() => {
			heroTheme = document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
		});
		themeObserver.observe(document.documentElement, {
			attributes: true,
			attributeFilter: ['data-theme']
		});

		const loadFloorDiorama = () => {
			if (!alive || FloorDioramaComp) return;
			import('#lib/components/lyfeeax/FloorDiorama3D.svelte')
				.then((mod) => {
					if (alive) FloorDioramaComp = mod.default;
				})
				.catch(() => {});
		};
		triggerDioramaLoad = loadFloorDiorama;

		const handleHeroScroll = () => {
			const nextScrolled = window.scrollY > 48;
			scrolledPastTop = nextScrolled;
			if (nextScrolled) stageFocused = false;
		};

		const handleHeroKeydown = (event: KeyboardEvent) => {
			loadFloorDiorama();
			if (event.key === 'Escape') {
				stageFocused = false;
				return;
			}
			const activeTag = document.activeElement?.tagName;
			if (activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT') return;
			if (
				['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(
					event.code
				)
			) {
				stageFocused = true;
			}
		};

		const handleCanvasFocus = () => {
			loadFloorDiorama();
			stageFocused = true;
		};

		const handleFirstInteraction = () => {
			loadFloorDiorama();
			window.removeEventListener('pointermove', handleFirstInteraction);
			window.removeEventListener('pointerdown', handleFirstInteraction);
			window.removeEventListener('touchstart', handleFirstInteraction);
			window.removeEventListener('wheel', handleFirstInteraction);
		};

		handleHeroScroll();
		window.addEventListener('scroll', handleHeroScroll, { passive: true });
		window.addEventListener('keydown', handleHeroKeydown);
		window.addEventListener('pointermove', handleFirstInteraction, { once: true, passive: true });
		window.addEventListener('pointerdown', handleFirstInteraction, { once: true, passive: true });
		window.addEventListener('touchstart', handleFirstInteraction, { once: true, passive: true });
		window.addEventListener('wheel', handleFirstInteraction, { once: true, passive: true });
		canvasLayerEl?.addEventListener('pointerdown', handleCanvasFocus, { passive: true });

		const initBelowFoldGsap = async () => {
			if (gsapLoaded || !alive || shouldReduceMotion() || !heroEl) return;
			gsapLoaded = true;
			try {
				const [{ gsap }, { ScrollTrigger }] = await Promise.all([
					import('gsap'),
					import('gsap/ScrollTrigger')
				]);
				if (!alive || !heroEl) return;
				gsap.registerPlugin(ScrollTrigger);
				const ctx = gsap.context(() => {
					gsap.from('.gsap-reveal-band', {
						y: 22,
						opacity: 0,
						duration: 0.52,
						stagger: 0.1,
						ease: 'power2.out',
						clearProps: 'transform,opacity',
						scrollTrigger: {
							trigger: '.quality-band',
							start: 'top 86%',
							once: true
						}
					});
				}, heroEl.parentElement ?? undefined);
				revertGsap = () => ctx.revert();
			} catch {
				// Graceful fallback when animation modules fail to load.
			}
		};

		const bandEl = document.querySelector('.quality-band');
		const ledgerEl = document.querySelector('.campus-ledger');
		let bandObs: IntersectionObserver | null = null;
		let ledgerObs: IntersectionObserver | null = null;
		const loadLedgerAvatars = () => {
			if (!alive || ChibiMiniAvatarComp) return;
			import('#lib/components/lyfeeax/ChibiMiniAvatar.svelte')
				.then((mod) => {
					if (alive) ChibiMiniAvatarComp = mod.default;
				})
				.catch(() => {});
		};
		const startScrollWatch = () => {
			if (bandEl && 'IntersectionObserver' in window && !gsapLoaded) {
				bandObs = new IntersectionObserver(
					(entries) => {
						if (entries.some((e) => e.isIntersecting)) {
							bandObs?.disconnect();
							void initBelowFoldGsap();
						}
					},
					{ rootMargin: '80px 0px' }
				);
				bandObs.observe(bandEl);
			}
			if (ledgerEl && 'IntersectionObserver' in window && !ChibiMiniAvatarComp) {
				ledgerObs = new IntersectionObserver(
					(entries) => {
						if (entries.some((e) => e.isIntersecting)) {
							ledgerObs?.disconnect();
							loadLedgerAvatars();
						}
					},
					{ rootMargin: '300px 0px' }
				);
				ledgerObs.observe(ledgerEl);
			} else if (!ChibiMiniAvatarComp) {
				loadLedgerAvatars();
			}
		};
		if (window.scrollY > 12) {
			startScrollWatch();
		} else {
			window.addEventListener('scroll', startScrollWatch, { once: true, passive: true });
		}

		return () => {
			alive = false;
			triggerDioramaLoad = null;
			themeObserver.disconnect();
			bandObs?.disconnect();
			ledgerObs?.disconnect();
			window.removeEventListener('scroll', startScrollWatch);
			window.removeEventListener('scroll', handleHeroScroll);
			window.removeEventListener('keydown', handleHeroKeydown);
			window.removeEventListener('pointermove', handleFirstInteraction);
			window.removeEventListener('pointerdown', handleFirstInteraction);
			window.removeEventListener('touchstart', handleFirstInteraction);
			window.removeEventListener('wheel', handleFirstInteraction);
			canvasLayerEl?.removeEventListener('pointerdown', handleCanvasFocus);
			revertGsap?.();
		};
	});

	$effect(() => {
		if (activeTab === '3d' && !Campus3DComp) {
			import('#lib/components/lyfeeax/Campus3DExplorer.svelte')
				.then((mod) => {
					Campus3DComp = mod.default;
				})
				.catch(() => {});
		}
	});

	$effect(() => {
		if (avatarModalOpen && !AvatarModalComp) {
			import('#lib/components/lyfeeax/AvatarCustomizerModal.svelte')
				.then((mod) => {
					AvatarModalComp = mod.default;
				})
				.catch(() => {});
		}
	});
</script>

<svelte:head>
	<title>LyfeeAX | Gedung A10 UNESA</title>
	<meta
		name="description"
		content="Peta 3D Gedung A10 Teknik Informatika UNESA untuk pantau ruang kosong, QR check-in, jadwal kelas, dan sewa ruang."
	/>
</svelte:head>

<div class="campus-home">
	{#if data.dbError}
		<div class="container home-alert-wrap">
			<div class="alert alert-error" role="alert">{data.dbError}</div>
		</div>
	{/if}

	<section bind:this={heroEl} class="hero-stage-shell" aria-labelledby="hero-heading">
		<div class="hero-ambient" aria-hidden="true"></div>

		<!-- Full-bleed 3D Diorama Layer (rotates across full hero width with zero edge clipping) -->
		<div bind:this={canvasLayerEl} class="hero-canvas-layer">
			<div class="hero-diorama-glow" aria-hidden="true"></div>
			<div class="hero-3d-frame">
				{#if activeTab === '1'}
					<img
						class="hero-poster"
						class:is-hidden={dioramaReady}
						src={heroTheme === 'light' ? heroDioramaLight : heroDioramaDark}
						alt="Pratinjau 3D Gedung A10 Lantai 1 Teknik Informatika UNESA"
						width="960"
						height="503"
						fetchpriority="high"
						decoding="async"
					/>
				{/if}
				{#if activeTab === '3d'}
					{#if Campus3DComp}
						<Campus3DComp
							{rooms}
							initialAvatar={effectiveAvatar}
							isLoggedIn={Boolean(data.user)}
							onselectroom={openRoomInTwin}
						/>
					{/if}
				{:else if FloorDioramaComp}
					<FloorDioramaComp
						bind:this={dioramaRef}
						{rooms}
						activeFloor={activeTab}
						selectedRoomId={selectedPreviewRoomId}
						accessibilityMode={previewA11y}
						avatarConfig={effectiveAvatar}
						heroMode={true}
						compact={false}
						onselectroom={(room: TwinRoom) => (selectedPreviewRoomId = room.id_ruang)}
						onavatarroomchange={(room: TwinRoom | null) => (avatarInsideRoom = room)}
						onfloorchange={(next: StageTab) => (activeTab = next)}
						onready={() => (dioramaReady = true)}
					/>
				{/if}
			</div>
		</div>

		<div class="hero-stage-scrim" class:is-faded={hideHeroLockup} aria-hidden="true"></div>

		<div class="hero-grid hero-wide-container">
			<!-- Left Orbital Floor Compass: icons cleanly left of arc, dots directly on curve -->
			<nav class="floor-arc-rail" aria-label="Pilih lantai Gedung A10">
				<svg class="floor-arc-svg" viewBox="0 0 92 430" aria-hidden="true">
					<path
						d="M 54 24 Q 18 215 54 406"
						fill="none"
						stroke="var(--border-strong)"
						stroke-width="1.35"
						opacity="0.55"
					/>
					<path
						d="M 54 24 Q 18 215 54 406"
						pathLength="100"
						fill="none"
						stroke="var(--accent-terracotta)"
						stroke-width="2"
						stroke-dasharray="100"
						stroke-dashoffset={arcDashOffset}
						stroke-linecap="round"
						opacity="0.9"
					/>
					{#each ARC_STOPS as pt, idx (idx)}
						<circle
							cx={pt.x}
							cy={pt.y}
							r={idx === activeFloorIndex ? 4.5 : 2.6}
							fill={idx <= activeFloorIndex ? 'var(--accent-terracotta)' : 'var(--border-strong)'}
						/>
					{/each}
					<circle
						cx={activeArcPoint.x}
						cy={activeArcPoint.y}
						r="8.5"
						fill="none"
						stroke="var(--accent-terracotta)"
						stroke-width="1.4"
						opacity="0.85"
					/>
				</svg>

				<div class="floor-arc-nodes">
					{#each HERO_FLOORS as fl, idx (fl.id)}
						{@const isActive = activeTab === fl.id}
						{@const pt = ARC_STOPS[idx] ?? ARC_STOPS[0]}
						<button
							type="button"
							class="floor-arc-btn gsap-floor-node"
							class:is-active={isActive}
							aria-pressed={isActive}
							style:--arc-x={`${pt.x}px`}
							onclick={(e) => triggerFloorSelect(fl.id, e.currentTarget)}
						>
							<span class="floor-arc-icon" aria-hidden="true">
								<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
									<polygon
										points="12,3 21,8 12,13 3,8"
										fill={isActive ? 'rgba(240, 110, 45, 0.28)' : 'none'}
									/>
									<polyline points="3,12.5 12,17.5 21,12.5" opacity={isActive ? '0.95' : '0.65'} />
									<polyline points="3,16.8 12,21.8 21,16.8" opacity={isActive ? '0.75' : '0.45'} />
								</svg>
							</span>
							<span class="floor-arc-meta">
								<span class="floor-arc-code font-mono">
									{fl.id === 'auditorium' || fl.id === '3d' ? fl.label : fl.code}
								</span>
								{#if isActive}
									<span class="floor-arc-label">{fl.label} (AKTIF)</span>
									<span class="floor-arc-state font-mono">{floorOpenCount(fl.id)} KOSONG</span>
								{:else if fl.id !== 'auditorium' && fl.id !== '3d'}
									<span class="floor-arc-sub">{floorOpenCount(fl.id)} kosong</span>
								{/if}
							</span>
						</button>
					{/each}
				</div>
			</nav>

			<!-- Center-Left Monumental Typography Lockup -->
			<div class="hero-lockup-slot">
				{#if stageFocused && !scrolledPastTop}
					<button
						type="button"
						class="restore-lockup-btn font-mono"
						onclick={() => (stageFocused = false)}
					>
						Tampilkan Info
					</button>
				{/if}
				<div
					class="hero-lockup"
					class:is-faded={hideHeroLockup}
					aria-hidden={hideHeroLockup}
					inert={hideHeroLockup}
				>
				<span class="coord-stamp font-mono gsap-hero-item">
					<span class="coord-tick" aria-hidden="true"></span>
					<span>[ A10 ]</span>
					<span class="coord-tick" aria-hidden="true"></span>
				</span>

				<h1 id="hero-heading" class="hero-monument gsap-hero-item">
					<span>LYFEE</span>
					<span>IN A10</span>
				</h1>
				<p class="hero-kicker gsap-hero-item">PETA DIGITAL GEDUNG A10</p>

				<div class="hero-bracket-tag gsap-hero-item">
					<svg class="bracket-svg" viewBox="0 0 280 38" preserveAspectRatio="none" aria-hidden="true">
						<polygon
							points="13,1.2 267,1.2 278.5,19 267,36.8 13,36.8 1.5,19"
							fill="var(--accent-terracotta-soft)"
							stroke="var(--accent-terracotta)"
							stroke-width="1.5"
							vector-effect="non-scaling-stroke"
						/>
					</svg>
					<span class="hero-bracket-content">
						<img src={JTIF_LOGO} alt="Logo JTIF UNESA" width="20" height="19" data-a11y-keep="true" />
						<span class="hero-bracket-text">JURUSAN TEKNIK INFORMATIKA · JTIF</span>
					</span>
				</div>

				<div class="hero-prodi-strip gsap-hero-item" aria-label="Program studi di bawah Jurusan Teknik Informatika">
					{#each OFFICIAL_PRODI as prodi (prodi)}
						<span class="hero-prodi-pill" title={prodi}>
							<img
								src={PRODI_LOGOS[prodi]}
								alt={`Logo ${prodi}`}
								width="18"
								height="18"
								data-a11y-keep="true"
							/>
							<span class="font-mono">{PRODI_SHORT[prodi]}</span>
						</span>
					{/each}
				</div>

				<p class="hero-lead gsap-hero-item">
					Jelajahi Gedung A10 secara 3D, pantau ruang kosong, dan kelola jadwal kelas lebih cepat.
				</p>

				<div class="hero-cta-row gsap-hero-item">
					<a href="/studio" class="cta-amber">
						<AxIcon name="cube-map" size={16} />
						<span>MASUK &amp; JELAJAHI</span>
					</a>
					<button
						type="button"
						class="cta-cobalt"
						class:is-on={previewA11y}
						aria-pressed={previewA11y}
						onclick={handleHeroAccessibility}
					>
						<AxIcon name="wheelchair" size={16} />
						<span>AKSESIBILITAS</span>
					</button>
				</div>
				</div>
			</div>

			<!-- Right HUD Column (backdrop stays transparent to drag/rotate 3D below) -->
			<div class="hero-diorama-wrap gsap-hero-item">
				<aside class="telemetry-hud" aria-label="Status langsung Gedung A10">
					<h2 class="telemetry-hud__title font-mono">STATUS GEDUNG A10</h2>
					<ul class="telemetry-hud__list">
						<li>
							<span class="tel-dot tel-dot--open" aria-hidden="true"></span>
							<span class="font-mono">{openCount} RUANG KOSONG</span>
							<svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
								<rect x="3" y="4" width="14" height="11" rx="1.5" />
								<path d="M7 18h6M10 15v3" />
							</svg>
						</li>
						<li>
							<span class="tel-dot tel-dot--busy" aria-hidden="true"></span>
							<span class="font-mono">{activeCheckinCount} MAHASISWA ONLINE</span>
							<svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
								<circle cx="7.5" cy="6.5" r="2.5" />
								<circle cx="13.5" cy="7.5" r="2" />
								<path d="M3 16c0-2.4 2-4 4.5-4s4.5 1.6 4.5 4M12 16c.2-1.8 1.6-3 3.4-3 1.4 0 2.4.9 2.6 2.3" />
							</svg>
						</li>
						<li>
							<span class="tel-dot tel-dot--a11y" aria-hidden="true"></span>
							<span class="font-mono">{accessibleRooms.length} AKSES RAMAH DISABILITAS</span>
							<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
								<circle cx="11" cy="4.5" r="2" />
								<path d="M9 9.5h5l1.5 5H20" stroke-linecap="round" stroke-linejoin="round" />
								<path d="M13 14.5a4.5 4.5 0 1 1-4.5-4.5" stroke-linecap="round" />
							</svg>
						</li>
					</ul>
				</aside>
			</div>
		</div>

		<!-- Bottom Sculpted Trapezoidal Chibi Dock & Controls Strip -->
		<div class="hero-bottom hero-wide-container gsap-hero-item">
			<div class="avatar-dock-shell" data-tour="home-avatar" role="region" aria-label="Pemilih karakter Chibi mahasiswa">
				<div class="avatar-dock">
					<span class="avatar-dock__label">PILIH AVATAR CHIBI KAMU:</span>

					<div class="avatar-dock__presets">
						{#each AVATAR_PRESETS as preset (preset.id)}
							{@const isSelected = campusUi.activePresetId === preset.id}
							<button
								type="button"
								class="avatar-preset-btn"
								class:is-selected={isSelected}
								aria-pressed={isSelected}
								onclick={(e) => triggerPresetSelect(preset.id, e.currentTarget)}
							>
								<span class="preset-pedestal" aria-hidden="true"></span>
								<span class="preset-portrait">
									{#if PRESET_THUMBS[preset.id]}
										<img
											class="preset-portrait-img"
											src={PRESET_THUMBS[preset.id]}
											alt=""
											width="56"
											height="56"
											draggable="false"
											loading="eager"
											decoding="async"
										/>
									{:else if ChibiMiniAvatarComp}
										<ChibiMiniAvatarComp config={preset.config} size={56} cropBust={true} eager={true} />
									{/if}
								</span>
								<span class="avatar-preset-name">{preset.label}</span>
							</button>
						{/each}
					</div>

					<button
						type="button"
						class="dock-customize-btn"
						onclick={() => (avatarModalOpen = true)}
					>
						<AxIcon name="sliders" size={15} />
						<span>Kustomisasi</span>
					</button>
				</div>

				<div class="dock-telemetry-rail font-mono">
					<span><i class="tel-dot tel-dot--open" aria-hidden="true"></i> {openCount} RUANG KOSONG</span>
					<span><i class="tel-dot tel-dot--busy" aria-hidden="true"></i> {activeCheckinCount} MAHASISWA ONLINE</span>
					<span><i class="tel-dot tel-dot--a11y" aria-hidden="true"></i> {accessibleRooms.length} AKSES RAMAH DISABILITAS</span>
					{#if avatarInsideRoom}
						<button
							type="button"
							class="presence-open-btn"
							onclick={() => openRoomInTwin(avatarInsideRoom!)}
						>
							Buka {avatarInsideRoom.kode_ruang}
						</button>
					{:else}
						<span class="dock-floor-tag">LOKASI: {activeFloorLabel}</span>
					{/if}
				</div>
			</div>

			<div class="hero-bottom-right">
				<button
					type="button"
					class="corner-a11y-btn"
					onclick={() => (campusUi.a11yPanelOpen = true)}
				>
					<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
						<circle cx="11" cy="4.5" r="2" />
						<path d="M9 9.5h5l1.5 5H20" stroke-linecap="round" stroke-linejoin="round" />
						<path d="M13 14.5a4.5 4.5 0 1 1-4.5-4.5" stroke-linecap="round" />
					</svg>
					<span>AKSESIBILITAS</span>
				</button>
				<div class="orbit-hint font-mono">
					Seret putar · Gulir zoom · WASD jalan
				</div>
			</div>
		</div>
	</section>

	{#if avatarModalOpen && AvatarModalComp}
		<AvatarModalComp
			open={avatarModalOpen}
			initialConfig={effectiveAvatar}
			isLoggedIn={Boolean(data.user)}
			onclose={() => (avatarModalOpen = false)}
			onsaved={(cfg: Parameters<typeof campusUi.setAvatar>[0]) => {
				campusUi.setAvatar(cfg, true);
			}}
		/>
	{/if}

	<div class="home-below container">
		<section class="quality-band defer-paint" aria-labelledby="rated-heading">
			<div class="rated-column gsap-reveal-band">
				<div class="section-head">
					<div>
						<h2 id="rated-heading">Rekomendasi Ruang Berdasarkan Ulasan Fasilitas</h2>
					</div>
					<a href="/studio" class="text-link">Beri Ulasan di Peta A10</a>
				</div>

				{#if (data.topRatedRooms ?? []).length === 0}
					<div class="empty-panel">
						<p class="empty-panel__title">Belum ada ulasan fasilitas.</p>
						<p class="empty-panel__desc">
							Buka ruang di Peta A10 untuk menulis ulasan kondisi fasilitas.
						</p>
						<a href="/studio" class="btn btn-outline btn-sm">Pilih Ruang untuk Diulas</a>
					</div>
				{:else}
					<ol class="rated-list">
						{#each data.topRatedRooms as room (room.id_ruang)}
							<li class="rated-row">
								<div class="rated-row__main">
									<div class="rated-row__title">
										<span class="code-tag">{room.kode_ruang}</span>
										<strong>{room.nama_ruang}</strong>
										<span
											class="status-pill"
											class:status-pill--open={room.status_ruang === 'kosong'}
											class:status-pill--busy={room.status_ruang !== 'kosong'}
										>
											{room.status_ruang === 'kosong' ? 'Kosong' : 'Dipakai'}
										</span>
									</div>
									<p class="rated-row__meta">
										Lantai {room.lantai} · Kapasitas {room.kapasitas} kursi · {room.fasilitas.join(', ')}
									</p>
								</div>
								<div class="rated-row__score">
									<span class="score-num font-mono">{Number(room.avg_rating).toFixed(1)} / 5.0</span>
									<span class="score-count">{room.jumlah_ulasan} ulasan</span>
									<a
										href={`/studio?floor=${room.tipe_ruang === 'auditorium' ? 'auditorium' : room.lantai}&room=${encodeURIComponent(room.kode_ruang)}`}
										class="btn btn-outline btn-sm"
									>
										Buka Ruang
									</a>
								</div>
							</li>
						{/each}
					</ol>
				{/if}
			</div>

			<aside class="a11y-spec gsap-reveal-band" aria-labelledby="a11y-heading">
				<h2 id="a11y-heading">Aksesibilitas &amp; Sewa Auditorium</h2>
				<p class="section-sub">
					Ruang dengan jalur landai Lantai 1 dan akses lift menuju Auditorium.
				</p>

				<ul class="spec-list">
					{#each featuredAccessibleRooms as aRoom (aRoom.id_ruang)}
						<li class="spec-item">
							<div>
								<div class="spec-item__head">
									<span class="code-tag">{aRoom.kode_ruang}</span>
									<span class="status-pill status-pill--a11y">Akses Kursi Roda</span>
								</div>
								<p class="spec-item__name">{aRoom.nama_ruang}</p>
								<p class="spec-item__meta">
									Lantai {aRoom.lantai} · {aRoom.kapasitas} orang
									{#if Number(aRoom.tarif_sewa) > 0}
										· Tarif sewa {formatRupiah(Number(aRoom.tarif_sewa))}/sesi
									{:else}
										· Kelas akademik gratis
									{/if}
								</p>
							</div>
							<a
								href={`/studio?floor=${aRoom.tipe_ruang === 'auditorium' ? 'auditorium' : aRoom.lantai}&room=${encodeURIComponent(aRoom.kode_ruang)}`}
								class="text-link"
							>
								Lihat
							</a>
						</li>
					{/each}
				</ul>
			</aside>
		</section>

		<section class="campus-ledger defer-paint" aria-labelledby="schedule-heading">
			<div class="schedule-column">
				<div class="section-head">
					<div>
						<h2 id="schedule-heading">Agenda &amp; Peminjaman Ruang Terdekat</h2>
					</div>
					<a href="/booking" class="text-link">Lihat Semua Jadwal</a>
				</div>

				{#if (data.todayBookings ?? []).length === 0}
					<div class="empty-panel">
						<p class="empty-panel__title">Tidak ada peminjaman ruang aktif dalam 12 jam terakhir.</p>
						<p class="empty-panel__desc">
							Seluruh ruang reguler sedang terbuka untuk pengajuan kelas pengganti atau praktikum
							tambahan.
						</p>
						<a href="/booking" class="btn btn-outline btn-sm">Ajukan Peminjaman Baru</a>
					</div>
				{:else}
					<div class="table-scroll">
						<table class="ledger-table">
							<thead>
								<tr>
									<th>Ruang</th>
									<th>Waktu (WIB)</th>
									<th>Kegiatan / Mata Kuliah</th>
									<th>Pemohon</th>
									<th>Status</th>
								</tr>
							</thead>
							<tbody>
								{#each data.todayBookings.slice(0, 8) as item (item.id_peminjaman)}
									<tr>
										<td>
											<a
												href={`/studio?room=${encodeURIComponent(item.kode_ruang)}`}
												class="code-tag room-link"
											>
												{item.kode_ruang}
											</a>
										</td>
										<td class="font-mono time-cell">
											{formatWaktu(item.waktu_mulai)} - {formatWaktu(item.waktu_selesai)}
										</td>
										<td>
											{#if item.nama_matkul}
												<strong>{item.nama_matkul}</strong> ({item.nama_kelas})
											{:else}
												{item.catatan || item.jenis}
											{/if}
										</td>
										<td>{item.nama_pemohon ?? 'Tidak tercatat'}</td>
										<td>
											<span
												class="status-pill"
												class:status-pill--open={item.status === 'disetujui' || item.status === 'selesai'}
												class:status-pill--busy={item.status !== 'disetujui' && item.status !== 'selesai'}
											>
												{labelStatus(item.status)}
											</span>
										</td>
									</tr>
								{/each}
							</tbody>
						</table>
					</div>
				{/if}
			</div>

			<div class="community-column">
				<div class="feed-box" aria-labelledby="feed-heading">
					<div class="section-head">
						<h2 id="feed-heading">AX Feed Gedung A10</h2>
						<a href="/studio" class="text-link">Tulis Kabar</a>
					</div>

					{#if (data.feed ?? []).length === 0}
						<p class="muted-note">
							Belum ada kiriman kabar ruang atau diskusi hari ini. Masuk ke Peta A10 untuk membagikan
							info kelas kosong atau mencari rekan tim lomba.
						</p>
					{:else}
						<ul class="mini-feed">
							{#each data.feed.slice(0, 4) as post (post.id_post)}
								<li class="mini-feed__item">
									{#if ChibiMiniAvatarComp}
										<ChibiMiniAvatarComp config={post.avatar_config} size={38} />
									{:else}
										<span class="mini-avatar-ph" style:width="38px" style:height="38px" aria-hidden="true"></span>
									{/if}
									<div class="mini-feed__body">
										<div class="mini-feed__meta">
											<strong>{post.nama_lengkap}</strong>
											<span class="code-tag">{CATEGORY_LABELS[post.kategori] ?? post.kategori}</span>
											{#if post.kode_ruang}
												<span class="code-tag">{post.kode_ruang}</span>
											{/if}
										</div>
										<p class="mini-feed__text">{post.isi}</p>
									</div>
								</li>
							{/each}
						</ul>
					{/if}
				</div>

				<div class="xp-box" aria-labelledby="xp-heading">
					<div class="section-head">
						<h2 id="xp-heading">Peringkat Kontributor XP</h2>
						<span class="code-tag">AKTIF</span>
					</div>

					{#if (data.leaderboard ?? []).length === 0}
						<p class="muted-note">Belum ada data kontributor terdaftar.</p>
					{:else}
						<ol class="xp-list">
							{#each data.leaderboard.slice(0, 5) as person, idx (person.id_pengguna)}
								<li class="xp-row">
									<span class="xp-rank font-mono">#{idx + 1}</span>
									{#if ChibiMiniAvatarComp}
										<ChibiMiniAvatarComp config={person.avatar_config} size={32} />
									{:else}
										<span class="mini-avatar-ph" style:width="32px" style:height="32px" aria-hidden="true"></span>
									{/if}
									<div class="xp-person">
										<strong>{person.nama_lengkap}</strong>
										<span>{person.peran}</span>
									</div>
									<span class="xp-score font-mono">{person.xp} XP</span>
								</li>
							{/each}
						</ol>
					{/if}
				</div>
			</div>
		</section>
	</div>
</div>

<style>
	.campus-home {
		display: flex;
		flex-direction: column;
		padding-bottom: 64px;
	}

	.home-alert-wrap {
		padding-top: 16px;
	}

	.hero-wide-container {
		width: 100%;
		max-width: 1400px;
		margin: 0 auto;
		padding: 0 22px;
	}

	.hero-stage-shell {
		position: relative;
		overflow: clip;
		min-height: clamp(680px, 84vh, 800px);
		display: flex;
		flex-direction: column;
		justify-content: space-between;
		padding: 20px 0 26px;
		border-bottom: 1px solid color-mix(in srgb, var(--border-subtle) 70%, transparent);
		background:
			radial-gradient(54% 66% at 69% 46%, rgba(240, 110, 45, 0.2) 0%, transparent 72%),
			radial-gradient(40% 52% at 24% 48%, rgba(245, 158, 11, 0.11) 0%, transparent 74%),
			var(--bg-canvas);
	}

	:global([data-theme='light']) .hero-stage-shell {
		background:
			radial-gradient(54% 66% at 69% 46%, rgba(184, 66, 16, 0.09) 0%, transparent 72%),
			radial-gradient(40% 52% at 24% 48%, rgba(21, 64, 140, 0.08) 0%, transparent 74%),
			var(--bg-canvas);
	}

	.hero-ambient {
		position: absolute;
		inset: 0;
		pointer-events: none;
	}

	.hero-canvas-layer {
		position: absolute;
		inset: 0;
		z-index: 1;
	}

	.hero-3d-frame {
		position: relative;
		z-index: 2;
		width: 100%;
		height: 100%;
	}

	.hero-poster {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		object-fit: cover;
		object-position: center;
		pointer-events: none;
		z-index: 1;
		transition: opacity 220ms ease;
	}

	.hero-poster.is-hidden {
		opacity: 0;
	}

	.hero-stage-scrim {
		position: absolute;
		inset: 0;
		z-index: 2;
		pointer-events: none;
		background: linear-gradient(
			90deg,
			var(--bg-canvas) 0%,
			color-mix(in srgb, var(--bg-canvas) 92%, transparent) 28%,
			color-mix(in srgb, var(--bg-canvas) 54%, transparent) 42%,
			transparent 56%
		);
		transition: opacity 300ms ease;
	}

	.hero-stage-scrim.is-faded {
		opacity: 0;
	}

	.hero-grid {
		position: relative;
		z-index: 3;
		pointer-events: none;
		display: grid;
		grid-template-columns: 224px minmax(300px, 410px) minmax(0, 1fr);
		gap: 18px;
		align-items: center;
		flex: 1 0 auto;
	}

	/* Left Orbital Floor Compass */
	.floor-arc-rail {
		position: relative;
		pointer-events: auto;
		display: flex;
		align-items: center;
		min-height: 430px;
	}

	.floor-arc-svg {
		position: absolute;
		left: 10px;
		top: 0;
		width: 92px;
		height: 430px;
		pointer-events: none;
	}

	.floor-arc-nodes {
		position: relative;
		z-index: 2;
		display: flex;
		flex-direction: column;
		justify-content: space-between;
		height: 430px;
		padding: 0;
		width: 100%;
	}

	.floor-arc-btn {
		display: grid;
		grid-template-columns: 26px 26px minmax(0, 1fr);
		align-items: center;
		min-height: 48px;
		padding: 2px 6px 2px 0;
		margin-left: calc(var(--arc-x, 42px) - 30px);
		border: 0;
		border-radius: 10px;
		background: transparent;
		color: var(--text-muted);
		text-align: left;
		font-family: var(--font-sans);
		transition: color 160ms ease, transform 160ms ease;
	}

	.floor-arc-icon {
		grid-column: 1;
		width: 26px;
		height: 26px;
		display: grid;
		place-items: center;
		color: var(--text-muted);
		transition: color 160ms ease, transform 160ms ease;
	}

	.floor-arc-meta {
		grid-column: 3;
		display: flex;
		flex-direction: column;
		line-height: 1.15;
		min-width: 0;
	}

	.floor-arc-code {
		font-size: 0.82rem;
		font-weight: 700;
		color: var(--text-secondary);
		letter-spacing: 0.04em;
	}

	.floor-arc-sub {
		font-size: 0.68rem;
		color: var(--text-muted);
	}

	.floor-arc-label {
		font-size: 0.78rem;
		font-weight: 800;
		letter-spacing: 0.03em;
		color: var(--text-primary);
	}

	.floor-arc-state {
		margin-top: 2px;
		font-size: 0.66rem;
		font-weight: 700;
		color: var(--accent-terracotta);
	}

	.floor-arc-btn:hover:not(.is-active) {
		color: var(--text-primary);
		transform: translateX(3px);
	}

	.floor-arc-btn:hover:not(.is-active) .floor-arc-icon,
	.floor-arc-btn:hover:not(.is-active) .floor-arc-code {
		color: var(--accent-terracotta);
	}

	.floor-arc-btn.is-active {
		color: var(--text-primary);
	}

	.floor-arc-btn.is-active .floor-arc-icon {
		color: var(--accent-terracotta);
		transform: scale(1.1);
	}

	.floor-arc-btn.is-active .floor-arc-code {
		font-size: 1.38rem;
		line-height: 1;
		color: var(--accent-terracotta);
	}

	/* Center-Left Monumental Editorial Lockup */
	.hero-lockup-slot {
		position: relative;
	}

	.restore-lockup-btn {
		position: relative;
		z-index: 4;
		pointer-events: auto;
		display: inline-flex;
		align-items: center;
		min-height: 44px;
		padding: 8px 16px;
		border-radius: 999px;
		border: 1px solid color-mix(in srgb, var(--accent-terracotta) 60%, var(--border-strong));
		background: rgba(11, 17, 32, 0.86);
		color: var(--text-primary);
		font-size: 0.75rem;
		font-weight: 700;
		letter-spacing: 0.04em;
		transition: border-color 150ms ease, background-color 150ms ease;
	}

	:global([data-theme='light']) .restore-lockup-btn {
		background: rgba(255, 255, 255, 0.94);
	}

	.restore-lockup-btn:hover {
		border-color: var(--accent-terracotta);
	}

	.hero-lockup {
		position: relative;
		pointer-events: auto;
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 12px;
		transition: opacity 280ms ease, transform 280ms ease;
	}

	.hero-lockup.is-faded {
		opacity: 0;
		transform: translate3d(-14px, 0, 0);
		pointer-events: none;
	}

	.coord-stamp {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		font-size: 0.82rem;
		font-weight: 700;
		color: var(--accent-terracotta);
		letter-spacing: 0.16em;
	}

	.coord-tick {
		width: 14px;
		height: 1px;
		background-color: color-mix(in srgb, var(--accent-terracotta) 65%, transparent);
	}

	.hero-monument {
		font-family: var(--font-monument);
		font-weight: 800;
		font-size: clamp(3.3rem, 5.2vw, 5.05rem);
		line-height: 0.93;
		letter-spacing: 0.015em;
		display: flex;
		flex-direction: column;
		color: var(--hero-gold-from);
		text-shadow:
			0 2px 0 rgba(160, 82, 24, 0.62),
			0 16px 36px rgba(240, 110, 45, 0.25);
	}

	:global([data-theme='light']) .hero-monument {
		color: var(--hero-gold-from);
		text-shadow: 0 2px 0 rgba(184, 66, 16, 0.18);
	}

	.hero-kicker {
		margin-top: 2px;
		font-family: var(--font-display);
		font-size: 1.02rem;
		font-weight: 700;
		letter-spacing: 0.12em;
		color: var(--text-primary);
	}

	.hero-bracket-tag {
		position: relative;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		padding: 8px 26px;
		color: var(--text-primary);
		font-size: 0.84rem;
		font-weight: 800;
		letter-spacing: 0.08em;
	}

	.bracket-svg {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		pointer-events: none;
	}

	.hero-bracket-content {
		position: relative;
		z-index: 1;
		display: inline-flex;
		align-items: center;
		gap: 8px;
	}

	.hero-bracket-content img {
		width: 20px;
		height: 20px;
		object-fit: contain;
		flex-shrink: 0;
	}

	.hero-bracket-text {
		position: relative;
		z-index: 1;
	}

	.hero-prodi-strip {
		display: inline-flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 8px;
		margin-top: 2px;
	}

	.hero-prodi-pill {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		padding: 4px 9px;
		border-radius: 999px;
		border: 1px solid var(--border-subtle);
		background-color: var(--bg-surface);
		font-size: 0.72rem;
		font-weight: 700;
		color: var(--text-secondary);
	}

	.hero-prodi-pill img {
		width: 18px;
		height: 18px;
		object-fit: contain;
		display: block;
	}

	.hero-lead {
		margin-top: 2px;
		max-width: 36ch;
		font-size: 0.94rem;
		line-height: 1.56;
		color: var(--text-secondary);
	}

	.hero-cta-row {
		margin-top: 6px;
		display: flex;
		flex-wrap: wrap;
		gap: 12px;
	}

	.cta-amber,
	.cta-cobalt {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 8px;
		min-height: 46px;
		padding: 11px 22px;
		border-radius: 999px;
		font-family: var(--font-sans);
		font-size: 0.82rem;
		font-weight: 800;
		letter-spacing: 0.04em;
		text-decoration: none;
		transition:
			transform 150ms ease,
			background-color 150ms ease,
			border-color 150ms ease;
	}

	.cta-amber {
		background: linear-gradient(180deg, #f5823d 0%, #c84b15 100%);
		border: 1.5px solid #ffad76;
		color: #ffffff;
		box-shadow:
			inset 0 1px 0 rgba(255, 255, 255, 0.34),
			0 10px 26px rgba(200, 75, 21, 0.38);
	}

	:global([data-theme='light']) .cta-amber {
		background: var(--accent-terracotta);
		border-color: var(--accent-terracotta);
		color: #ffffff;
	}

	.cta-amber:hover {
		transform: translateY(-1px);
	}

	.cta-cobalt {
		background: linear-gradient(180deg, #1d54a8 0%, #103269 100%);
		border: 1.5px solid #75b4fc;
		color: #ffffff;
		box-shadow:
			inset 0 1px 0 rgba(255, 255, 255, 0.28),
			0 8px 24px rgba(21, 64, 140, 0.3);
	}

	:global([data-theme='light']) .cta-cobalt {
		background: var(--brand-cobalt);
		border-color: var(--brand-cobalt);
		color: #ffffff;
	}

	.cta-cobalt.is-on,
	.cta-cobalt:hover {
		transform: translateY(-1px);
		border-color: #bae0ff;
	}

	/* Right Column Telemetry HUD container */
	.hero-diorama-wrap {
		position: relative;
		align-self: stretch;
		min-width: 0;
		pointer-events: none;
	}

	.hero-diorama-glow {
		position: absolute;
		right: 6%;
		top: 12%;
		width: min(56vw, 760px);
		height: 76%;
		border-radius: 50%;
		background: radial-gradient(circle, rgba(240, 110, 45, 0.24) 0%, rgba(245, 158, 11, 0.08) 42%, transparent 72%);
		pointer-events: none;
		z-index: 0;
	}

	:global([data-theme='light']) .hero-diorama-glow {
		background: radial-gradient(circle, rgba(184, 66, 16, 0.1) 0%, transparent 72%);
	}

	/* HUD 1 of 2 allowed subtle glass surfaces */
	.telemetry-hud {
		position: absolute;
		top: 4px;
		right: 0;
		z-index: 7;
		padding: 12px 16px;
		clip-path: polygon(10px 0, 100% 0, 100% calc(100% - 10px), calc(100% - 10px) 100%, 0 100%, 0 10px);
		border: 1px solid color-mix(in srgb, var(--accent-terracotta) 35%, var(--border-strong));
		background: rgba(11, 17, 32, 0.92);
		color: #f5f7fc;
		pointer-events: auto;
		box-shadow: 0 14px 32px rgba(5, 8, 17, 0.34);
	}

	:global([data-theme='light']) .telemetry-hud {
		background: rgba(255, 255, 255, 0.94);
		color: #111827;
		box-shadow: 0 12px 26px rgba(17, 24, 39, 0.1);
	}

	.telemetry-hud__title {
		font-size: 0.7rem;
		font-weight: 700;
		letter-spacing: 0.1em;
		color: var(--text-muted);
		margin-bottom: 8px;
	}

	.telemetry-hud__list {
		list-style: none;
		display: flex;
		flex-direction: column;
		gap: 6px;
		font-size: 0.73rem;
		font-weight: 700;
	}

	.telemetry-hud__list li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
	}

	.telemetry-hud__list svg {
		color: var(--text-muted);
		flex-shrink: 0;
	}

	.tel-dot {
		display: inline-block;
		width: 7px;
		height: 7px;
		border-radius: 50%;
		flex-shrink: 0;
	}

	.tel-dot--open {
		background-color: var(--state-open);
	}
	.tel-dot--busy {
		background-color: var(--state-busy);
	}
	.tel-dot--a11y {
		background-color: var(--state-a11y);
	}

	.presence-open-btn {
		padding: 3px 9px;
		border-radius: 999px;
		border: 0;
		background-color: var(--accent-terracotta);
		color: #ffffff;
		font-family: inherit;
		font-size: 0.7rem;
		font-weight: 700;
	}

	.dock-floor-tag {
		color: var(--accent-terracotta);
	}

	/* Bottom Sculpted Trapezoidal Chibi Dock */
	.hero-bottom {
		position: relative;
		z-index: 4;
		pointer-events: none;
		margin-top: 10px;
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: end;
		gap: 18px;
		padding-right: 196px;
	}

	.avatar-dock-shell,
	.hero-bottom-right {
		pointer-events: auto;
	}

	.avatar-dock-shell {
		justify-self: center;
		width: min(100%, 760px);
		display: flex;
		flex-direction: column;
		align-items: center;
	}

	.avatar-dock {
		position: relative;
		width: 100%;
		display: flex;
		align-items: center;
		justify-content: space-between;
		flex-wrap: wrap;
		gap: 14px;
		padding: 10px 26px 12px;
		border-radius: 18px 18px 8px 8px;
		border: 1.5px solid color-mix(in srgb, var(--accent-terracotta) 38%, var(--border-strong));
		background: var(--bg-surface);
		box-shadow: 0 18px 40px rgba(5, 8, 17, 0.28);
		overflow: visible;
	}

	.avatar-dock__label {
		font-size: 0.74rem;
		font-weight: 800;
		letter-spacing: 0.05em;
		color: var(--text-secondary);
	}

	.avatar-dock__presets {
		display: flex;
		align-items: flex-end;
		gap: 10px;
	}

	.avatar-preset-btn {
		position: relative;
		display: flex;
		flex-direction: column;
		align-items: center;
		min-width: 66px;
		min-height: 54px;
		padding: 2px 6px 4px;
		border: 0;
		border-radius: 10px;
		background: transparent;
		color: var(--text-secondary);
		font-family: var(--font-sans);
		font-size: 0.72rem;
		font-weight: 700;
		transition: color 150ms ease, transform 150ms ease;
	}

	.preset-portrait {
		position: relative;
		z-index: 2;
		margin-top: -26px;
		transition: transform 180ms ease;
	}

	.preset-portrait-img {
		width: 56px;
		height: 56px;
		display: block;
		object-fit: contain;
		border-radius: var(--radius-sm);
	}

	.preset-pedestal {
		position: absolute;
		bottom: 18px;
		left: 50%;
		transform: translateX(-50%);
		width: 50px;
		height: 12px;
		border-radius: 50%;
		border: 1.5px solid transparent;
		opacity: 0.45;
		transition: border-color 150ms ease, background-color 150ms ease, opacity 150ms ease;
	}

	.avatar-preset-btn:hover .preset-portrait {
		transform: translateY(-4px);
	}

	.avatar-preset-btn.is-selected {
		color: var(--accent-terracotta);
	}

	.avatar-preset-btn.is-selected .preset-portrait {
		transform: translateY(-5px) scale(1.06);
	}

	.avatar-preset-btn.is-selected .preset-pedestal {
		border-color: var(--accent-terracotta);
		background-color: var(--accent-terracotta-soft);
		opacity: 1;
		box-shadow: 0 0 14px rgba(240, 110, 45, 0.45);
	}

	.dock-customize-btn {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		min-height: 40px;
		padding: 7px 14px;
		border-radius: 10px;
		border: 1px solid var(--border-strong);
		background-color: var(--bg-elevated);
		color: var(--text-primary);
		font-family: var(--font-sans);
		font-size: 0.78rem;
		font-weight: 700;
		transition: border-color 140ms ease, color 140ms ease;
	}

	.dock-customize-btn:hover {
		border-color: var(--accent-terracotta);
		color: var(--accent-terracotta);
	}

	.dock-telemetry-rail {
		width: 92%;
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 16px;
		padding: 7px 18px;
		border-radius: 0 0 14px 14px;
		border: 1px solid var(--border-subtle);
		border-top: 0;
		background-color: var(--bg-sunken);
		font-size: 0.69rem;
		font-weight: 700;
		color: var(--text-secondary);
	}

	.dock-telemetry-rail span {
		display: inline-flex;
		align-items: center;
		gap: 6px;
	}

	.hero-bottom-right {
		display: flex;
		flex-direction: column;
		align-items: flex-end;
		gap: 8px;
	}

	.corner-a11y-btn {
		display: inline-flex;
		align-items: center;
		gap: 7px;
		min-height: 40px;
		padding: 7px 16px;
		border-radius: 999px;
		border: 1.5px solid var(--brand-cobalt);
		background-color: var(--brand-cobalt-soft);
		color: var(--brand-cobalt);
		font-family: var(--font-sans);
		font-size: 0.76rem;
		font-weight: 800;
	}

	.corner-a11y-btn:hover {
		background-color: var(--brand-cobalt);
		color: var(--text-on-brand);
	}

	.orbit-hint {
		padding: 6px 12px;
		border-radius: 999px;
		border: 1px solid var(--border-subtle);
		background-color: var(--bg-surface);
		color: var(--text-muted);
		font-size: 0.67rem;
		font-weight: 700;
		white-space: nowrap;
	}

	/* Below-the-fold sections */
	.home-below {
		display: flex;
		flex-direction: column;
		gap: 36px;
		padding-top: 36px;
	}

	.quality-band {
		display: grid;
		grid-template-columns: minmax(0, 1.45fr) minmax(0, 1fr);
		gap: 24px;
		align-items: start;
	}

	.rated-column,
	.a11y-spec,
	.schedule-column,
	.feed-box,
	.xp-box {
		min-width: 0;
		max-width: 100%;
		background: var(--bg-surface);
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-md);
		padding: 22px;
	}

	.section-head {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: 12px;
		margin-bottom: 16px;
	}

	.section-head h2,
	.a11y-spec h2 {
		font-size: 1.18rem;
		color: var(--text-primary);
	}

	.a11y-spec h2 {
		margin-bottom: 6px;
	}

	.section-sub {
		font-size: 0.88rem;
		color: var(--text-muted);
		max-width: 62ch;
		margin-top: 4px;
	}

	.text-link {
		color: var(--brand-cobalt);
		font-size: 0.85rem;
		font-weight: 600;
		text-decoration: none;
		white-space: nowrap;
	}

	.text-link:hover {
		text-decoration: underline;
	}

	.empty-panel {
		padding: 18px;
		border-radius: var(--radius-sm);
		border: 1px dashed var(--border-strong);
		background: var(--bg-sunken);
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 8px;
	}

	.empty-panel__title {
		font-weight: 700;
		font-size: 0.92rem;
		color: var(--text-primary);
	}

	.empty-panel__desc {
		font-size: 0.86rem;
		color: var(--text-secondary);
		max-width: 58ch;
	}

	.rated-list {
		list-style: none;
		display: flex;
		flex-direction: column;
		gap: 12px;
	}

	.rated-row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 14px;
		padding: 14px;
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-sm);
		background: var(--bg-sunken);
	}

	.rated-row__title {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
		margin-bottom: 4px;
	}

	.rated-row__meta {
		font-size: 0.83rem;
		color: var(--text-muted);
	}

	.rated-row__score {
		display: flex;
		align-items: center;
		gap: 10px;
	}

	.score-num {
		font-weight: 700;
		font-size: 0.95rem;
		color: var(--text-primary);
	}

	.score-count {
		font-size: 0.78rem;
		color: var(--text-muted);
	}

	.spec-list {
		list-style: none;
		display: flex;
		flex-direction: column;
		gap: 10px;
		margin-top: 16px;
	}

	.spec-item {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		padding: 12px;
		border-radius: var(--radius-sm);
		border: 1px solid var(--border-subtle);
		background: var(--bg-sunken);
	}

	.spec-item__head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 6px;
		margin-bottom: 4px;
	}

	.spec-item__name {
		font-weight: 600;
		font-size: 0.9rem;
		color: var(--text-primary);
	}

	.spec-item__meta {
		font-size: 0.8rem;
		color: var(--text-muted);
	}

	.campus-ledger {
		display: grid;
		grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr);
		gap: 24px;
		align-items: start;
	}

	.community-column {
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 20px;
	}

	.table-scroll {
		width: 100%;
		max-width: 100%;
		overflow-x: auto;
	}

	.ledger-table {
		width: 100%;
		border-collapse: collapse;
		font-size: 0.86rem;
	}

	.ledger-table th,
	.ledger-table td {
		text-align: left;
		padding: 11px 10px;
		border-bottom: 1px solid var(--border-subtle);
		vertical-align: middle;
	}

	.ledger-table th {
		font-size: 0.76rem;
		font-weight: 700;
		text-transform: uppercase;
		letter-spacing: 0.04em;
		color: var(--text-muted);
		background: var(--bg-sunken);
	}

	.room-link {
		text-decoration: none;
	}

	.room-link:hover {
		border-color: var(--brand-cobalt);
		color: var(--brand-cobalt);
	}

	.time-cell {
		font-size: 0.8rem;
		white-space: nowrap;
		color: var(--text-secondary);
	}

	.muted-note {
		font-size: 0.86rem;
		color: var(--text-muted);
		line-height: 1.55;
	}

	.mini-feed,
	.xp-list {
		list-style: none;
		display: flex;
		flex-direction: column;
		gap: 12px;
	}

	.mini-feed__item {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		gap: 10px;
		padding-bottom: 12px;
		border-bottom: 1px solid var(--border-subtle);
	}

	.mini-feed__item:last-child {
		padding-bottom: 0;
		border-bottom: 0;
	}

	.mini-feed__meta {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 6px;
		font-size: 0.82rem;
		margin-bottom: 4px;
	}

	.mini-feed__text {
		font-size: 0.85rem;
		color: var(--text-secondary);
		overflow-wrap: anywhere;
	}

	.mini-avatar-ph {
		display: inline-block;
		flex-shrink: 0;
		border-radius: var(--radius-sm);
		background-color: var(--bg-sunken);
		border: 1px solid var(--border-subtle);
	}

	.xp-row {
		display: grid;
		grid-template-columns: 28px auto minmax(0, 1fr) auto;
		align-items: center;
		gap: 10px;
		padding: 8px 10px;
		border-radius: var(--radius-sm);
		background: var(--bg-sunken);
		border: 1px solid var(--border-subtle);
	}

	.xp-rank {
		font-size: 0.8rem;
		font-weight: 700;
		color: var(--text-muted);
	}

	.xp-person {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}

	.xp-person strong {
		font-size: 0.85rem;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.xp-person span {
		font-size: 0.75rem;
		color: var(--text-muted);
		text-transform: capitalize;
	}

	.xp-score {
		font-size: 0.82rem;
		font-weight: 700;
		color: var(--brand-cobalt);
	}

	@media (max-width: 1140px) {
		.hero-stage-shell {
			min-height: auto;
			display: flex;
			flex-direction: column;
		}

		.hero-grid {
			order: 1;
			grid-template-columns: 1fr;
			gap: 16px;
			pointer-events: auto;
		}

		.hero-canvas-layer {
			order: 2;
			position: relative;
			height: 430px;
			margin-top: 12px;
		}

		.hero-poster {
			object-position: 64% center;
		}

		.hero-stage-scrim {
			display: none;
		}

		.floor-arc-rail {
			min-height: auto;
		}

		.floor-arc-svg {
			display: none;
		}

		.floor-arc-nodes {
			flex-direction: row;
			flex-wrap: wrap;
			height: auto;
			gap: 8px;
		}

		.floor-arc-btn {
			display: inline-flex;
			gap: 8px;
			margin-left: 0;
			padding: 6px 12px;
			border: 1px solid var(--border-subtle);
			background-color: var(--bg-surface);
		}

		.floor-arc-btn.is-active {
			border-color: var(--accent-terracotta);
		}

		.telemetry-hud {
			position: static;
			margin-top: 8px;
		}

		.hero-bottom {
			order: 3;
			grid-template-columns: 1fr;
			justify-items: center;
			padding-right: 22px;
			margin-top: 18px;
		}

		.hero-bottom-right {
			align-items: center;
		}

		.preset-portrait {
			margin-top: -10px;
		}

		.quality-band,
		.campus-ledger {
			grid-template-columns: 1fr;
		}
	}

	@media (max-width: 680px) {
		.hero-wide-container {
			padding: 0 14px;
		}

		.hero-canvas-layer {
			height: 360px;
		}

		.avatar-dock {
			padding: 12px 14px;
		}

		.avatar-dock__presets {
			flex-wrap: wrap;
			justify-content: center;
			padding-top: 12px;
		}

		.preset-portrait {
			margin-top: 0;
		}
	}
</style>
