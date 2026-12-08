<script lang="ts">
	/**
	 * Layer debugger: every AvatarLayerId with its canonical z-index, a live
	 * visibility switch wired to `studio.toggleLayer`, whether the layer
	 * currently resolves for the active avatar, and its metadata. Also reports
	 * manifest statistics and a browser-safe asset integrity check (path shape
	 * only — there is no filesystem access in the browser).
	 */
	import { ASSETS, BUILDING_ASSET, UNESA_LOGO } from '../../data/assetManifest';
	import { studio } from '../../stores/studio.svelte.ts';
	import type { AvatarLayerId } from '../../types';
	import { LAYER_ORDER, LAYER_Z, resolveLayers } from '../avatar/avatarLayers';
	import PixelBadge from '../pixel/PixelBadge.svelte';
	import PixelButton from '../pixel/PixelButton.svelte';
	import PixelIcon from '../pixel/PixelIcon.svelte';
	import PixelToggle from '../pixel/PixelToggle.svelte';

	const LAYER_LABELS: Record<AvatarLayerId, string> = {
		back_prop: 'Back prop / hair mass',
		base_body: 'Base body',
		outfit: 'Outfit',
		expression: 'Expression',
		hair: 'Hair',
		glasses: 'Glasses',
		accessory: 'Accessory',
		held_prop: 'Held prop',
		vfx_particles: 'VFX particles'
	};

	const GROUP_COUNTS = ASSETS.reduce<Record<string, number>>((counts, asset) => {
		counts[asset.group] = (counts[asset.group] ?? 0) + 1;
		return counts;
	}, {});
	const IMAGE_COUNT = ASSETS.filter((asset) => asset.kind === 'image').length;
	const OVERLAY_COUNT = ASSETS.length - IMAGE_COUNT;

	const INTEGRITY = ASSETS.map((asset) => ({
		id: asset.id,
		src: asset.src,
		ok:
			asset.src.startsWith('overlay:') ||
			asset.src.startsWith('/studio/') ||
			asset.src.startsWith('/images/')
	}));
	const FAILED_ASSETS = INTEGRITY.filter((entry) => !entry.ok);

	const resolvedById = $derived(
		new Map(resolveLayers(studio.avatar).map((layer) => [layer.id, layer]))
	);

	let visibleCount = $derived(LAYER_ORDER.filter((id) => studio.layers[id]).length);

	function showAll(): void {
		for (const id of LAYER_ORDER) if (!studio.layers[id]) studio.toggleLayer(id);
	}

	function hideAll(): void {
		for (const id of LAYER_ORDER) if (studio.layers[id]) studio.toggleLayer(id);
	}
</script>

<section class="layers" aria-label="Layer debugger">
	<div class="layers__block">
		<header class="layers__head">
			<div class="layers__heading">
				<h3 class="layers__title font-ui">AVATAR LAYERS</h3>
				<span class="layers__count font-mono">{visibleCount}/{LAYER_ORDER.length} VISIBLE</span>
			</div>
			<div class="layers__actions">
				<PixelButton size="sm" onclick={showAll}>SHOW ALL</PixelButton>
				<PixelButton size="sm" onclick={hideAll}>HIDE ALL</PixelButton>
			</div>
		</header>

		<ul class="layers__list">
			{#each LAYER_ORDER as id (id)}
				{@const layer = resolvedById.get(id)}
				<li class="layers__row">
					<div class="layers__row-main">
						<span class="layers__z font-mono">Z{LAYER_Z[id]}</span>
						<span class="layers__label font-ui">{LAYER_LABELS[id]}</span>
						<PixelToggle
							checked={studio.layers[id]}
							label={id}
							onchange={() => studio.toggleLayer(id)}
						/>
					</div>
					<div class="layers__meta font-mono">
						{#if layer}
							<PixelBadge tone={layer.kind === 'image' ? 'info' : 'warning'}>
								{layer.kind === 'image' ? 'IMAGE' : 'OVERLAY'}
							</PixelBadge>
							<span class="layers__meta-text">{layer.label}</span>
							<span class="layers__meta-src" title={layer.src}>
								{layer.src.startsWith('data:') ? 'inline SVG data URL' : layer.src}
							</span>
						{:else}
							<PixelBadge tone="neutral">NOT RESOLVED</PixelBadge>
							<span class="layers__meta-text">
								{id === 'vfx_particles'
									? 'Runtime particles (canvas pool), bukan layer statis'
									: 'Tidak aktif untuk avatar saat ini'}
							</span>
						{/if}
					</div>
				</li>
			{/each}
		</ul>
	</div>

	<div class="layers__grid">
		<section class="layers__block" aria-label="Manifest statistics">
			<h3 class="layers__title font-ui">MANIFEST STATS</h3>
			<dl class="layers__stats font-mono">
				<div class="layers__stat"><dt>ASSETS</dt><dd>{ASSETS.length}</dd></div>
				<div class="layers__stat"><dt>REAL IMAGE</dt><dd>{IMAGE_COUNT}</dd></div>
				<div class="layers__stat"><dt>MODULAR OVERLAY</dt><dd>{OVERLAY_COUNT}</dd></div>
			</dl>

			<ul class="layers__groups font-mono" aria-label="Entries per asset group">
				{#each Object.entries(GROUP_COUNTS) as [group, count] (group)}
					<li class="layers__group">
						<span>{group}</span>
						<span class="layers__group-count">{count}</span>
					</li>
				{/each}
			</ul>

			<dl class="layers__stats layers__stats--stack font-mono">
				<div class="layers__stat">
					<dt>BUILDING</dt>
					<dd>{BUILDING_ASSET.label} · {BUILDING_ASSET.src}</dd>
				</div>
				<div class="layers__stat">
					<dt>UNESA LOGO</dt>
					<dd>{UNESA_LOGO}</dd>
				</div>
			</dl>
		</section>

		<section class="layers__block" aria-label="Asset integrity check">
			<header class="layers__head">
				<h3 class="layers__title font-ui">ASSET INTEGRITY</h3>
				<PixelBadge tone={FAILED_ASSETS.length === 0 ? 'success' : 'danger'}>
					{FAILED_ASSETS.length === 0 ? 'PASS' : 'FAIL'}
					{ASSETS.length - FAILED_ASSETS.length}/{ASSETS.length}
				</PixelBadge>
			</header>
			<p class="layers__note font-mono">
				Path-shape check: setiap src harus <code>overlay:</code> atau path
				<code>/studio/</code> / <code>/images/</code>. Browser tidak punya akses filesystem.
			</p>
			{#if FAILED_ASSETS.length === 0}
				<p class="layers__ok font-mono">
					<PixelIcon name="check" size={12} /> Semua {ASSETS.length} entri lolos.
				</p>
			{:else}
				<ul class="layers__failures font-mono">
					{#each FAILED_ASSETS as failed (failed.id)}
						<li>{failed.id}: {failed.src}</li>
					{/each}
				</ul>
			{/if}
		</section>
	</div>
</section>

<style>
	.layers {
		display: grid;
		gap: var(--space-3);
		min-width: 0;
	}

	.layers__grid {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
		gap: var(--space-3);
		align-items: start;
	}

	.layers__block {
		display: grid;
		gap: var(--space-2);
		min-width: 0;
		padding: var(--space-3);
		background: var(--ti-surface);
		box-shadow:
			0 -2px 0 0 var(--ti-navy),
			0 2px 0 0 var(--ti-navy),
			-2px 0 0 0 var(--ti-navy),
			2px 0 0 0 var(--ti-navy),
			4px 4px 0 0 var(--ti-shadow);
	}

	.layers__head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
		padding-bottom: var(--space-2);
		border-bottom: 3px solid var(--ti-surface-alt);
	}

	.layers__heading {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: var(--space-2);
	}

	.layers__title {
		margin: 0;
		font-size: 0.6875rem;
		color: var(--ti-navy);
	}

	.layers__count {
		font-size: 0.5rem;
		color: var(--ti-ink-soft);
	}

	.layers__actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1);
	}

	.layers__list {
		display: grid;
		gap: var(--space-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.layers__row {
		display: grid;
		gap: 4px;
		min-width: 0;
		padding: 6px 8px;
		background: var(--ti-surface-alt);
		box-shadow: inset 0 0 0 2px var(--ti-navy);
	}

	.layers__row-main {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
		min-width: 0;
	}

	.layers__z {
		padding: 2px 5px;
		background: var(--ti-navy);
		color: var(--ti-yellow);
		font-size: 0.5rem;
	}

	.layers__label {
		flex: 1;
		min-width: 0;
		font-size: 0.625rem;
		color: var(--ti-ink);
	}

	.layers__meta {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-1) var(--space-2);
		min-width: 0;
		font-size: 0.5rem;
		color: var(--ti-ink-soft);
	}

	.layers__meta-text {
		min-width: 0;
		overflow-wrap: anywhere;
	}

	.layers__meta-src {
		min-width: 0;
		color: var(--ti-orange-deep);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.layers__stats {
		display: grid;
		gap: 4px;
		margin: 0;
	}

	.layers__stat {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--space-2);
		font-size: 0.5625rem;
	}

	.layers__stat dt {
		color: var(--ti-ink-soft);
		letter-spacing: 0.04em;
	}

	.layers__stat dd {
		margin: 0;
		color: var(--ti-orange-deep);
		text-align: right;
		overflow-wrap: anywhere;
	}

	.layers__stats--stack .layers__stat {
		flex-direction: column;
		align-items: flex-start;
		gap: 2px;
	}

	.layers__stats--stack .layers__stat dd {
		text-align: left;
		color: var(--ti-navy);
	}

	.layers__groups {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(120px, 1fr));
		gap: 4px;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.layers__group {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-1);
		padding: 3px 6px;
		background: var(--ti-surface-alt);
		font-size: 0.5rem;
		box-shadow: inset 0 0 0 2px var(--ti-navy);
	}

	.layers__group-count {
		color: var(--ti-orange-deep);
	}

	.layers__note {
		margin: 0;
		font-size: 0.5625rem;
		line-height: 1.6;
		color: var(--ti-ink-soft);
	}

	.layers__note code {
		padding: 0 3px;
		background: var(--ti-surface-alt);
		color: var(--ti-orange-deep);
	}

	.layers__ok {
		margin: 0;
		padding: 6px 8px;
		background: var(--ti-yellow-soft);
		color: var(--ti-navy);
		font-size: 0.5625rem;
		box-shadow: inset 0 0 0 2px var(--ti-navy);
	}

	.layers__failures {
		display: grid;
		gap: 2px;
		margin: 0;
		padding: 6px 8px;
		background: var(--ti-orange-soft);
		font-size: 0.5rem;
		list-style: none;
		box-shadow: inset 0 0 0 2px var(--ti-orange-deep);
	}

	@media (max-width: 760px) {
		.layers__grid {
			grid-template-columns: minmax(0, 1fr);
		}
	}
</style>
