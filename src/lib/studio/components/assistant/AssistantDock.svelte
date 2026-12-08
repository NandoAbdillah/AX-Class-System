<script lang="ts">
	/**
	 * Floating A10-BOT dock, mounted once per studio page. Shows a small live
	 * avatar, a one-line speech bubble, and persists its open/side preference
	 * to localStorage. Auto-collapses on the Lab module, where the big stage
	 * already lives. Celebrations are triggered by the `a10-studio:export`
	 * window event dispatched by the avatar exporters.
	 */
	import { onMount } from 'svelte';
	import { STATE_CAPTIONS } from '../../data/dialogue';
	import { assistant } from '../../stores/assistant.svelte.ts';
	import { studio } from '../../stores/studio.svelte.ts';
	import { EXPORT_EVENT } from '../avatar/exporters';
	import PixelIcon from '../pixel/PixelIcon.svelte';
	import AssistantAvatar from './AssistantAvatar.svelte';

	const STORAGE_KEY = 'a10-assistant-dock';
	/** Keep in sync with the compact media query in the style block. */
	const COMPACT_BREAKPOINT = 1100;

	let open = $state(true);
	let side = $state<'left' | 'right'>('right');
	let restored = $state(false);
	let compact = $state(false);
	let compactOpen = $state(false);

	/** Below the breakpoint the dock collapses to a pill unless explicitly expanded. */
	const expanded = $derived(compact ? compactOpen : open);

	function toggleOpen(): void {
		if (compact) compactOpen = !compactOpen;
		else open = !open;
	}

	$effect(() => {
		const detach = assistant.attach();
		return detach;
	});

	// The Lab owns the big stage; keep the dock collapsed there.
	$effect(() => {
		if (studio.module === 'lab') open = false;
	});

	$effect(() => {
		if (!restored) return;
		try {
			localStorage.setItem(STORAGE_KEY, JSON.stringify({ open, side }));
		} catch (error) {
			console.warn('A10 Studio: could not persist dock preferences', error);
		}
	});

	onMount(() => {
		try {
			const raw = localStorage.getItem(STORAGE_KEY);
			if (raw) {
				const parsed = JSON.parse(raw) as { open?: unknown; side?: unknown };
				if (typeof parsed.open === 'boolean') open = parsed.open;
				if (parsed.side === 'left' || parsed.side === 'right') side = parsed.side;
			}
		} catch (error) {
			console.warn('A10 Studio: could not restore dock preferences', error);
		}
		if (studio.module === 'lab') open = false;
		restored = true;

		const media = window.matchMedia(`(max-width: ${COMPACT_BREAKPOINT}px)`);
		const syncCompact = (): void => {
			compact = media.matches;
			if (!compact) compactOpen = false;
		};
		syncCompact();
		media.addEventListener('change', syncCompact);

		const handleExport = (): void => {
			assistant.play('CELEBRATE_SUCCESS', STATE_CAPTIONS.CELEBRATE_SUCCESS);
		};
		window.addEventListener(EXPORT_EVENT, handleExport);
		return () => {
			window.removeEventListener(EXPORT_EVENT, handleExport);
			media.removeEventListener('change', syncCompact);
		};
	});
</script>

<aside
	class="assistant-dock"
	class:is-left={side === 'left'}
	class:is-open={expanded}
	aria-label="A10-BOT assistant dock"
>
	<div class="assistant-dock__panel">
		<div class="assistant-dock__head">
			<AssistantAvatar size="sm" interactive />
			<div class="assistant-dock__meta">
				<span class="assistant-dock__name font-ui">A10-BOT</span>
				<span class="assistant-dock__state font-mono">{assistant.state}</span>
			</div>
			<div class="assistant-dock__controls">
				<button
					type="button"
					class="assistant-dock__btn"
					aria-expanded={expanded}
					aria-label={expanded ? 'Ciutkan panel asisten' : 'Buka panel asisten'}
					title={expanded ? 'Collapse assistant' : 'Expand assistant'}
					onclick={toggleOpen}
				>
					<PixelIcon name={expanded ? 'chevron-left' : 'chevron-right'} size={12} />
				</button>
				{#if !compact}
					<button
						type="button"
						class="assistant-dock__btn"
						aria-label={side === 'right' ? 'Pindahkan dock ke kiri' : 'Pindahkan dock ke kanan'}
						title={side === 'right' ? 'Dock left' : 'Dock right'}
						onclick={() => (side = side === 'right' ? 'left' : 'right')}
					>
						<PixelIcon name={side === 'right' ? 'chevron-left' : 'chevron-right'} size={12} />
					</button>
				{/if}
			</div>
		</div>

		{#if expanded}
			<p class="assistant-dock__bubble font-body" aria-hidden="true" title={assistant.line}>
				{assistant.displayLine}<span
					class="assistant-dock__cursor pixel-anim-blink"
					aria-hidden="true">▌</span
				>
			</p>
			<p class="sr-only" aria-live="polite">{assistant.speaker}: {assistant.line}</p>
			<div class="assistant-dock__footer">
				<span class="assistant-dock__tag font-mono">{assistant.speaker}</span>
				<span class="assistant-dock__hint font-mono">
					{assistant.speed}× · {assistant.stepped ? 'STEPPED' : 'SMOOTH'}
				</span>
			</div>
		{/if}
	</div>
</aside>

<style>
	.assistant-dock {
		position: fixed;
		right: var(--space-4);
		bottom: var(--space-4);
		z-index: 120;
		width: min(300px, calc(100vw - 2 * var(--space-4)));
		pointer-events: none;
	}

	.assistant-dock.is-left {
		right: auto;
		left: var(--space-4);
	}

	.assistant-dock__panel {
		display: grid;
		gap: var(--space-2);
		padding: 10px 12px;
		border: 2px solid var(--ti-navy);
		border-radius: var(--radius-lg);
		background: var(--ti-surface);
		pointer-events: auto;
		box-shadow: 0 5px 0 0 var(--ti-shadow);
	}

	.assistant-dock__head {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--space-2);
		min-width: 0;
	}

	.assistant-dock__meta {
		display: grid;
		gap: 2px;
		min-width: 0;
	}

	.assistant-dock__name {
		font-size: 0.8rem;
		color: var(--ti-navy);
	}

	.assistant-dock__state {
		font-size: 0.65rem;
		color: var(--ti-orange-deep);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.assistant-dock__controls {
		display: flex;
		gap: 4px;
	}

	.assistant-dock__btn {
		display: inline-grid;
		place-items: center;
		width: 24px;
		height: 24px;
		padding: 0;
		border: 1.5px solid var(--ti-navy);
		border-radius: var(--radius-sm);
		background: var(--ti-surface-alt);
		color: var(--ti-navy);
		cursor: pointer;
	}

	.assistant-dock__btn:hover {
		background: var(--ti-yellow);
	}

	.assistant-dock__bubble {
		margin: 0;
		padding: 8px 10px;
		border: 1.5px solid rgb(11 45 107 / 0.25);
		border-radius: var(--radius-md);
		background: var(--ti-surface-alt);
		font-size: 0.78rem;
		line-height: 1.45;
		overflow-wrap: anywhere;
	}

	.assistant-dock__cursor {
		display: inline-block;
		margin-left: 2px;
		color: var(--ti-orange-deep);
	}

	.assistant-dock__footer {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
	}

	.assistant-dock__tag {
		padding: 2px 7px;
		border-radius: var(--radius-sm);
		background: var(--ti-navy);
		color: var(--ti-surface);
		font-size: 0.65rem;
	}

	.assistant-dock__hint {
		font-size: 0.65rem;
		color: var(--ti-ink-soft);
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

	/* Compact pill below the breakpoint: the collapsed dock shrinks to the
	   avatar + controls and always hugs the bottom-right corner, so it can
	   never sit over the left-aligned export actions. */
	@media (max-width: 1100px) {
		.assistant-dock {
			right: var(--space-2);
			bottom: var(--space-2);
			width: auto;
			max-width: calc(100vw - 2 * var(--space-2));
		}

		.assistant-dock.is-left {
			left: auto;
			right: var(--space-2);
		}

		.assistant-dock.is-open {
			width: min(300px, calc(100vw - 2 * var(--space-2)));
		}

		.assistant-dock:not(.is-open) .assistant-dock__meta {
			display: none;
		}

		.assistant-dock:not(.is-open) .assistant-dock__panel {
			width: max-content;
			max-width: 100%;
		}
	}

	@media (max-width: 520px) {
		.assistant-dock.is-open {
			width: min(260px, calc(100vw - 16px));
		}

		.assistant-dock__footer {
			display: none;
		}
	}
</style>
