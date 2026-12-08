<script lang="ts">
	/**
	 * Live sprite strip for the active FSM state. Each cell is the real layered
	 * A10-BOT rendered at that frame (expression swap included), followed by
	 * copyable CSS keyframes / JSON and a PNG strip export.
	 */
	import { ASSISTANT_CLIPS, assistant } from '../../stores/assistant.svelte.ts';
	import { studio } from '../../stores/studio.svelte.ts';
	import { downloadBlob } from '../avatar/exporters';
	import AssistantAvatar from '../assistant/AssistantAvatar.svelte';
	import PixelButton from '../pixel/PixelButton.svelte';
	import PixelIcon from '../pixel/PixelIcon.svelte';
	import { pushToast } from '../pixel/PixelToast.svelte';
	import { framesToCss, framesToJson, renderSpriteStrip, SPRITE_FRAMES } from './spriteFrames';

	const activeState = $derived(assistant.state);
	const frames = $derived(SPRITE_FRAMES[activeState]);
	const fps = $derived(ASSISTANT_CLIPS[activeState].fps);
	const cssSnippet = $derived(framesToCss(activeState, fps));
	const jsonSnippet = $derived(framesToJson(activeState, fps));

	let exporting = $state(false);

	async function handleDownload(): Promise<void> {
		if (exporting) return;
		exporting = true;
		try {
			const blob = await renderSpriteStrip(activeState, studio.avatar);
			downloadBlob(blob, `a10-sprite-${activeState.toLowerCase()}.png`);
			pushToast('Sprite strip PNG diunduh.', 'success');
		} catch (error) {
			console.error('A10 Studio: sprite strip export failed', error);
			pushToast(error instanceof Error ? error.message : 'Sprite strip export gagal.', 'error');
		} finally {
			exporting = false;
		}
	}

	async function copy(text: string, label: string): Promise<void> {
		try {
			await navigator.clipboard.writeText(text);
			pushToast(`${label} disalin ke clipboard.`, 'success');
		} catch (error) {
			console.error('A10 Studio: clipboard write failed', error);
			pushToast('Clipboard tidak tersedia di browser ini.', 'error');
		}
	}
</script>

<section class="preview pixel-panel" aria-label="Sprite sheet preview">
	<header class="preview__head">
		<h2 class="preview__title font-ui">SPRITE STRIP · {activeState}</h2>
		<div class="preview__actions">
			<PixelButton size="sm" onclick={() => copy(cssSnippet, 'CSS keyframes')}>
				<PixelIcon name="json" size={12} />
				CSS
			</PixelButton>
			<PixelButton size="sm" onclick={() => copy(jsonSnippet, 'JSON frames')}>
				<PixelIcon name="json" size={12} />
				JSON
			</PixelButton>
			<PixelButton size="sm" variant="primary" disabled={exporting} onclick={handleDownload}>
				<PixelIcon name="download" size={12} />
				{exporting ? 'Rendering…' : 'Download PNG'}
			</PixelButton>
		</div>
	</header>

	<div class="preview__strip pixel-scroll" role="list" aria-label={`Frames for ${activeState}`}>
		{#each frames as frame (frame.index)}
			<div class="preview__cell" class:is-active={frame.index === assistant.frame} role="listitem">
				<AssistantAvatar
					size="sm"
					still
					state={activeState}
					expression={frame.expression}
					transform={frame.transform}
					opacity={frame.opacity}
				/>
				<span class="preview__index font-mono">F{frame.index}</span>
			</div>
		{/each}
	</div>

	<div class="preview__code">
		<figure class="preview__snippet">
			<figcaption class="font-ui">CSS KEYFRAMES · {fps} FPS</figcaption>
			<pre class="font-mono pixel-scroll">{cssSnippet}</pre>
		</figure>
		<figure class="preview__snippet">
			<figcaption class="font-ui">JSON FRAMES · {frames.length} FRAME</figcaption>
			<pre class="font-mono pixel-scroll">{jsonSnippet}</pre>
		</figure>
	</div>
</section>

<style>
	.preview {
		display: grid;
		gap: var(--space-3);
		min-width: 0;
	}

	.preview__head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
		padding-bottom: var(--space-2);
		border-bottom: 3px solid var(--ti-surface-alt);
	}

	.preview__title {
		margin: 0;
		font-size: 0.6875rem;
		color: var(--ti-navy);
		overflow-wrap: anywhere;
	}

	.preview__actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}

	.preview__strip {
		display: flex;
		gap: var(--space-2);
		padding: var(--space-2);
		background: var(--ti-surface-alt);
		box-shadow: inset 0 0 0 2px var(--ti-navy);
		overflow-x: auto;
	}

	.preview__cell {
		display: grid;
		justify-items: center;
		gap: 4px;
		flex: 0 0 auto;
		padding: var(--space-1);
		background: var(--ti-surface);
		box-shadow: inset 0 0 0 2px var(--ti-surface-sunken);
	}

	.preview__cell.is-active {
		box-shadow:
			inset 0 0 0 2px var(--ti-orange),
			3px 3px 0 0 var(--ti-shadow);
	}

	.preview__index {
		font-size: 0.5rem;
		letter-spacing: 0.06em;
		color: var(--ti-ink-soft);
	}

	.preview__cell.is-active .preview__index {
		color: var(--ti-orange-deep);
	}

	.preview__code {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
		gap: var(--space-3);
		min-width: 0;
	}

	.preview__snippet {
		display: grid;
		gap: 6px;
		min-width: 0;
		margin: 0;
	}

	.preview__snippet figcaption {
		font-size: 0.5625rem;
		letter-spacing: 0.08em;
		color: var(--ti-navy);
	}

	.preview__snippet pre {
		max-height: 220px;
		margin: 0;
		padding: var(--space-2);
		background: var(--ti-navy-deep);
		color: var(--ti-sky-light);
		font-size: 0.625rem;
		line-height: 1.5;
		overflow: auto;
		box-shadow: inset 0 0 0 2px var(--ti-navy);
	}
</style>
