<script lang="ts">
	import {
		ACCESSORY_ITEMS,
		EXPRESSION_ITEMS,
		GLASSES_ITEMS,
		HAIR_ITEMS,
		OUTFIT_ITEMS,
		PROP_ITEMS,
		type CatalogItem
	} from '../../data/avatarCatalog';
	import { studio } from '../../stores/studio.svelte.ts';
	import PixelBadge from '../pixel/PixelBadge.svelte';
	import PixelButton from '../pixel/PixelButton.svelte';
	import PixelIcon from '../pixel/PixelIcon.svelte';
	import PixelToast, { dismissToast, pushToast, toasts } from '../pixel/PixelToast.svelte';
	import AvatarControlDeck from './AvatarControlDeck.svelte';
	import AvatarStage from './AvatarStage.svelte';
	import { exportAvatarJson, exportAvatarPng } from './exporters';
	import PresetManager from './PresetManager.svelte';

	let exporting = $state(false);

	function labelOf<T extends string>(items: CatalogItem<T>[], id: T): string {
		return items.find((item) => item.id === id)?.label ?? id;
	}

	const chips = $derived([
		{ key: 'gender', text: studio.avatar.gender.toUpperCase(), tone: 'info' as const },
		{ key: 'outfit', text: labelOf(OUTFIT_ITEMS, studio.avatar.outfit), tone: 'success' as const },
		{ key: 'face', text: labelOf(EXPRESSION_ITEMS, studio.avatar.expression), tone: 'neutral' as const },
		{ key: 'hair', text: labelOf(HAIR_ITEMS, studio.avatar.hairStyle), tone: 'warning' as const },
		{ key: 'angle', text: studio.avatar.viewAngle.toUpperCase(), tone: 'neutral' as const },
		{ key: 'zoom', text: `${Math.round(studio.avatar.zoom * 100)}%`, tone: 'neutral' as const }
	]);

	const extraChips = $derived([
		studio.avatar.glasses !== 'none' ? labelOf(GLASSES_ITEMS, studio.avatar.glasses) : null,
		studio.avatar.accessory !== 'none' ? labelOf(ACCESSORY_ITEMS, studio.avatar.accessory) : null,
		studio.avatar.prop !== 'none' ? labelOf(PROP_ITEMS, studio.avatar.prop) : null
	].filter((value): value is string => value !== null));

	async function handlePngExport(): Promise<void> {
		if (exporting) return;
		exporting = true;
		try {
			await exportAvatarPng(studio.avatar);
			pushToast('PNG exported at 1024×1536.', 'success');
		} catch (error) {
			console.error('A10 Studio: PNG export failed', error);
			pushToast(error instanceof Error ? error.message : 'PNG export failed.', 'error');
		} finally {
			exporting = false;
		}
	}

	function handleJsonExport(): void {
		try {
			exportAvatarJson(studio.avatar);
			pushToast('avatar_config.json exported.', 'success');
		} catch (error) {
			console.error('A10 Studio: JSON export failed', error);
			pushToast(error instanceof Error ? error.message : 'JSON export failed.', 'error');
		}
	}
</script>

<section class="avatar-studio" aria-label="Avatar Studio">
	<header class="avatar-studio__header">
		<div class="avatar-studio__heading">
			<h1 class="avatar-studio__title font-display">Character Studio</h1>
			<p class="avatar-studio__copy font-body">
				Rakit karakter mahasiswa Teknik Informatika UNESA dengan tampilan chibi yang bersih:
				pilih almamater, PDH, ekspresi wajah, kacamata, lanyard, dan properti lalu ekspor
				ke JSON atau PNG resolusi tinggi.
			</p>
		</div>
		<div class="avatar-studio__chips" aria-label="Current configuration">
			{#each chips as chip (chip.key)}
				<PixelBadge tone={chip.tone}>{chip.text}</PixelBadge>
			{/each}
			{#each extraChips as chip (chip)}
				<PixelBadge>{chip}</PixelBadge>
			{/each}
			<span class="avatar-studio__hair font-mono">
				<span class="avatar-studio__hair-chip" style:--hair={studio.avatar.hairColor}></span>
				{studio.avatar.hairColor}
			</span>
		</div>
	</header>

	<div class="avatar-studio__grid">
		<div class="avatar-studio__stage pixel-panel pixel-panel--inset">
			<AvatarStage />
		</div>

		<AvatarControlDeck />
	</div>

	<div class="avatar-studio__lower">
		<PresetManager />

		<section class="export pixel-panel pixel-panel--inset" aria-label="Export avatar">
			<header class="export__head">
				<h2 class="export__title font-ui">EXPORT</h2>
				<span class="export__hint font-mono">STAGE 512×768 · PNG 2×</span>
			</header>
			<div class="export__actions">
				<PixelButton onclick={handleJsonExport}>
					<PixelIcon name="json" size={14} />
					JSON
				</PixelButton>
				<PixelButton variant="primary" onclick={handlePngExport} disabled={exporting}>
					<PixelIcon name="download" size={14} />
					{exporting ? 'Rendering…' : 'PNG'}
				</PixelButton>
			</div>
			<p class="export__note font-mono">
				JSON menyimpan config + layer hasil resolve. PNG transparan 1024×1536.
			</p>
		</section>
	</div>

	{#if $toasts.length > 0}
		<div class="toast-stack" aria-live="polite">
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
	.avatar-studio {
		display: grid;
		gap: var(--space-4);
		min-width: 0;
	}

	.avatar-studio__header {
		display: grid;
		gap: var(--space-3);
		padding: var(--space-4);
		border: 2px solid var(--ti-navy);
		border-radius: var(--radius-lg);
		background: var(--ti-surface);
		box-shadow: 0 4px 0 0 var(--ti-shadow);
	}

	.avatar-studio__heading {
		display: grid;
		gap: var(--space-1);
		min-width: 0;
	}

	.avatar-studio__title {
		margin: 0;
		font-size: clamp(1.2rem, 2.6vw, 1.55rem);
		color: var(--ti-navy);
	}

	.avatar-studio__copy {
		max-width: 72ch;
		margin: 0;
		font-size: 0.875rem;
		line-height: 1.55;
		color: var(--ti-ink-muted);
	}

	.avatar-studio__chips {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
		min-width: 0;
	}

	.avatar-studio__hair {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		font-size: 0.5625rem;
		letter-spacing: 0.04em;
		color: var(--ti-ink-soft);
	}

	.avatar-studio__hair-chip {
		width: 14px;
		height: 14px;
		background: var(--hair);
		box-shadow: 0 0 0 2px var(--ti-navy);
	}

	.avatar-studio__grid {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(320px, 480px);
		gap: var(--space-4);
		align-items: start;
	}

	.avatar-studio__stage {
		display: grid;
		place-items: center;
		padding: var(--space-3);
	}

	.avatar-studio__lower {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(220px, 280px);
		gap: var(--space-4);
		align-items: start;
	}

	.export {
		display: grid;
		gap: var(--space-2);
		padding: var(--space-3);
	}

	.export__head {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--space-2);
		padding-bottom: var(--space-2);
		border-bottom: 3px solid var(--ti-surface-sunken);
	}

	.export__title {
		margin: 0;
		font-size: 0.6875rem;
		color: var(--ti-navy);
	}

	.export__hint {
		font-size: 0.5rem;
		letter-spacing: 0.06em;
		color: var(--ti-ink-soft);
	}

	.export__actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}

	.export__note {
		margin: 0;
		font-size: 0.5625rem;
		line-height: 1.5;
		color: var(--ti-ink-soft);
	}

	.toast-stack {
		position: fixed;
		right: var(--space-4);
		bottom: var(--space-4);
		z-index: 200;
		display: grid;
		gap: var(--space-2);
		width: min(360px, calc(100vw - 32px));
		pointer-events: none;
	}

	.toast-stack :global(.pixel-toast) {
		pointer-events: auto;
	}

	@media (max-width: 980px) {
		.avatar-studio__grid,
		.avatar-studio__lower {
			grid-template-columns: minmax(0, 1fr);
		}
	}

	@media (max-width: 520px) {
		.avatar-studio {
			gap: var(--space-3);
		}

		.avatar-studio__header {
			padding: var(--space-3);
		}

		.avatar-studio__stage {
			padding: var(--space-2);
		}

		.toast-stack {
			right: var(--space-3);
			bottom: var(--space-3);
		}
	}
</style>
