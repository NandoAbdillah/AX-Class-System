<script lang="ts">
	/**
	 * Cozy illustrated multi-layer sky behind the Campus Stage 3D canvas.
	 * Theme-aware via `studio.theme` + tokens.
	 */
	import { studio } from '../../stores/studio.svelte.ts';

	let night = $derived(studio.theme === 'night');
</script>

<div class="sky" data-theme={studio.theme} aria-hidden="true">
	<div class="sky__gradient"></div>

	{#if night}
		<div class="sky__stars sky__stars--a"></div>
		<div class="sky__stars sky__stars--b"></div>
		<div class="sky__moon">
			<svg viewBox="0 0 40 40" width="44" height="44">
				<path
					d="M25 6 C16 8 10 15 10 23 C10 31 17 36 25 36 C28 36 31 35 33 33 C25 33 19 28 19 21 C19 14 23 9 28 7 C27 6 26 6 25 6 Z"
					fill="currentColor"
				/>
			</svg>
		</div>
	{:else}
		<div class="sky__sun">
			<svg viewBox="0 0 48 48" width="54" height="54">
				<circle cx="24" cy="24" r="14" fill="currentColor" opacity="0.24" />
				<circle cx="24" cy="24" r="10" fill="currentColor" />
			</svg>
		</div>
	{/if}

	<div class="sky__clouds sky__clouds--far">
		<span class="sky__cloud sky__cloud--far-a">
			<svg viewBox="0 0 120 42">
				<path
					d="M14 34 H104 C112 34 116 28 112 22 C108 16 100 16 95 18 C92 9 82 4 71 6 C63 8 58 13 55 18 C49 12 38 11 31 17 C25 17 19 20 17 25 C11 25 9 34 14 34 Z"
					fill="currentColor"
				/>
			</svg>
		</span>
		<span class="sky__cloud sky__cloud--far-b">
			<svg viewBox="0 0 100 36">
				<path
					d="M12 30 H88 C94 30 97 24 93 19 C89 14 82 14 78 16 C75 8 66 4 57 6 C50 8 46 12 43 16 C37 11 28 11 22 17 C16 17 11 21 12 30 Z"
					fill="currentColor"
				/>
			</svg>
		</span>
	</div>

	<div class="sky__clouds sky__clouds--mid">
		<span class="sky__cloud sky__cloud--mid-a">
			<svg viewBox="0 0 120 42">
				<path
					d="M14 34 H104 C112 34 116 28 112 22 C108 16 100 16 95 18 C92 9 82 4 71 6 C63 8 58 13 55 18 C49 12 38 11 31 17 C25 17 19 20 17 25 C11 25 9 34 14 34 Z"
					fill="currentColor"
				/>
			</svg>
		</span>
		<span class="sky__cloud sky__cloud--mid-b">
			<svg viewBox="0 0 100 36">
				<path
					d="M12 30 H88 C94 30 97 24 93 19 C89 14 82 14 78 16 C75 8 66 4 57 6 C50 8 46 12 43 16 C37 11 28 11 22 17 C16 17 11 21 12 30 Z"
					fill="currentColor"
				/>
			</svg>
		</span>
	</div>

	<div class="sky__ground"></div>
</div>

<style>
	.sky {
		position: absolute;
		inset: 0;
		z-index: 0;
		overflow: hidden;
		pointer-events: none;
		user-select: none;
		contain: paint;
	}

	.sky__gradient {
		position: absolute;
		inset: 0;
		background: linear-gradient(
			180deg,
			var(--ti-sky-top) 0%,
			var(--ti-sky-bottom) 62%,
			var(--ti-sky-horizon) 100%
		);
	}

	.sky__sun,
	.sky__moon {
		position: absolute;
		top: 10%;
		right: 9%;
		color: var(--ti-sun);
		opacity: 0.95;
	}

	.sky__stars {
		position: absolute;
		inset: 0 0 38%;
		background-image:
			radial-gradient(2px 2px at 14% 22%, var(--ti-star) 60%, transparent),
			radial-gradient(2.5px 2.5px at 32% 14%, var(--ti-star) 60%, transparent),
			radial-gradient(2px 2px at 54% 26%, var(--ti-star) 60%, transparent),
			radial-gradient(2.5px 2.5px at 78% 18%, var(--ti-star) 60%, transparent),
			radial-gradient(2px 2px at 88% 34%, var(--ti-star) 60%, transparent);
		opacity: 0.85;
	}

	.sky__stars--b {
		opacity: 0.55;
		transform: translate(3%, 6%);
	}

	.sky__clouds {
		position: absolute;
		inset: 0 0 32%;
	}

	.sky__cloud {
		position: absolute;
		display: block;
		color: var(--ti-cloud);
	}

	.sky__cloud svg {
		display: block;
		width: 100%;
		height: auto;
	}

	.sky__cloud--far-a {
		top: 15%;
		left: 8%;
		width: 140px;
		opacity: 0.72;
	}

	.sky__cloud--far-b {
		top: 28%;
		right: 14%;
		width: 112px;
		opacity: 0.65;
	}

	.sky__cloud--mid-a {
		top: 38%;
		left: 4%;
		width: 185px;
		opacity: 0.88;
	}

	.sky__cloud--mid-b {
		top: 18%;
		left: 48%;
		width: 132px;
		opacity: 0.78;
	}

	.sky__clouds--far {
		animation: sky-drift 54s linear infinite;
	}

	.sky__clouds--mid {
		animation: sky-drift 38s linear infinite reverse;
	}

	.sky__ground {
		position: absolute;
		left: 0;
		right: 0;
		bottom: 0;
		height: 22%;
		border-top: 2px solid rgb(11 45 107 / 0.14);
		background: linear-gradient(180deg, rgb(255 253 245 / 0.45) 0%, rgb(220 233 245 / 0.85) 100%);
	}

	@keyframes sky-drift {
		from {
			transform: translateX(-3%);
		}
		to {
			transform: translateX(3%);
		}
	}
</style>
