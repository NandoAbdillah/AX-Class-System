<script lang="ts">
	/**
	 * A10-BOT command console: `/` autocomplete, ↑/↓ history, and real command
	 * side effects. Output goes through the shared assistant store into the
	 * DialogueBox below the prompt.
	 *
	 * Commands:
	 *   /check-rig      resolve every avatar layer → manifest match + HTTP HEAD
	 *   /export-sprite  render the active clip strip and download the PNG
	 *   /campus-info    A10 / Informatics context line
	 *   /random-pose    play a random FSM state
	 *   /help           list commands
	 */
	import { ASSETS } from '../../data/assetManifest';
	import { COMMAND_HINTS, STATE_CAPTIONS, commandResponse } from '../../data/dialogue';
	import { ASSISTANT_STATES, assistant } from '../../stores/assistant.svelte.ts';
	import { studio } from '../../stores/studio.svelte.ts';
	import { resolveLayers } from '../avatar/avatarLayers';
	import { downloadBlob } from '../avatar/exporters';
	import DialogueBox from '../assistant/DialogueBox.svelte';
	import PixelButton from '../pixel/PixelButton.svelte';
	import PixelIcon from '../pixel/PixelIcon.svelte';
	import { pushToast } from '../pixel/PixelToast.svelte';
	import { renderSpriteStrip } from './spriteFrames';

	const inputId = $props.id();
	const hintId = `${inputId}-hint`;
	const HISTORY_LIMIT = 20;

	const MANIFEST_SRCS = new Set(ASSETS.map((asset) => asset.src));

	let input = $state('');
	let inputEl: HTMLInputElement | undefined = $state();
	let history = $state<string[]>([]);
	let historyIndex = $state(0);
	let busy = $state(false);

	const suggestions = $derived.by(() => {
		const first = input.trim().split(/\s+/)[0] ?? '';
		if (!first.startsWith('/')) return [];
		return COMMAND_HINTS.filter((hint) => hint.name.startsWith(first.toLowerCase())).slice(0, 6);
	});

	function applySuggestion(name: string): void {
		input = `${name} `;
		inputEl?.focus();
	}

	function handleKeydown(event: KeyboardEvent): void {
		if (event.key === 'ArrowUp') {
			event.preventDefault();
			if (history.length === 0) return;
			historyIndex = Math.max(0, historyIndex - 1);
			input = history[historyIndex] ?? '';
		} else if (event.key === 'ArrowDown') {
			event.preventDefault();
			if (history.length === 0) return;
			historyIndex = Math.min(history.length, historyIndex + 1);
			input = historyIndex >= history.length ? '' : (history[historyIndex] ?? '');
		} else if (event.key === 'Escape') {
			input = '';
		}
	}

	/**
	 * Cross-check the resolved rig: every real image must exist in the manifest,
	 * every procedural layer must be an SVG data URL, and (in the browser) each
	 * image path is pinged with fetch HEAD.
	 */
	async function checkRig(): Promise<string> {
		const layers = resolveLayers(studio.avatar);
		const issues: string[] = [];
		let manifestHits = 0;
		let overlayHits = 0;

		for (const layer of layers) {
			if (layer.kind === 'overlay') {
				if (layer.src.startsWith('data:image/svg+xml')) overlayHits += 1;
				else issues.push(`${layer.id}: overlay bukan data URL SVG`);
				continue;
			}
			if (MANIFEST_SRCS.has(layer.src)) manifestHits += 1;
			else issues.push(`${layer.id}: ${layer.src} tidak ada di manifest`);
		}

		const imageLayers = layers.filter((layer) => layer.kind === 'image');
		let httpOk = 0;
		if (typeof window !== 'undefined' && imageLayers.length > 0) {
			const results = await Promise.allSettled(
				imageLayers.map(async (layer) => {
					const response = await fetch(layer.src, { method: 'HEAD' });
					if (!response.ok) throw new Error(`${layer.id}: HTTP ${response.status}`);
					return layer.id;
				})
			);
			for (const result of results) {
				if (result.status === 'fulfilled') httpOk += 1;
				else issues.push(result.reason instanceof Error ? result.reason.message : String(result.reason));
			}
		}

		const httpLine =
			typeof window === 'undefined'
				? 'HTTP HEAD: dilewati (SSR)'
				: `HTTP HEAD: ${httpOk}/${imageLayers.length} OK`;
		const summary = `LAYERS ${layers.length} · manifest ${manifestHits} · overlay ${overlayHits}`;
		if (issues.length === 0) return `${summary}\n${httpLine}\nRIG OK: semua layer valid.`;
		return `${summary}\n${httpLine}\nRIG FAIL:\n${issues.join('\n')}`;
	}

	async function exportSprite(): Promise<void> {
		const state = assistant.state;
		assistant.play('THINK_ANALYZE', STATE_CAPTIONS.THINK_ANALYZE);
		try {
			const blob = await renderSpriteStrip(state, studio.avatar);
			downloadBlob(blob, `a10-sprite-${state.toLowerCase()}.png`);
			pushToast('Sprite strip PNG diunduh.', 'success');
			assistant.play('CELEBRATE_SUCCESS', STATE_CAPTIONS.CELEBRATE_SUCCESS);
		} catch (error) {
			console.error('A10 Studio: sprite export failed', error);
			const message = error instanceof Error ? error.message : String(error);
			pushToast(message, 'error');
			assistant.say(`Export gagal: ${message}`, 'SYS');
		}
	}

	async function runCommand(raw: string): Promise<void> {
		const trimmed = raw.trim();
		if (!trimmed || busy) return;

		history = [...history.filter((entry) => entry !== trimmed), trimmed].slice(-HISTORY_LIMIT);
		historyIndex = history.length;
		input = '';

		const [name] = trimmed.split(/\s+/);
		if (!name.startsWith('/')) {
			assistant.say('Command harus diawali "/". Ketik /help untuk daftar command.', 'SYS');
			return;
		}

		busy = true;
		try {
			switch (name) {
				case '/check-rig': {
					assistant.play('THINK_ANALYZE', STATE_CAPTIONS.THINK_ANALYZE);
					const report = await checkRig();
					assistant.say(`${commandResponse(name)}\n${report}`, 'SYS');
					break;
				}
				case '/export-sprite': {
					await exportSprite();
					break;
				}
				case '/random-pose': {
					const nextState =
						ASSISTANT_STATES[Math.floor(Math.random() * ASSISTANT_STATES.length)];
					assistant.play(nextState, STATE_CAPTIONS[nextState]);
					break;
				}
				case '/campus-info': {
					assistant.say(commandResponse(name), 'A10-BOT');
					break;
				}
				case '/help': {
					assistant.say(commandResponse(name), 'SYS');
					break;
				}
				default: {
					assistant.say(commandResponse(name), 'SYS');
				}
			}
		} finally {
			busy = false;
		}
	}
</script>

<section class="console pixel-panel pixel-panel--inset" aria-label="A10-BOT command console">
	<form
		class="console__form"
		onsubmit={(event) => {
			event.preventDefault();
			void runCommand(input);
		}}
	>
		<label class="console__label font-ui" for={inputId}>A10-BOT COMMAND</label>
		<div class="console__row">
			<span class="console__prompt font-mono" aria-hidden="true">&gt;</span>
			<input
				id={inputId}
				bind:this={inputEl}
				bind:value={input}
				class="console__input font-mono"
				type="text"
				autocomplete="off"
				spellcheck="false"
				placeholder="/check-rig"
				aria-describedby={hintId}
				onkeydown={handleKeydown}
			/>
			<PixelButton type="submit" variant="primary" size="sm" disabled={busy || input.trim() === ''}>
				<PixelIcon name="terminal" size={12} />
				{busy ? 'RUNNING…' : 'RUN'}
			</PixelButton>
		</div>
		<p id={hintId} class="console__hint font-mono">
			Enter untuk jalan · ↑/↓ riwayat · "/" untuk autocomplete
		</p>
	</form>

	{#if suggestions.length > 0}
		<div class="console__chips" aria-label="Command suggestions">
			{#each suggestions as suggestion (suggestion.name)}
				<button
					type="button"
					class="console__chip font-mono"
					title={suggestion.description}
					onclick={() => applySuggestion(suggestion.name)}
				>
					{suggestion.name}
				</button>
			{/each}
		</div>
	{/if}

	<DialogueBox actions />
</section>

<style>
	.console {
		display: grid;
		gap: var(--space-3);
		min-width: 0;
	}

	.console__form {
		display: grid;
		gap: 6px;
		min-width: 0;
	}

	.console__label {
		font-size: 0.625rem;
		letter-spacing: 0.08em;
		color: var(--ti-navy);
	}

	.console__row {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		min-width: 0;
	}

	.console__prompt {
		flex: 0 0 auto;
		color: var(--ti-orange-deep);
		font-weight: 700;
	}

	.console__input {
		flex: 1;
		min-width: 0;
		padding: 8px 10px;
		border: 0;
		background: var(--ti-surface);
		color: var(--ti-ink);
		font-size: 0.8125rem;
		box-shadow: inset 0 0 0 2px var(--ti-navy);
	}

	.console__input::placeholder {
		color: var(--ti-ink-soft);
		opacity: 0.7;
	}

	.console__hint {
		margin: 0;
		font-size: 0.5625rem;
		color: var(--ti-ink-soft);
		letter-spacing: 0.03em;
		overflow-wrap: anywhere;
	}

	.console__chips {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}

	.console__chip {
		padding: 4px 8px;
		border: 0;
		background: var(--ti-surface);
		color: var(--ti-navy);
		font-size: 0.625rem;
		cursor: pointer;
		box-shadow:
			0 -2px 0 0 var(--ti-navy),
			0 2px 0 0 var(--ti-navy),
			-2px 0 0 0 var(--ti-navy),
			2px 0 0 0 var(--ti-navy);
	}

	.console__chip:hover {
		background: var(--ti-yellow);
	}

	@media (max-width: 520px) {
		.console__row {
			flex-wrap: wrap;
		}

		.console__input {
			flex-basis: 100%;
		}
	}
</style>
