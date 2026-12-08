<script lang="ts">
	/**
	 * Sprite & Animation Lab: the live A10-BOT FSM stage, timing controls,
	 * command console, and sprite-sheet export for the `lab` studio module.
	 */
	import type { AssistantState } from '../../types';
	import { STATE_CAPTIONS } from '../../data/dialogue';
	import { ASSISTANT_STATES, assistant } from '../../stores/assistant.svelte.ts';
	import { studio } from '../../stores/studio.svelte.ts';
	import AssistantAvatar from '../assistant/AssistantAvatar.svelte';
	import PixelBadge from '../pixel/PixelBadge.svelte';
	import PixelButton from '../pixel/PixelButton.svelte';
	import PixelIcon from '../pixel/PixelIcon.svelte';
	import PixelSlider from '../pixel/PixelSlider.svelte';
	import PixelToast, { dismissToast, toasts } from '../pixel/PixelToast.svelte';
	import PixelToggle from '../pixel/PixelToggle.svelte';
	import CommandConsole from './CommandConsole.svelte';
	import SpriteSheetPreview from './SpriteSheetPreview.svelte';

	const STATE_LABELS: Record<AssistantState, string> = {
		IDLE_BREATHE: 'Idle',
		IDLE_BLINK: 'Blink',
		REACT_EQUIP: 'Equip',
		THINK_ANALYZE: 'Think',
		TALK_TYPEWRITER: 'Talk',
		WAVE_GREET: 'Wave',
		CELEBRATE_SUCCESS: 'Celebrate',
		WALK_PATROL: 'Patrol'
	};

	$effect(() => {
		const detach = assistant.attach();
		return () => {
			detach();
			assistant.resume();
		};
	});

	function togglePause(): void {
		if (assistant.paused) assistant.resume();
		else assistant.pause();
	}
</script>

<section class="lab" aria-label="Sprite and Animation Lab">
	<header class="lab__header pixel-panel">
		<div class="lab__heading">
			<h1 class="lab__title font-display">SPRITE &amp; ANIMATION LAB</h1>
			<p class="lab__copy font-body">
				Uji state machine A10-BOT: delapan state, satu clock rAF, dan frame readout
				yang bisa di-scrub. Semua animasi hanya transform/opacity, jadi layout tidak
				pernah bergeser. Ekspor sprite strip PNG atau salin keyframes CSS-nya.
			</p>
		</div>
		<div class="lab__meta">
			<PixelBadge tone="info">FSM • 8 STATES</PixelBadge>
			<PixelBadge tone="neutral">RAFLoop · 1 CLOCK</PixelBadge>
		</div>
	</header>

	<div class="lab__grid">
		<section class="lab__stage-panel pixel-panel pixel-panel--inset" aria-label="A10-BOT animation stage">
			<div class="lab__readout">
				<PixelBadge tone="info">{assistant.state}</PixelBadge>
				<span class="lab__readout-item font-mono"
					>FRAME {Math.min(assistant.frame + 1, assistant.frameCount)}/{assistant.frameCount}</span
				>
				<span class="lab__readout-item font-mono">{assistant.fps} FPS</span>
				<span class="lab__readout-item font-mono">{assistant.speed}×</span>
			</div>
			<div class="lab__floor pixel-grid-bg">
				<AssistantAvatar size="lg" />
			</div>
			<p class="lab__caption font-sub">{STATE_CAPTIONS[assistant.state]}</p>
		</section>

		<section class="lab__controls pixel-panel" aria-label="Animation controls">
			<h2 class="lab__section-title font-ui">STATE MACHINE</h2>
			<div class="lab__states">
				{#each ASSISTANT_STATES as state (state)}
					<PixelButton
						size="sm"
						variant={assistant.state === state ? 'primary' : 'default'}
						pressed={assistant.state === state}
						onclick={() => assistant.play(state, STATE_CAPTIONS[state])}
					>
						{STATE_LABELS[state]}
					</PixelButton>
				{/each}
			</div>

			<div class="lab__sliders">
				<PixelSlider
					label="Speed"
					value={assistant.speed}
					min={0.5}
					max={2}
					step={0.1}
					unit="×"
					onchange={(value) => assistant.setSpeed(value)}
				/>
				<PixelSlider
					label="Frame"
					value={assistant.frame}
					min={0}
					max={assistant.frameCount - 1}
					disabled={!assistant.paused}
					onchange={(value) => assistant.scrub(value)}
				/>
			</div>

			<div class="lab__row">
				<PixelToggle
					checked={assistant.stepped}
					label="Stepped"
					onchange={(on) => assistant.setStepped(on)}
				/>
				<PixelButton size="sm" onclick={togglePause}>
					<PixelIcon name={assistant.paused ? 'play' : 'pause'} size={12} />
					{assistant.paused ? 'Play' : 'Pause'}
				</PixelButton>
			</div>

			{#if studio.reducedMotion}
				<PixelBadge tone="warning">
					REDUCED MOTION: pose dibekukan, teks &amp; console tetap jalan
				</PixelBadge>
			{:else}
				<p class="lab__hint font-mono">
					Scrub hanya aktif saat pause. Speed 0.5×–2× menskalakan semua durasi.
				</p>
			{/if}
		</section>
	</div>

	<CommandConsole />
	<SpriteSheetPreview />

	{#if $toasts.length > 0}
		<div class="lab__toasts" aria-live="polite">
			{#each $toasts as toast (toast.id)}
				<PixelToast
					message={toast.message}
					tone={toast.tone}
					duration={toast.duration}
					ondismiss={() => dismissToast(toast.id)}
				/>
			{/each}
		</div>
	{/if}
</section>

<style>
	.lab {
		display: grid;
		gap: var(--space-4);
		min-width: 0;
	}

	.lab__header {
		display: grid;
		gap: var(--space-3);
	}

	.lab__heading {
		display: grid;
		gap: var(--space-2);
		min-width: 0;
	}

	.lab__title {
		margin: 0;
		font-size: clamp(1.2rem, 2.6vw, 1.55rem);
		color: var(--ti-navy);
	}

	.lab__copy {
		max-width: 72ch;
		margin: 0;
		font-size: 0.875rem;
		line-height: 1.55;
		color: var(--ti-ink-muted);
	}

	.lab__meta {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}

	.lab__grid {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(300px, 420px);
		gap: var(--space-4);
		align-items: start;
	}

	.lab__stage-panel {
		display: grid;
		gap: var(--space-3);
		justify-items: center;
		padding: var(--space-3);
	}

	.lab__readout {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: center;
		gap: var(--space-2);
	}

	.lab__readout-item {
		padding: 4px 8px;
		background: var(--ti-surface);
		font-size: 0.5625rem;
		letter-spacing: 0.05em;
		color: var(--ti-ink-soft);
		box-shadow: inset 0 0 0 2px var(--ti-navy);
	}

	.lab__floor {
		display: grid;
		place-items: end center;
		width: 100%;
		padding: var(--space-3) var(--space-2) 0;
		background-color: var(--ti-surface-alt);
		box-shadow: inset 0 0 0 2px var(--ti-navy);
		overflow: hidden;
	}

	.lab__caption {
		margin: 0;
		text-align: center;
		font-size: 0.875rem;
		color: var(--ti-ink-muted);
	}

	.lab__controls {
		display: grid;
		gap: var(--space-3);
	}

	.lab__section-title {
		margin: 0;
		font-size: 0.6875rem;
		color: var(--ti-navy);
	}

	.lab__states {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}

	.lab__sliders {
		display: grid;
		gap: var(--space-3);
	}

	.lab__row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
	}

	.lab__hint {
		margin: 0;
		font-size: 0.5625rem;
		line-height: 1.5;
		color: var(--ti-ink-soft);
	}

	.lab__toasts {
		position: fixed;
		left: var(--space-4);
		bottom: var(--space-4);
		z-index: 200;
		display: grid;
		gap: var(--space-2);
		width: min(360px, calc(100vw - 32px));
		pointer-events: none;
	}

	.lab__toasts :global(.pixel-toast) {
		pointer-events: auto;
	}

	@media (max-width: 980px) {
		.lab__grid {
			grid-template-columns: minmax(0, 1fr);
		}
	}

	@media (max-width: 520px) {
		.lab {
			gap: var(--space-3);
		}

		.lab__header,
		.lab__stage-panel {
			padding: var(--space-3);
		}

		.lab__toasts {
			left: var(--space-3);
			bottom: var(--space-3);
		}
	}
</style>
