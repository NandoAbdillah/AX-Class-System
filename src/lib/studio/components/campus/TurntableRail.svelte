<script lang="ts">
	/**
	 * 8-tick POV rail for the Campus Stage. Four labeled stops (Front / 3/4 /
	 * Side / Back) sit on eight 45° ticks; the active tick mirrors the shared
	 * azimuth so drag-rotation on the stage and clicks here stay in sync.
	 */
	import { playSfx } from '../../engine/sfx';

	interface Props {
		/** Current azimuth in radians, shared with the 3D viewer. */
		azimuth: number;
		onrotate?: (azimuth: number) => void;
	}

	let { azimuth, onrotate }: Props = $props();

	const TICK_COUNT = 8;
	const TICK_RAD = (Math.PI * 2) / TICK_COUNT;
	const TICKS = Array.from({ length: TICK_COUNT }, (_, index) => index);
	const STOP_LABELS: Record<number, string | undefined> = {
		0: 'FRONT',
		1: '3/4',
		2: 'SIDE',
		4: 'BACK'
	};

	function normalize(angle: number): number {
		return ((angle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
	}

	let degrees = $derived(Math.round((normalize(azimuth) * 180) / Math.PI) % 360);
	let activeTick = $derived(Math.round(degrees / 45) % TICK_COUNT);

	function rotateTo(tick: number): void {
		playSfx('click');
		onrotate?.(tick * TICK_RAD);
	}

	function handleKeydown(event: KeyboardEvent): void {
		let next: number | null = null;
		if (event.key === 'ArrowRight' || event.key === 'ArrowUp') next = (activeTick + 1) % TICK_COUNT;
		else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown')
			next = (activeTick + TICK_COUNT - 1) % TICK_COUNT;
		else if (event.key === 'Home') next = 0;
		else if (event.key === 'End') next = TICK_COUNT - 1;
		if (next === null) return;
		event.preventDefault();
		rotateTo(next);
	}
</script>

<div
	class="rail pixel-panel"
	role="group"
	aria-label="Turntable angles"
>
	<div class="rail__head">
		<span class="rail__title font-ui">TURNTABLE</span>
		<span class="rail__degrees font-mono" aria-live="polite">{degrees}°</span>
	</div>

	<div class="rail__ticks">
		{#each TICKS as tick (tick)}
			{@const label = STOP_LABELS[tick]}
			<button
				type="button"
				class="rail__tick"
				class:is-active={activeTick === tick}
				aria-pressed={activeTick === tick}
				aria-label={`Rotate to ${tick * 45} degrees${label ? ` (${label})` : ''}`}
				onclick={() => rotateTo(tick)}
				onkeydown={handleKeydown}
			>
				<span class="rail__mark" aria-hidden="true"></span>
				<span class="rail__label font-ui" aria-hidden="true">{label ?? ''}</span>
			</button>
		{/each}
	</div>

	<p class="rail__note font-mono">8 TICK • SEMUA SUDUT LIVE DARI GLB, TANPA PNG TAMBAHAN</p>
</div>

<style>
	.rail {
		display: grid;
		gap: var(--space-2);
		padding: var(--space-3);
	}

	.rail__head {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--space-2);
		padding-bottom: 6px;
		border-bottom: 3px solid var(--ti-surface-alt);
	}

	.rail__title {
		font-size: 0.78rem;
		color: var(--ti-navy);
	}

	.rail__degrees {
		padding: 2px 8px;
		border-radius: var(--radius-sm);
		background: var(--ti-navy);
		color: var(--ti-yellow);
		font-size: 0.72rem;
	}

	.rail__ticks {
		display: grid;
		grid-template-columns: repeat(8, minmax(0, 1fr));
		gap: 4px;
	}

	.rail__tick {
		display: grid;
		justify-items: center;
		gap: 4px;
		min-width: 0;
		padding: 6px 0 2px;
		border: 0;
		background: transparent;
		cursor: pointer;
	}

	.rail__mark {
		width: 100%;
		max-width: 26px;
		height: 12px;
		border: 2px solid var(--ti-navy);
		border-radius: 999px;
		background: var(--ti-surface-alt);
		transition: transform 130ms ease, background-color 130ms ease;
	}

	.rail__tick:hover .rail__mark {
		background: var(--ti-sky-light);
		transform: translateY(-2px);
	}

	.rail__tick.is-active .rail__mark {
		background: var(--ti-yellow);
		box-shadow: inset 0 -3px 0 0 var(--ti-gold);
		transform: translateY(-2px);
	}

	.rail__label {
		min-height: 1em;
		font-size: 0.65rem;
		line-height: 1;
		color: var(--ti-ink-soft);
		white-space: nowrap;
	}

	.rail__tick.is-active .rail__label {
		color: var(--ti-orange-deep);
	}

	.rail__note {
		margin: 0;
		font-size: 0.68rem;
		line-height: 1.4;
		color: var(--ti-ink-soft);
	}

	@media (max-width: 520px) {
		.rail {
			padding: var(--space-2);
		}

		.rail__label {
			font-size: 0.4375rem;
		}
	}
</style>
