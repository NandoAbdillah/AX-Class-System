<script lang="ts">
	/**
	 * Campus Stage: parallax sky behind the live A10 GLB viewer, projected
	 * hotspot pins on top, turntable rail and asset info below. The azimuth is
	 * owned here so dragging the 3D stage and clicking the rail stay in sync.
	 */
	import { BUILDING_ASSET } from '../../data/assetManifest';
	import type { HotspotProjection } from '../../data/hotspots';
	import { studio } from '../../stores/studio.svelte.ts';
	import BuildingViewer3D from './BuildingViewer3D.svelte';
	import HotspotLayer from './HotspotLayer.svelte';
	import ParallaxSky from './ParallaxSky.svelte';
	import TurntableRail from './TurntableRail.svelte';

	const ASSET_SIZE_MB = 43.4;

	let azimuth = $state(0);
	let pins = $state<HotspotProjection[]>([]);

	function handleAzimuth(next: number): void {
		azimuth = next;
	}

	function handlePins(next: HotspotProjection[]): void {
		pins = next;
	}
</script>

<section class="campus" aria-label="Campus Stage">
	<div class="campus__stage">
		<ParallaxSky />

		<span class="campus__chip font-ui">GEDUNG A10 • TEKNIK INFORMATIKA UNESA</span>

		<div class="campus__viewer">
			<BuildingViewer3D
				{azimuth}
				onazimuthchange={handleAzimuth}
				onhotspots={handlePins}
			/>
			<HotspotLayer {pins} />
		</div>

		<div class="campus__rail">
			<TurntableRail {azimuth} onrotate={handleAzimuth} />
		</div>
	</div>

	<div class="campus__info font-mono">
		<span>{BUILDING_ASSET.src.split('/').pop() ?? 'A10.glb'} • {ASSET_SIZE_MB} MB</span>
		<span>LAZY-LOAD: HANYA SAAT MODUL CAMPUS MOUNT</span>
		<span>THEME: {studio.theme.toUpperCase()}</span>
	</div>
</section>

<style>
	.campus {
		display: grid;
		gap: var(--space-3);
		min-width: 0;
	}

	.campus__stage {
		position: relative;
		display: flex;
		flex-direction: column;
		min-width: 0;
		min-height: 70vh;
		overflow: hidden;
		border: 2px solid var(--ti-navy);
		border-radius: var(--radius-lg);
		background: var(--ti-surface-alt);
		box-shadow: 0 5px 0 0 var(--ti-shadow);
	}

	.campus__chip {
		position: absolute;
		top: var(--space-3);
		left: var(--space-3);
		z-index: 4;
		max-width: calc(100% - 24px);
		padding: 6px 12px;
		border: 2px solid var(--ti-navy);
		border-radius: var(--radius-sm);
		background: var(--ti-surface);
		color: var(--ti-navy);
		font-size: 0.72rem;
		line-height: 1.3;
		overflow-wrap: anywhere;
		box-shadow: 0 3px 0 0 var(--ti-shadow);
		pointer-events: none;
	}

	.campus__viewer {
		position: relative;
		display: grid;
		flex: 1;
		min-width: 0;
		min-height: 420px;
	}

	.campus__rail {
		position: relative;
		z-index: 4;
		padding: var(--space-2) var(--space-3) var(--space-3);
	}

	.campus__info {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1) var(--space-4);
		min-width: 0;
		padding: 9px 14px;
		border: 2px solid var(--ti-navy);
		border-radius: var(--radius-md);
		background: var(--ti-navy-deep);
		color: var(--ti-surface);
		font-size: 0.7rem;
		line-height: 1.5;
	}

	@media (max-width: 520px) {
		.campus__stage {
			min-height: 62vh;
		}

		.campus__chip {
			top: var(--space-2);
			left: var(--space-2);
			font-size: 0.5rem;
		}

		.campus__viewer {
			min-height: 320px;
		}

		.campus__rail {
			padding: var(--space-2);
		}
	}
</style>
