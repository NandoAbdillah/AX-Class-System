<script lang="ts">
	/**
	 * Layered A10-BOT avatar that performs the assistant FSM state with CSS
	 * transform/opacity only. Reuses the same `resolveLayers()` output as the
	 * Avatar Studio stage, so expressions and overlays always match the rig.
	 *
	 * The optional `state` / `expression` / `transform` / `opacity` / `still`
	 * props let the sprite-sheet preview render exact frames of the same rig
	 * without duplicating layer logic.
	 */
	import type { AssistantState, ExpressionId } from '../../types';
	import { isFrontOverlayAngle, STAGE_SIZE } from '../../data/avatarCatalog';
	import { STATE_CAPTIONS } from '../../data/dialogue';
	import { placementFor, resolveLayers } from '../avatar/avatarLayers';
	import { playSfx } from '../../engine/sfx';
	import { assistant } from '../../stores/assistant.svelte.ts';
	import { studio } from '../../stores/studio.svelte.ts';

	interface Props {
		size?: 'sm' | 'md' | 'lg';
		interactive?: boolean;
		/** Render this state instead of the live FSM state. */
		state?: AssistantState;
		/** Swap the expression layer (sprite frames). */
		expression?: ExpressionId;
		/** Static frame transform from `spriteFrames.ts`. */
		transform?: string;
		opacity?: number;
		/** Freeze all FSM animation (sprite strip cells). */
		still?: boolean;
	}

	let {
		size = 'md',
		interactive = false,
		state,
		expression,
		transform,
		opacity,
		still = false
	}: Props = $props();

	/** Expression each performing state borrows from the rig (sprite frames win). */
	const STATE_EXPRESSION: Partial<Record<AssistantState, ExpressionId>> = {
		IDLE_BLINK: 'winking',
		REACT_EQUIP: 'surprised',
		THINK_ANALYZE: 'thinking',
		TALK_TYPEWRITER: 'talking',
		WAVE_GREET: 'happy',
		CELEBRATE_SUCCESS: 'happy'
	};

	const liveState = $derived(state ?? assistant.state);
	const effectiveExpression = $derived(
		expression ?? STATE_EXPRESSION[liveState] ?? studio.avatar.expression
	);
	const config = $derived({ ...studio.avatar, expression: effectiveExpression });
	const layers = $derived(resolveLayers(config));
	const showLids = $derived(isFrontOverlayAngle(config.viewAngle));
	const poseClass = $derived(`is-${liveState.toLowerCase().replace(/_/g, '-')}`);
	const frozen = $derived(still || studio.reducedMotion);

	function handleClick(): void {
		playSfx('whoosh');
		assistant.play('WAVE_GREET', STATE_CAPTIONS.WAVE_GREET);
	}
</script>

<svelte:element
	this={interactive ? 'button' : 'div'}
	type={interactive ? 'button' : undefined}
	class="bot-avatar bot-avatar--{size} {poseClass}"
	class:is-frozen={frozen}
	class:is-smooth={!assistant.stepped}
	class:is-blinking={assistant.blinking}
	class:is-mouth-open={assistant.mouthOpen}
	class:is-interactive={interactive}
	class:has-frame={transform !== undefined}
	style:--a10-speed={assistant.speed}
	style:--frame-transform={transform}
	style:--patrol={assistant.patrolX}
	style:opacity={opacity}
	role={interactive ? 'button' : 'img'}
	aria-label={interactive
		? 'A10-BOT assistant. Klik untuk menyapa.'
		: `A10-BOT assistant, state ${liveState}`}
	onclick={interactive ? handleClick : undefined}
>
	<span class="bot-avatar__stage" aria-hidden="true">
		<span class="bot-avatar__floor"></span>
		<span class="bot">
			{#each layers as layer (layer.id)}
				{@const place = placementFor(layer, config)}
				<img
					class="bot-avatar__layer"
					src={layer.src}
					alt=""
					draggable="false"
					decoding="async"
					style:left={`${(place.left / STAGE_SIZE.width) * 100}%`}
					style:top={`${(place.top / STAGE_SIZE.height) * 100}%`}
					style:width={`${(place.width / STAGE_SIZE.width) * 100}%`}
					style:height={`${(place.height / STAGE_SIZE.height) * 100}%`}
					style:clip-path={place.cropBottomRatio
						? `inset(0 0 ${place.cropBottomRatio * 100}% 0)`
						: undefined}
					style:z-index={layer.z}
				/>
			{/each}

			{#if showLids}
				<span class="bot__lid bot__lid--left" aria-hidden="true"></span>
				<span class="bot__lid bot__lid--right" aria-hidden="true"></span>
			{/if}
			<span class="bot__thought"><span></span><span></span><span></span></span>
			{#each [0, 1, 2, 3] as star (star)}
				<span class="bot__star bot__star--{star}"></span>
			{/each}
		</span>
	</span>
</svelte:element>

<style>
	.bot-avatar {
		--a10-speed: 1;
		--patrol: 0;
		display: inline-block;
		width: 120px;
		max-width: 100%;
		padding: 0;
		border: 0;
		background: transparent;
		color: inherit;
		font: inherit;
		text-align: inherit;
	}

	.bot-avatar--sm {
		width: 56px;
	}

	.bot-avatar--md {
		width: 120px;
	}

	.bot-avatar--lg {
		width: min(300px, 68vw);
	}

	.bot-avatar.is-interactive {
		cursor: pointer;
	}

	.bot-avatar__stage {
		position: relative;
		display: block;
		width: 100%;
		aspect-ratio: 512 / 768;
		isolation: isolate;
		overflow: hidden;
	}

	.bot-avatar__floor {
		position: absolute;
		left: 20%;
		right: 20%;
		bottom: 4%;
		z-index: 0;
		height: 6%;
		border-radius: 50%;
		background: rgb(11 45 107 / 0.16);
	}

	.bot-avatar--sm .bot-avatar__floor {
		display: none;
	}

	.bot {
		position: absolute;
		inset: 0;
		transform-origin: 50% 100%;
		will-change: transform;
	}

	.bot-avatar__layer {
		position: absolute;
		display: block;
		max-width: none;
		image-rendering: auto;
		pointer-events: none;
		user-select: none;
	}

	/* --- Soft chibi blink eyelids (calibrated to chibi eyes x=196/316, y=310) --- */
	.bot__lid {
		position: absolute;
		top: 39.6%;
		z-index: 75;
		width: 11%;
		height: 2.2%;
		border-radius: 999px;
		background: #fce0cb;
		border-bottom: 2.5px solid #2a1f1d;
		opacity: 0;
		transition: opacity 70ms ease;
		pointer-events: none;
	}

	.bot__lid--left {
		left: 32.8%;
	}

	.bot__lid--right {
		left: 56.2%;
	}

	.bot-avatar.is-blinking .bot__lid {
		opacity: 1;
	}

	/* --- Thought bubble --------------------------------------------------- */
	.bot__thought {
		position: absolute;
		right: 4%;
		top: 5%;
		z-index: 80;
		display: grid;
		grid-template-columns: repeat(3, 5px);
		gap: 4px;
		padding: 6px 8px;
		border: 2px solid var(--ti-navy);
		border-radius: 999px;
		background: var(--ti-surface);
		box-shadow: 0 3px 0 0 var(--ti-shadow);
		opacity: 0;
		transform: scale(0.7);
		transform-origin: 0% 100%;
		pointer-events: none;
	}

	.bot__thought span {
		width: 5px;
		height: 5px;
		border-radius: 50%;
		background: var(--ti-blue);
	}

	.bot-avatar.is-think-analyze .bot__thought {
		opacity: 1;
		transform: scale(1);
		animation: a10-thought-pop calc(0.6s / var(--a10-speed)) ease-in-out infinite alternate;
	}

	/* --- Celebration stars ------------------------------------------------ */
	.bot__star {
		position: absolute;
		z-index: 85;
		width: 8px;
		height: 8px;
		border: 1.5px solid var(--ti-navy);
		border-radius: 50%;
		background: var(--ti-yellow);
		opacity: 0;
		pointer-events: none;
	}

	.bot__star--0 {
		left: 20%;
		top: 24%;
		background: var(--ti-yellow);
	}

	.bot__star--1 {
		left: 74%;
		top: 28%;
		background: var(--ti-orange);
	}

	.bot__star--2 {
		left: 24%;
		top: 62%;
		background: var(--ti-sky);
	}

	.bot__star--3 {
		left: 72%;
		top: 64%;
		background: var(--ti-yellow);
	}

	.bot-avatar.is-celebrate-success .bot__star {
		animation: a10-star-burst calc(0.7s / var(--a10-speed)) ease-in-out infinite;
	}

	.bot-avatar.is-celebrate-success .bot__star--1 {
		animation-delay: calc(0.12s / var(--a10-speed));
	}

	.bot-avatar.is-celebrate-success .bot__star--2 {
		animation-delay: calc(0.24s / var(--a10-speed));
	}

	.bot-avatar.is-celebrate-success .bot__star--3 {
		animation-delay: calc(0.36s / var(--a10-speed));
	}

	/* --- State poses (transform/opacity only) ------------------------------ */
	.bot-avatar.is-idle-breathe .bot {
		animation: a10-breathe calc(1.4s / var(--a10-speed)) steps(2, end) infinite alternate;
	}

	.bot-avatar.is-idle-blink .bot {
		animation: a10-blink-nudge calc(0.5s / var(--a10-speed)) steps(1, end) 1;
	}

	.bot-avatar.is-react-equip .bot {
		animation: a10-equip-hop calc(0.5s / var(--a10-speed)) steps(4, end) 2;
	}

	.bot-avatar.is-think-analyze .bot {
		animation: a10-think-tilt calc(1.2s / var(--a10-speed)) steps(2, end) infinite alternate;
	}

	.bot-avatar.is-talk-typewriter .bot {
		animation: a10-talk-bob calc(0.24s / var(--a10-speed)) steps(2, end) infinite alternate;
	}

	.bot-avatar.is-wave-greet .bot {
		animation: a10-wave-bounce calc(0.6s / var(--a10-speed)) steps(4, end) infinite;
	}

	.bot-avatar.is-celebrate-success .bot {
		animation: a10-celebrate calc(0.4s / var(--a10-speed)) steps(3, end) infinite;
	}

	.bot-avatar.is-walk-patrol .bot {
		transform: translateX(calc(var(--patrol) * 10%));
	}

	/* Smooth mode: linear interpolation instead of stepped pixel timing. */
	.bot-avatar.is-smooth .bot,
	.bot-avatar.is-smooth .bot__hand,
	.bot-avatar.is-smooth .bot__thought,
	.bot-avatar.is-smooth .bot__star {
		animation-timing-function: linear;
	}

	/* Reduced motion / static frames: freeze the performer. */
	.bot-avatar.is-frozen .bot {
		animation: none !important;
		transform: none;
	}

	.bot-avatar.is-frozen .bot__hand,
	.bot-avatar.is-frozen .bot__thought,
	.bot-avatar.is-frozen .bot__star {
		animation: none !important;
	}

	.bot-avatar.is-frozen .bot__lid {
		opacity: 0;
	}

	/* Exact sprite frame overrides every pose (must stay last). */
	.bot-avatar.has-frame .bot {
		animation: none !important;
		transform: var(--frame-transform, none);
	}

	@keyframes a10-breathe {
		from {
			transform: translateY(0);
		}
		to {
			transform: translateY(-1.5%);
		}
	}

	@keyframes a10-blink-nudge {
		0%,
		100% {
			transform: translateY(0);
		}
		50% {
			transform: translateY(-0.5%);
		}
	}

	@keyframes a10-equip-hop {
		0% {
			transform: scale(1.08, 0.9);
		}
		35% {
			transform: translateY(-4%) scale(0.94, 1.08);
		}
		65% {
			transform: translateY(-1%) scale(1.03, 0.97);
		}
		100% {
			transform: scale(1, 1);
		}
	}

	@keyframes a10-think-tilt {
		from {
			transform: rotate(-1.5deg);
		}
		to {
			transform: rotate(-4deg);
		}
	}

	@keyframes a10-talk-bob {
		from {
			transform: translateY(0.6%);
		}
		to {
			transform: translateY(-0.6%);
		}
	}

	@keyframes a10-wave-bounce {
		0%,
		100% {
			transform: translateY(0) rotate(0deg);
		}
		25% {
			transform: translateY(-2%) rotate(-2deg);
		}
		75% {
			transform: translateY(-1%) rotate(2deg);
		}
	}

	@keyframes a10-celebrate {
		0% {
			transform: translateY(0) scale(1);
		}
		50% {
			transform: translateY(-5%) scale(1.04);
		}
		100% {
			transform: translateY(0) scale(1);
		}
	}

	@keyframes a10-hand-wave {
		from {
			transform: rotate(-18deg);
		}
		to {
			transform: rotate(18deg);
		}
	}

	@keyframes a10-thought-pop {
		from {
			transform: scale(1);
		}
		to {
			transform: scale(1.08);
		}
	}

	@keyframes a10-star-burst {
		0% {
			opacity: 0;
			transform: translateY(2px) scale(0.5);
		}
		40% {
			opacity: 1;
		}
		100% {
			opacity: 0;
			transform: translateY(-6px) scale(1.2);
		}
	}
</style>
