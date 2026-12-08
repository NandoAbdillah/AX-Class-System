<script lang="ts">
	/**
	 * RPG-style dialogue box: speaker nameplate, typewriter output from the
	 * assistant store, continue cursor, and quick action chips that drive real
	 * FSM states. Visual text is aria-hidden; a full-line live region announces
	 * each message once instead of every typed character.
	 */
	import { STATE_CAPTIONS, pickIdleBark } from '../../data/dialogue';
	import { assistant, type AssistantSpeaker } from '../../stores/assistant.svelte.ts';
	import PixelBadge from '../pixel/PixelBadge.svelte';
	import PixelButton from '../pixel/PixelButton.svelte';

	interface Props {
		/** Render the Talk/Think/Wave/Celebrate/Patrol chips. */
		actions?: boolean;
		/** Tighter padding for docked/embedded use. */
		compact?: boolean;
	}

	let { actions = true, compact = false }: Props = $props();

	const SPEAKER_TONE: Record<AssistantSpeaker, 'info' | 'success' | 'warning'> = {
		'A10-BOT': 'info',
		SYS: 'success',
		DEV: 'warning'
	};

	const QUICK_ACTIONS: { label: string; run: () => void }[] = [
		{ label: 'Talk', run: () => assistant.say(pickIdleBark()) },
		{ label: 'Think', run: () => assistant.play('THINK_ANALYZE', STATE_CAPTIONS.THINK_ANALYZE) },
		{ label: 'Wave', run: () => assistant.play('WAVE_GREET', STATE_CAPTIONS.WAVE_GREET) },
		{
			label: 'Celebrate',
			run: () => assistant.play('CELEBRATE_SUCCESS', STATE_CAPTIONS.CELEBRATE_SUCCESS)
		},
		{ label: 'Patrol', run: () => assistant.play('WALK_PATROL', STATE_CAPTIONS.WALK_PATROL) }
	];
</script>

<div class="dialogue-box" class:is-compact={compact}>
	<div class="dialogue-box__plate">
		<span class="dialogue-box__speaker font-ui">{assistant.speaker}</span>
		<PixelBadge tone={SPEAKER_TONE[assistant.speaker]}>{assistant.state}</PixelBadge>
	</div>

	<p class="dialogue-box__text font-body" aria-hidden="true">
		{assistant.displayLine}<span class="dialogue-box__cursor pixel-anim-blink" aria-hidden="true"
			>{assistant.typeDone ? '▼' : '▌'}</span
		>
	</p>
	<p class="sr-only" aria-live="polite">{assistant.speaker}: {assistant.line}</p>

	{#if actions}
		<div class="dialogue-box__actions" role="group" aria-label="Assistant quick actions">
			{#each QUICK_ACTIONS as action (action.label)}
				<PixelButton size="sm" onclick={action.run}>{action.label}</PixelButton>
			{/each}
		</div>
	{/if}
</div>

<style>
	.dialogue-box {
		display: grid;
		gap: var(--space-2);
		min-width: 0;
		padding: var(--space-3);
		background: var(--ti-surface);
		box-shadow:
			0 -3px 0 0 var(--ti-navy),
			0 3px 0 0 var(--ti-navy),
			-3px 0 0 0 var(--ti-navy),
			3px 0 0 0 var(--ti-navy),
			5px 5px 0 0 var(--ti-shadow);
	}

	.dialogue-box.is-compact {
		padding: var(--space-2);
		gap: 6px;
	}

	.dialogue-box__plate {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
		min-width: 0;
	}

	.dialogue-box__speaker {
		padding: 3px 8px;
		background: var(--ti-navy);
		color: var(--ti-surface);
		font-size: 0.625rem;
		letter-spacing: 0.08em;
		box-shadow: 3px 3px 0 0 var(--ti-orange);
	}

	.dialogue-box__text {
		min-height: 4.5em;
		margin: 0;
		padding: var(--space-2) var(--space-3);
		background: var(--ti-surface-alt);
		color: var(--ti-ink);
		font-size: 0.8125rem;
		line-height: 1.55;
		white-space: pre-wrap;
		overflow-wrap: anywhere;
		box-shadow: inset 0 0 0 2px var(--ti-navy);
	}

	.is-compact .dialogue-box__text {
		min-height: 3em;
		font-size: 0.75rem;
	}

	.dialogue-box__cursor {
		display: inline-block;
		margin-left: 2px;
		color: var(--ti-orange-deep);
	}

	.dialogue-box__actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}

	.sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		margin: -1px;
		padding: 0;
		overflow: hidden;
		clip: rect(0 0 0 0);
		white-space: nowrap;
		border: 0;
	}
</style>
