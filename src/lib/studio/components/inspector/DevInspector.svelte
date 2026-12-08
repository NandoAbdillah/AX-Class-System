<script lang="ts">
	/**
	 * Dev Inspector workbench: pixel tabbed terminal for layer debugging, live
	 * JSON documents, and the performance overlay. The PERF HUD toggle in the
	 * header really mounts/unmounts the overlay (and therefore its sampling).
	 */
	import type { IconName } from '../pixel/icons';
	import PixelBadge from '../pixel/PixelBadge.svelte';
	import PixelButton from '../pixel/PixelButton.svelte';
	import PixelIcon from '../pixel/PixelIcon.svelte';
	import PixelTabs from '../pixel/PixelTabs.svelte';
	import JsonViewer from './JsonViewer.svelte';
	import LayerDebugger from './LayerDebugger.svelte';
	import PerfHud from './PerfHud.svelte';

	type TabId = 'layers' | 'json' | 'perf';

	const TABS: { id: TabId; label: string; icon: IconName }[] = [
		{ id: 'layers', label: 'Layers', icon: 'layer' },
		{ id: 'json', label: 'JSON', icon: 'json' },
		{ id: 'perf', label: 'Perf', icon: 'fps' }
	];

	const TAB_HINTS: Record<TabId, string> = {
		layers: 'Z-INDEX • VISIBILITY • MANIFEST • INTEGRITY',
		json: 'AVATAR_CONFIG • ASSETS_MANIFEST • STUDIO_STATE',
		perf: 'FPS • FRAME MS • MEMORY • DOM • GRAPH'
	};

	const PERF_FEATURES = [
		'FPS + rata-rata durasi frame (subscribeFrame / rafStats)',
		'Jumlah subscriber rAF yang aktif',
		'Ukuran cache aset ter-decode (assetCacheSize)',
		'Memori JS heap bila browser mendukung performance.memory',
		'Jumlah node DOM, disampel tiap 1 detik',
		'devicePixelRatio, visibilitas tab, dan flag reduced motion',
		'Grafik riwayat FPS 60 bar (animasi transform: scaleY)'
	];

	let tab = $state<TabId>('layers');
	let perfOpen = $state(false);

	function togglePerf(): void {
		perfOpen = !perfOpen;
	}
</script>

<section class="inspector" aria-label="Dev Inspector">
	<header class="inspector__header pixel-panel">
		<div class="inspector__heading">
			<h1 class="inspector__title font-display">DEV INSPECTOR</h1>
			<p class="inspector__copy font-body">
				Bedah layer avatar, dokumen JSON live, dan metrik frame. Semua panel membaca
				store dan engine yang sama dengan modul lain, jadi tidak ada angka palsu.
			</p>
		</div>
		<div class="inspector__controls">
			<PixelBadge tone="info">LAYERS • JSON • PERF</PixelBadge>
			<PixelButton
				size="sm"
				variant={perfOpen ? 'primary' : 'default'}
				pressed={perfOpen}
				ariaLabel={perfOpen ? 'Hide performance HUD' : 'Show performance HUD'}
				onclick={togglePerf}
			>
				<PixelIcon name="fps" size={12} />
				PERF HUD {perfOpen ? 'ON' : 'OFF'}
			</PixelButton>
		</div>
	</header>

	<div class="inspector__tabs">
		<PixelTabs tabs={TABS} value={tab} label="Inspector views" onchange={(id) => (tab = id)} />
		<span class="inspector__tab-hint font-mono">{TAB_HINTS[tab]}</span>
	</div>

	<div class="inspector__body">
		{#if tab === 'layers'}
			<LayerDebugger />
		{:else if tab === 'json'}
			<JsonViewer />
		{:else}
			<section class="inspector__perf pixel-panel pixel-panel--inset" aria-label="Performance tab">
				<h2 class="inspector__perf-title font-ui">PERF OVERLAY</h2>
				<p class="inspector__perf-copy font-body">
					Overlay melayang di kiri bawah dan menyampel clock rAF yang sama dengan
					seluruh studio. Toggle dari tombol header atau dari sini.
				</p>
				<ul class="inspector__perf-list font-mono">
					{#each PERF_FEATURES as feature (feature)}
						<li>{feature}</li>
					{/each}
				</ul>
				<PixelButton size="sm" variant="accent" onclick={togglePerf}>
					<PixelIcon name="fps" size={12} />
					{perfOpen ? 'TUTUP OVERLAY' : 'BUKA OVERLAY'}
				</PixelButton>
			</section>
		{/if}
	</div>

	{#if perfOpen}
		<PerfHud onclose={() => (perfOpen = false)} />
	{/if}
</section>

<style>
	.inspector {
		display: grid;
		gap: var(--space-3);
		min-width: 0;
	}

	.inspector__header {
		display: grid;
		gap: var(--space-3);
	}

	.inspector__heading {
		display: grid;
		gap: var(--space-2);
		min-width: 0;
	}

	.inspector__title {
		margin: 0;
		font-size: clamp(1.2rem, 2.6vw, 1.55rem);
		color: var(--ti-navy);
	}

	.inspector__copy {
		max-width: 72ch;
		margin: 0;
		font-size: 0.875rem;
		line-height: 1.55;
		color: var(--ti-ink-muted);
	}

	.inspector__controls {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
	}

	.inspector__tabs {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
		padding-bottom: var(--space-2);
		border-bottom: 3px solid var(--ti-navy);
	}

	.inspector__tab-hint {
		font-size: 0.5rem;
		letter-spacing: 0.05em;
		color: var(--ti-ink-soft);
	}

	.inspector__body {
		min-width: 0;
	}

	.inspector__perf {
		display: grid;
		gap: var(--space-3);
		justify-items: start;
		padding: var(--space-4);
	}

	.inspector__perf-title {
		margin: 0;
		font-size: 0.6875rem;
		color: var(--ti-navy);
	}

	.inspector__perf-copy {
		max-width: 66ch;
		margin: 0;
		font-size: 0.8125rem;
		line-height: 1.6;
		color: var(--ti-ink-muted);
	}

	.inspector__perf-list {
		display: grid;
		gap: 4px;
		margin: 0;
		padding: 0;
		list-style: none;
		font-size: 0.5625rem;
		line-height: 1.6;
		color: var(--ti-ink-soft);
	}

	.inspector__perf-list li::before {
		content: '▸ ';
		color: var(--ti-orange-deep);
	}
</style>
