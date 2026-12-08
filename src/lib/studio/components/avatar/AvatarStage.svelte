<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { studio } from '../../stores/studio.svelte.ts';
	import { subscribeFrame } from '../../engine/rafLoop';
	import { burst, destroy as destroyParticles } from '../../engine/particlePool';
	import { ANGLE_ITEMS, hasFrontOnlyOverlays, STAGE_SIZE } from '../../data/avatarCatalog';
	import { placementFor, resolveLayers } from './avatarLayers';
	import PixelButton from '../pixel/PixelButton.svelte';

	let stageEl: HTMLDivElement | undefined = $state();
	let tiltEl: HTMLDivElement | undefined = $state();

	const layers = $derived(resolveLayers(studio.avatar));
	const visibleLayers = $derived(layers.filter((layer) => studio.layers[layer.id]));

	const avatarLabel = $derived(
		`${studio.avatar.gender} avatar, ${studio.avatar.outfit} outfit, ${studio.avatar.expression} expression`
	);

	let flash = $state(false);
	let flashTimer: ReturnType<typeof setTimeout> | null = null;

	let rect: DOMRect | null = null;
	let targetX = 0;
	let targetY = 0;
	let currentX = 0;
	let currentY = 0;

	function measure(): void {
		if (stageEl) rect = stageEl.getBoundingClientRect();
	}

	function applyTilt(): void {
		if (!tiltEl) return;
		tiltEl.style.setProperty('--tilt-x', `${(currentY * -6).toFixed(2)}deg`);
		tiltEl.style.setProperty('--tilt-y', `${(currentX * 8).toFixed(2)}deg`);
	}

	function frame(dt: number): void {
		const k = 1 - Math.pow(0.85, dt / 16.67);
		currentX += (targetX - currentX) * k;
		currentY += (targetY - currentY) * k;
		applyTilt();
	}

	function handleEnter(): void {
		measure();
	}

	function handleMove(event: PointerEvent): void {
		if (studio.reducedMotion) return;
		if (!rect) measure();
		if (!rect || rect.width === 0 || rect.height === 0) return;
		targetX = ((event.clientX - rect.left) / rect.width - 0.5) * 2;
		targetY = ((event.clientY - rect.top) / rect.height - 0.5) * 2;
	}

	function handleLeave(): void {
		targetX = 0;
		targetY = 0;
	}

	function burstAtStage(): void {
		if (!stageEl || untrack(() => studio.reducedMotion)) return;
		if (!rect) measure();
		if (!rect) return;
		burst('sparkle', rect.left + rect.width / 2, rect.top + rect.height * 0.38, 18);
	}

	// Equip feedback: flash + pixel sparkles whenever the store's equip tick moves.
	$effect(() => {
		const tick = studio.equipTick;
		if (tick === 0) return;
		flash = true;
		burstAtStage();
		if (flashTimer) clearTimeout(flashTimer);
		flashTimer = setTimeout(() => {
			flash = false;
			flashTimer = null;
		}, 280);
	});

	// One shared rAF clock; unsubscribed automatically when the effect is torn down.
	$effect(() => {
		if (studio.reducedMotion) {
			targetX = 0;
			targetY = 0;
			currentX = 0;
			currentY = 0;
			applyTilt();
			return;
		}
		return subscribeFrame(frame);
	});

	onMount(() => {
		measure();
		const handleResize = (): void => measure();
		window.addEventListener('resize', handleResize);
		return () => {
			window.removeEventListener('resize', handleResize);
			if (flashTimer) clearTimeout(flashTimer);
			destroyParticles();
		};
	});
</script>

<section class="stage-shell" aria-label="Avatar preview">
	<div
		class="stage"
		bind:this={stageEl}
		role="group"
		aria-label="Avatar preview surface"
		onpointerenter={handleEnter}
		onpointermove={handleMove}
		onpointerleave={handleLeave}
		onpointercancel={handleLeave}
	>
		<div class="stage__tilt" bind:this={tiltEl}>
			<div class="stage__zoom" style:--zoom={studio.avatar.zoom}>
				<div class="stage__idle">
					<div
						class="stage__art"
						class:has-rim={studio.avatar.rimLight}
						role="img"
						aria-label={avatarLabel}
					>
						<div class="stage__ground-shadow" aria-hidden="true"></div>
						{#each visibleLayers as layer (layer.id)}
							{@const place = placementFor(layer, studio.avatar)}
							<img
								class="stage__layer"
								src={layer.src}
								alt=""
								aria-hidden="true"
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
					</div>
				</div>
			</div>
		</div>

		<div class="stage__flash" class:is-on={flash} aria-hidden="true"></div>

		{#if hasFrontOnlyOverlays(studio.avatar)}
			<p class="stage__note font-ui">Aksesori &amp; rambut custom tampil di tampilan Front / 3/4</p>
		{/if}
	</div>

	<div class="stage__pedestal" aria-hidden="true">
		<span class="stage__pedestal-top"></span>
	</div>

	<div class="stage__rail" role="group" aria-label="Viewing angle">
		{#each ANGLE_ITEMS as angle (angle.id)}
			<PixelButton
				size="sm"
				variant={studio.avatar.viewAngle === angle.id ? 'primary' : 'default'}
				pressed={studio.avatar.viewAngle === angle.id}
				onclick={() => studio.equip({ viewAngle: angle.id })}
			>
				{angle.label}
			</PixelButton>
		{/each}
	</div>
</section>

<style>
	.stage-shell {
		display: grid;
		justify-items: center;
		gap: var(--space-3);
		width: 100%;
		max-width: 460px;
		min-width: 0;
		margin: 0 auto;
	}

	.stage {
		position: relative;
		width: 100%;
		max-width: 380px;
		aspect-ratio: 512 / 768;
		border: 2px solid var(--ti-navy);
		border-radius: var(--radius-lg);
		background: linear-gradient(
			180deg,
			var(--ti-sky-pale) 0%,
			var(--ti-surface) 62%,
			var(--ti-surface-sunken) 100%
		);
		box-shadow: inset 0 -10px 0 0 rgb(11 45 107 / 0.08);
		contain: layout style paint;
		touch-action: pan-y;
		cursor: grab;
		overflow: hidden;
	}

	.stage__tilt {
		--tilt-x: 0deg;
		--tilt-y: 0deg;
		width: 100%;
		height: 100%;
		transform: perspective(760px) rotateX(var(--tilt-x)) rotateY(var(--tilt-y));
		will-change: transform;
	}

	.stage__zoom {
		--zoom: 1;
		width: 100%;
		height: 100%;
		transform: scale(var(--zoom));
		transform-origin: 50% 72%;
		transition: transform 180ms cubic-bezier(0.22, 1, 0.36, 1);
	}

	.stage__idle {
		width: 100%;
		height: 100%;
		animation: avatar-breathe 2.6s ease-in-out infinite alternate;
	}

	.stage__art {
		position: relative;
		width: 100%;
		height: 100%;
	}

	.stage__ground-shadow {
		position: absolute;
		left: 50%;
		bottom: 4.5%;
		width: 56%;
		height: 6%;
		border-radius: 50%;
		background: rgb(11 45 107 / 0.16);
		transform: translateX(-50%);
		pointer-events: none;
	}

	.stage__art.has-rim {
		filter: drop-shadow(0 0 10px rgb(74 179 255 / 0.55)) drop-shadow(0 4px 12px rgb(249 115 22 / 0.35));
	}

	.stage__layer {
		position: absolute;
		display: block;
		max-width: none;
		image-rendering: auto;
		pointer-events: none;
		user-select: none;
	}

	.stage__flash {
		position: absolute;
		inset: 0;
		z-index: 80;
		background: radial-gradient(circle at 50% 42%, rgb(255 253 245 / 0.65), transparent 68%);
		opacity: 0;
		pointer-events: none;
	}

	.stage__flash.is-on {
		animation: stage-flash 280ms ease-out both;
	}

	.stage__note {
		position: absolute;
		left: 50%;
		bottom: 10px;
		z-index: 90;
		margin: 0;
		padding: 5px 10px;
		border: 1.5px solid var(--ti-navy);
		border-radius: var(--radius-sm);
		background: var(--ti-surface);
		color: var(--ti-navy);
		font-size: 0.68rem;
		font-weight: 600;
		white-space: nowrap;
		transform: translateX(-50%);
		box-shadow: 0 3px 0 0 var(--ti-shadow);
	}

	.stage__pedestal {
		display: grid;
		justify-items: center;
		width: 72%;
		margin-top: -6px;
	}

	.stage__pedestal-top {
		width: 100%;
		height: 12px;
		border: 2px solid var(--ti-navy);
		border-radius: 999px;
		background: linear-gradient(90deg, var(--ti-blue) 0%, var(--ti-sky) 50%, var(--ti-blue) 100%);
		box-shadow: 0 3px 0 0 var(--ti-shadow);
	}

	.stage__rail {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: var(--space-2);
	}

	@keyframes avatar-breathe {
		from {
			transform: translateY(0);
		}
		to {
			transform: translateY(-4px);
		}
	}

	@keyframes stage-flash {
		0% {
			opacity: 0;
		}
		30% {
			opacity: 0.55;
		}
		100% {
			opacity: 0;
		}
	}

	@media (max-width: 520px) {
		.stage__rail {
			gap: var(--space-1);
		}
	}
</style>
