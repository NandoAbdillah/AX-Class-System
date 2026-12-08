<script lang="ts">
	/**
	 * Live JSON terminal for the Dev Inspector. Three documents:
	 * avatar_config (store-driven), assets_manifest (manifest-driven), and
	 * studio_state (module/theme/sfx/motion/assistant/perf). Highlighting is a
	 * hand-rolled tokenizer over the JSON text — no highlighting library.
	 * Copy uses the Clipboard API; download reuses the avatar exporters'
	 * `downloadBlob`. Both report through PixelToast.
	 */
	import { ASSETS, BUILDING_ASSET, UNESA_LOGO } from '../../data/assetManifest';
	import { assistant } from '../../stores/assistant.svelte.ts';
	import { studio } from '../../stores/studio.svelte.ts';
	import { resolveLayers } from '../avatar/avatarLayers';
	import { downloadBlob } from '../avatar/exporters';
	import type { IconName } from '../pixel/icons';
	import PixelButton from '../pixel/PixelButton.svelte';
	import PixelIcon from '../pixel/PixelIcon.svelte';
	import PixelTabs from '../pixel/PixelTabs.svelte';
	import PixelToast, { dismissToast, pushToast, toasts } from '../pixel/PixelToast.svelte';

	type JsonTab = 'avatar' | 'manifest' | 'state';

	const TABS: { id: JsonTab; label: string; icon: IconName }[] = [
		{ id: 'avatar', label: 'avatar_config', icon: 'avatar' },
		{ id: 'manifest', label: 'assets_manifest', icon: 'json' },
		{ id: 'state', label: 'studio_state', icon: 'terminal' }
	];

	const FILENAMES: Record<JsonTab, string> = {
		avatar: 'avatar_config.json',
		manifest: 'assets_manifest.json',
		state: 'studio_state.json'
	};

	let tab = $state<JsonTab>('avatar');

	const avatarJson = $derived(
		JSON.stringify(
			{
				schema: 'a10-avatar-config/v1',
				avatar: studio.avatar,
				layers: studio.layers,
				resolved: resolveLayers(studio.avatar).map(({ id, z, kind, label }) => ({
					id,
					z,
					kind,
					label
				}))
			},
			null,
			2
		)
	);

	const manifestJson = JSON.stringify(
		{
			schema: 'a10-assets-manifest/v1',
			assets: ASSETS,
			building: BUILDING_ASSET,
			brand: { unesaLogo: UNESA_LOGO }
		},
		null,
		2
	);

	const stateJson = $derived(
		JSON.stringify(
			{
				studio: {
					module: studio.module,
					theme: studio.theme,
					sfxEnabled: studio.sfxEnabled,
					reducedMotion: studio.reducedMotion
				},
				assistant: {
					state: assistant.state,
					speaker: assistant.speaker,
					line: assistant.line,
					speed: assistant.speed,
					paused: assistant.paused,
					frame: assistant.frame
				},
				perf: { fps: studio.fps, frameMs: studio.frameMs }
			},
			null,
			2
		)
	);

	const activeJson = $derived(
		tab === 'avatar' ? avatarJson : tab === 'manifest' ? manifestJson : stateJson
	);
	const filename = $derived(FILENAMES[tab]);
	const lines = $derived(activeJson.split('\n'));

	interface Token {
		text: string;
		cls: 'plain' | 'key' | 'string' | 'number' | 'literal' | 'punct';
	}

	const TOKEN_RE =
		/("(?:[^"\\]|\\.)*")(\s*:)?|(\btrue\b|\bfalse\b|\bnull\b)|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)|([{}[\],:])/g;

	function tokenizeLine(line: string): Token[] {
		const tokens: Token[] = [];
		let last = 0;
		for (const match of line.matchAll(TOKEN_RE)) {
			const index = match.index ?? 0;
			if (index > last) tokens.push({ text: line.slice(last, index), cls: 'plain' });
			if (match[1] !== undefined) {
				tokens.push({ text: match[1], cls: match[2] ? 'key' : 'string' });
				if (match[2]) tokens.push({ text: match[2], cls: 'punct' });
			} else if (match[3] !== undefined) {
				tokens.push({ text: match[3], cls: 'literal' });
			} else if (match[4] !== undefined) {
				tokens.push({ text: match[4], cls: 'number' });
			} else if (match[5] !== undefined) {
				tokens.push({ text: match[5], cls: 'punct' });
			}
			last = index + match[0].length;
		}
		if (last < line.length) tokens.push({ text: line.slice(last), cls: 'plain' });
		return tokens;
	}

	async function copyJson(): Promise<void> {
		try {
			if (!navigator.clipboard?.writeText) {
				throw new Error('Clipboard API tidak tersedia di browser ini.');
			}
			await navigator.clipboard.writeText(activeJson);
			pushToast(`${filename} disalin ke clipboard.`, 'success');
		} catch (error) {
			console.error('A10 Studio: clipboard write failed', error);
			pushToast(error instanceof Error ? error.message : 'Gagal menyalin JSON.', 'error');
		}
	}

	function downloadJson(): void {
		try {
			downloadBlob(new Blob([activeJson], { type: 'application/json' }), filename);
			pushToast(`${filename} diunduh.`, 'success');
		} catch (error) {
			console.error('A10 Studio: JSON download failed', error);
			pushToast('Gagal mengunduh JSON.', 'error');
		}
	}
</script>

<section class="json" aria-label="JSON viewer">
	<div class="json__toolbar">
		<PixelTabs tabs={TABS} value={tab} label="JSON documents" onchange={(id) => (tab = id)} />
		<div class="json__actions">
			<PixelButton size="sm" onclick={copyJson}>
				<PixelIcon name="save" size={12} />
				COPY
			</PixelButton>
			<PixelButton size="sm" variant="primary" onclick={downloadJson}>
				<PixelIcon name="download" size={12} />
				DOWNLOAD
			</PixelButton>
		</div>
	</div>

	<div class="json__meta font-mono">
		<span class="json__filename">{filename}</span>
		<span>{lines.length} LINES • LIVE</span>
	</div>

	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<div
		class="json__scroll pixel-scroll"
		role="region"
		aria-label={`${filename} source`}
		tabindex="0"
	>
		{#each lines as line, index (index)}
			<div class="json__line">
				<span class="json__num" aria-hidden="true">{index + 1}</span>
				<span class="json__code"
					>{#each tokenizeLine(line) as token, tokenIndex (tokenIndex)}<span
							class="tok tok--{token.cls}">{token.text}</span
						>{/each}</span
				>
			</div>
		{/each}
	</div>

	{#if $toasts.length > 0}
		<div class="json__toasts" aria-live="polite">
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
	.json {
		display: grid;
		gap: var(--space-2);
		min-width: 0;
	}

	.json__toolbar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
	}

	.json__actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}

	.json__meta {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--space-2);
		padding: 5px 8px;
		background: var(--ti-ink);
		color: var(--ti-sky-light);
		font-size: 0.5rem;
		letter-spacing: 0.05em;
		box-shadow: inset 0 0 0 2px var(--ti-navy);
	}

	.json__filename {
		color: var(--ti-yellow);
		text-transform: uppercase;
	}

	.json__scroll {
		max-height: 540px;
		overflow: auto;
		background: var(--ti-ink);
		box-shadow:
			inset 0 0 0 3px var(--ti-navy),
			4px 4px 0 0 var(--ti-shadow);
	}

	.json__line {
		display: grid;
		grid-template-columns: 4ch minmax(0, 1fr);
		min-height: 1.5em;
		line-height: 1.5;
	}

	.json__line:hover {
		background: rgb(29 99 220 / 0.16);
	}

	.json__num {
		padding-right: 6px;
		text-align: right;
		font-family: var(--font-mono);
		font-size: 0.625rem;
		color: rgb(155 216 255 / 0.45);
		background: rgb(7 27 63 / 0.6);
		border-right: 2px solid var(--ti-navy);
		user-select: none;
	}

	.json__code {
		padding: 0 8px;
		font-family: var(--font-mono);
		font-size: 0.625rem;
		white-space: pre;
		color: var(--ti-surface);
	}

	.tok--key {
		color: var(--ti-yellow);
	}

	.tok--string {
		color: var(--ti-sky-light);
	}

	.tok--number {
		color: var(--ti-orange);
	}

	.tok--literal {
		color: var(--ti-sky);
	}

	.tok--punct {
		color: var(--ti-ink-soft);
	}

	.tok--plain {
		color: var(--ti-surface);
	}

	.json__toasts {
		position: fixed;
		right: var(--space-4);
		bottom: var(--space-4);
		z-index: 200;
		display: grid;
		gap: var(--space-2);
		width: min(360px, calc(100vw - 32px));
		pointer-events: none;
	}

	.json__toasts :global(.pixel-toast) {
		pointer-events: auto;
	}

	@media (max-width: 520px) {
		.json__scroll {
			max-height: 420px;
		}

		.json__toasts {
			right: var(--space-3);
			bottom: var(--space-3);
		}
	}
</style>
