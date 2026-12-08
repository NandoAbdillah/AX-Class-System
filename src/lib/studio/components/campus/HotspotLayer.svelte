<script lang="ts">
	/**
	 * Projected architectural pins for the 3D Gedung A10 exterior viewer.
	 * Positions arrive in canvas pixels from BuildingViewer3D; occluded pins
	 * are hidden from pointer and keyboard focus.
	 */
	import type { BuildingHotspot } from '../../types';
	import { BUILDING_HOTSPOTS, type HotspotProjection } from '../../data/hotspots';

	interface Props {
		pins: HotspotProjection[];
	}

	let { pins }: Props = $props();

	let activeId = $state<string | null>(null);
	let closeEl = $state<HTMLButtonElement>();

	const active = $derived(BUILDING_HOTSPOTS.find((hotspot) => hotspot.id === activeId) ?? null);
	const activePin = $derived(pins.find((pin) => pin.id === activeId));

	function open(hotspot: BuildingHotspot): void {
		activeId = hotspot.id;
	}

	function close(): void {
		activeId = null;
	}

	$effect(() => {
		if (!activeId) return;
		const handleKey = (event: KeyboardEvent): void => {
			if (event.key === 'Escape') close();
		};
		window.addEventListener('keydown', handleKey);
		return () => window.removeEventListener('keydown', handleKey);
	});

	$effect(() => {
		if (activeId) closeEl?.focus();
	});
</script>

<div class="hotspots">
	{#each BUILDING_HOTSPOTS as hotspot (hotspot.id)}
		{@const pin = pins.find((candidate) => candidate.id === hotspot.id)}
		<button
			type="button"
			class="hotspots__pin"
			class:is-hidden={!pin?.visible}
			style:transform={`translate3d(${pin?.x ?? 0}px, ${pin?.y ?? 0}px, 0) translate(-50%, -50%)`}
			aria-label={`Titik fasad: ${hotspot.label}`}
			aria-expanded={activeId === hotspot.id}
			tabindex={pin?.visible ? 0 : -1}
			onclick={() => open(hotspot)}
		>
			<span class="hotspots__pin-core" aria-hidden="true"></span>
			<span class="hotspots__pin-label">{hotspot.label}</span>
		</button>
	{/each}

	{#if active}
		<aside
			class="hotspots__card"
			aria-label={`Informasi fasad: ${active.title}`}
			style:--pin-x={activePin ? `${activePin.x}px` : '50%'}
			style:--pin-y={activePin ? `${activePin.y}px` : '50%'}
		>
			<header class="hotspots__card-head">
				<span class="code-tag">
					A10.{String(BUILDING_HOTSPOTS.indexOf(active) + 1).padStart(2, '0')}
				</span>
				<h3 class="hotspots__card-title">{active.title}</h3>
				<button
					bind:this={closeEl}
					type="button"
					class="hotspots__card-close"
					aria-label="Tutup kartu informasi fasad"
					onclick={close}
				>
					<svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
						<path
							d="M18 6L6 18M6 6L18 18"
							stroke="currentColor"
							stroke-width="2.2"
							stroke-linecap="round"
						/>
					</svg>
				</button>
			</header>
			<p class="hotspots__card-desc">{active.description}</p>
		</aside>
	{/if}
</div>

<style>
	.hotspots {
		position: absolute;
		inset: 0;
		z-index: 3;
		pointer-events: none;
	}

	.hotspots__pin {
		position: absolute;
		top: 0;
		left: 0;
		display: grid;
		justify-items: center;
		gap: 5px;
		padding: 4px;
		border: 0;
		background: transparent;
		pointer-events: auto;
		transition:
			opacity 160ms ease,
			transform 160ms ease;
	}

	.hotspots__pin.is-hidden {
		opacity: 0;
		pointer-events: none;
	}

	.hotspots__pin-core {
		width: 14px;
		height: 14px;
		border: 2px solid var(--bg-surface);
		border-radius: 50%;
		background: var(--accent-terracotta);
		box-shadow: 0 2px 6px rgba(18, 24, 38, 0.28);
		transition:
			transform 140ms ease,
			background-color 140ms ease;
	}

	.hotspots__pin:hover .hotspots__pin-core,
	.hotspots__pin[aria-expanded='true'] .hotspots__pin-core {
		background: var(--brand-cobalt);
		transform: scale(1.22);
	}

	.hotspots__pin-label {
		padding: 3px 9px;
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-xs);
		background: var(--bg-surface);
		color: var(--text-primary);
		font-size: 0.72rem;
		font-weight: 600;
		line-height: 1.25;
		white-space: nowrap;
		box-shadow: 0 3px 10px rgba(18, 24, 38, 0.12);
	}

	.hotspots__card {
		position: absolute;
		left: clamp(10px, calc(var(--pin-x, 50%) - 136px), calc(100% - 282px));
		top: clamp(10px, calc(var(--pin-y, 50%) - 168px), calc(100% - 178px));
		z-index: 6;
		display: grid;
		gap: 10px;
		width: min(272px, calc(100% - 20px));
		padding: 14px 16px;
		background: var(--bg-surface);
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-md);
		box-shadow: var(--shadow-drawer);
		pointer-events: auto;
		animation: hotspot-card-pop 160ms cubic-bezier(0.22, 1, 0.36, 1) both;
	}

	.hotspots__card-head {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		align-items: center;
		gap: 8px;
		padding-bottom: 8px;
		border-bottom: 1px solid var(--border-subtle);
	}

	.hotspots__card-title {
		margin: 0;
		min-width: 0;
		font-size: 0.88rem;
		font-weight: 700;
		color: var(--text-primary);
		overflow-wrap: anywhere;
	}

	.hotspots__card-close {
		display: inline-grid;
		place-items: center;
		width: 28px;
		height: 28px;
		padding: 0;
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-xs);
		background: var(--bg-sunken);
		color: var(--text-primary);
	}

	.hotspots__card-close:hover {
		border-color: var(--border-strong);
	}

	.hotspots__card-desc {
		margin: 0;
		font-size: 0.82rem;
		line-height: 1.5;
		color: var(--text-secondary);
		overflow-wrap: anywhere;
	}

	@keyframes hotspot-card-pop {
		from {
			transform: scale(0.96);
			opacity: 0;
		}
		to {
			transform: scale(1);
			opacity: 1;
		}
	}
</style>
