<script lang="ts">
	/**
	 * Toggleable perf overlay (fixed bottom-left). Samples the shared rAF clock
	 * for FPS / frame cost / subscriber count, the asset cache size, JS heap
	 * (when the browser exposes performance.memory), DOM node count (once per
	 * second), device pixel ratio, tab visibility, and the motion flag.
	 * The 60-bar history graph animates with transform: scaleY() only.
	 * Subscription, interval, and visibility listener are cleaned up on destroy.
	 */
	import { onMount } from 'svelte';
	import { assetCacheSize } from '../../engine/assetLoader';
	import { rafStats, subscribeFrame } from '../../engine/rafLoop';
	import { studio } from '../../stores/studio.svelte.ts';
	import PixelIcon from '../pixel/PixelIcon.svelte';

	interface Props {
		onclose?: () => void;
	}

	let { onclose }: Props = $props();

	interface MemoryInfo {
		usedJSHeapSize: number;
	}

	const HISTORY_LEN = 60;
	const SAMPLE_MS = 250;
	const DOM_SAMPLE_MS = 1000;
	const MAX_FPS = 120;
	const MB = 1024 * 1024;

	let fps = $state(0);
	let frameMs = $state(0);
	let subscribers = $state(0);
	let cacheSize = $state(0);
	let memoryMb = $state('n/a');
	let domNodes = $state(0);
	let dpr = $state(1);
	let hidden = $state(false);
	let history = $state<number[]>(new Array(HISTORY_LEN).fill(0));

	function barLevel(value: number): number {
		return Math.max(0.04, Math.min(1, value / MAX_FPS));
	}

	onMount(() => {
		dpr = window.devicePixelRatio || 1;
		hidden = document.hidden;
		cacheSize = assetCacheSize();

		let sampleAcc = 0;
		const unsubscribe = subscribeFrame((dt) => {
			sampleAcc += dt;
			if (sampleAcc < SAMPLE_MS) return;
			sampleAcc = 0;
			const stats = rafStats();
			fps = stats.fps;
			frameMs = stats.frameMs;
			subscribers = stats.subscribers;
			cacheSize = assetCacheSize();
			history = [...history.slice(1), stats.fps];
		});

		const handleVisibility = (): void => {
			hidden = document.hidden;
		};
		document.addEventListener('visibilitychange', handleVisibility);

		const sampleHeavy = (): void => {
			domNodes = document.querySelectorAll('*').length;
			const memory = (performance as Performance & { memory?: MemoryInfo }).memory;
			memoryMb = memory ? `${(memory.usedJSHeapSize / MB).toFixed(1)} MB` : 'n/a';
		};
		sampleHeavy();
		const interval = window.setInterval(sampleHeavy, DOM_SAMPLE_MS);

		return () => {
			unsubscribe();
			document.removeEventListener('visibilitychange', handleVisibility);
			window.clearInterval(interval);
		};
	});
</script>

<aside class="hud pixel-panel" aria-label="Performance HUD">
	<header class="hud__head">
		<span class="hud__title font-ui">PERF HUD</span>
		<button
			type="button"
			class="hud__close"
			aria-label="Close performance HUD"
			onclick={() => onclose?.()}
		>
			<PixelIcon name="cross" size={10} />
		</button>
	</header>

	<div class="hud__graph" aria-hidden="true">
		{#each history as value, index (index)}
			<span
				class="hud__bar"
				class:is-low={value > 0 && value < 30}
				class:is-mid={value >= 30 && value < 55}
				style:--level={barLevel(value)}
			></span>
		{/each}
	</div>

	<dl class="hud__list font-mono">
		<div class="hud__row"><dt>FPS</dt><dd>{fps}</dd></div>
		<div class="hud__row"><dt>FRAME</dt><dd>{frameMs.toFixed(1)} ms</dd></div>
		<div class="hud__row"><dt>SUBSCRIBERS</dt><dd>{subscribers}</dd></div>
		<div class="hud__row"><dt>ASSET CACHE</dt><dd>{cacheSize}</dd></div>
		<div class="hud__row"><dt>MEMORY</dt><dd>{memoryMb}</dd></div>
		<div class="hud__row"><dt>DOM NODES</dt><dd>{domNodes}</dd></div>
		<div class="hud__row"><dt>DPR</dt><dd>{dpr.toFixed(2)}</dd></div>
		<div class="hud__row"><dt>TAB</dt><dd>{hidden ? 'HIDDEN' : 'VISIBLE'}</dd></div>
		<div class="hud__row"><dt>MOTION</dt><dd>{studio.reducedMotion ? 'REDUCED' : 'FULL'}</dd></div>
	</dl>
</aside>

<style>
	.hud {
		position: fixed;
		left: var(--space-4);
		bottom: var(--space-4);
		z-index: 140;
		display: grid;
		gap: var(--space-2);
		width: min(280px, calc(100vw - 32px));
		padding: var(--space-2);
	}

	.hud__head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
		padding-bottom: 4px;
		border-bottom: 3px solid var(--ti-surface-alt);
	}

	.hud__title {
		font-size: 0.625rem;
		color: var(--ti-navy);
	}

	.hud__close {
		display: inline-grid;
		place-items: center;
		width: 18px;
		height: 18px;
		padding: 0;
		border: 0;
		background: var(--ti-surface-alt);
		color: var(--ti-navy);
		cursor: pointer;
		box-shadow: inset 0 0 0 2px var(--ti-navy);
	}

	.hud__close:hover {
		background: var(--ti-orange);
	}

	.hud__graph {
		display: grid;
		grid-template-columns: repeat(60, minmax(0, 1fr));
		gap: 1px;
		align-items: end;
		height: 30px;
		padding: 2px;
		background: var(--ti-ink);
		box-shadow: inset 0 0 0 2px var(--ti-navy);
	}

	.hud__bar {
		height: 100%;
		background: var(--ti-blue);
		transform: scaleY(var(--level, 0.04));
		transform-origin: bottom center;
		will-change: transform;
	}

	.hud__bar.is-mid {
		background: var(--ti-yellow);
	}

	.hud__bar.is-low {
		background: var(--ti-orange);
	}

	.hud__list {
		display: grid;
		gap: 2px;
		margin: 0;
	}

	.hud__row {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--space-2);
		font-size: 0.5rem;
		line-height: 1.5;
	}

	.hud__row dt {
		color: var(--ti-ink-soft);
		letter-spacing: 0.04em;
	}

	.hud__row dd {
		margin: 0;
		color: var(--ti-orange-deep);
		text-align: right;
		font-variant-numeric: tabular-nums;
	}

	@media (max-width: 520px) {
		.hud {
			left: var(--space-2);
			bottom: var(--space-2);
		}
	}
</style>
