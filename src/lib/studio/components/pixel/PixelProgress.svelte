<script lang="ts">
	interface Props {
		value: number;
		max?: number;
		label?: string;
	}

	let { value, max = 100, label }: Props = $props();

	let clamped = $derived(Math.min(Math.max(value, 0), max));
	let percent = $derived(max > 0 ? Math.round((clamped / max) * 100) : 0);
	let ratio = $derived(max > 0 ? clamped / max : 0);
</script>

<div
	class="pixel-progress"
	role="progressbar"
	aria-valuemin={0}
	aria-valuemax={max}
	aria-valuenow={clamped}
	aria-valuetext={`${percent}%`}
	aria-label={label ?? 'Progress'}
>
	{#if label}
		<div class="pixel-progress__head font-ui">
			<span>{label}</span>
			<span class="pixel-progress__value">{percent}%</span>
		</div>
	{/if}
	<div class="pixel-progress__track">
		<span class="pixel-progress__fill" style:--progress={ratio}></span>
	</div>
</div>

<style>
	.pixel-progress {
		display: grid;
		gap: 6px;
		font-family: var(--font-ui);
	}

	.pixel-progress__head {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--space-2);
		font-size: 0.625rem;
		letter-spacing: 0.05em;
		text-transform: uppercase;
	}

	.pixel-progress__value {
		font-family: var(--font-mono);
		color: var(--ti-orange-deep);
	}

	.pixel-progress__track {
		position: relative;
		height: 14px;
		overflow: hidden;
		background: var(--ti-surface-sunken);
		box-shadow: inset 0 0 0 2px var(--ti-navy);
	}

	.pixel-progress__fill {
		position: absolute;
		inset: 0;
		transform: scaleX(var(--progress, 0));
		transform-origin: left center;
		background-color: var(--ti-blue);
		background-image: repeating-linear-gradient(
			45deg,
			transparent 0 6px,
			rgb(255 255 255 / 0.32) 6px 10px
		);
		transition: transform 220ms steps(4, end);
	}

	.pixel-progress__fill::after {
		content: '';
		position: absolute;
		inset: 0;
		background-image: repeating-linear-gradient(
			45deg,
			transparent 0 8px,
			rgb(11 45 107 / 0.28) 8px 12px
		);
		animation: pixel-progress-march 600ms steps(6, end) infinite;
	}

	@keyframes pixel-progress-march {
		from {
			transform: translateX(0);
		}
		to {
			transform: translateX(-12px);
		}
	}
</style>
