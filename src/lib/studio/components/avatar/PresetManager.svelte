<script lang="ts">
	import { onMount } from 'svelte';
	import type { AvatarPreset } from '../../types';
	import { studio } from '../../stores/studio.svelte.ts';
	import { pushToast } from '../pixel/PixelToast.svelte';
	import PixelButton from '../pixel/PixelButton.svelte';
	import PixelModal from '../pixel/PixelModal.svelte';

	const SLOT_COUNT = 6;
	const STORAGE_KEY = 'a10-studio:presets:v1';
	const NAME_MAX = 24;

	let slots = $state<(AvatarPreset | null)[]>(Array.from({ length: SLOT_COUNT }, () => null));
	let pendingDelete = $state<number | null>(null);

	const pendingName = $derived(pendingDelete === null ? '' : (slots[pendingDelete]?.name ?? 'preset'));

	function isBrowser(): boolean {
		return typeof window !== 'undefined' && typeof localStorage !== 'undefined';
	}

	function isPreset(value: unknown): value is AvatarPreset {
		if (!value || typeof value !== 'object') return false;
		const preset = value as Partial<AvatarPreset>;
		return (
			typeof preset.id === 'string' &&
			typeof preset.name === 'string' &&
			typeof preset.createdAt === 'number' &&
			Number.isFinite(preset.createdAt) &&
			!!preset.config &&
			typeof preset.config === 'object'
		);
	}

	function normalizeSlot(value: unknown): AvatarPreset | null {
		return isPreset(value) ? value : null;
	}

	onMount(() => {
		if (!isBrowser()) return;
		try {
			const raw = localStorage.getItem(STORAGE_KEY);
			if (!raw) return;
			const parsed = JSON.parse(raw) as unknown;
			if (!Array.isArray(parsed)) return;
			slots = Array.from({ length: SLOT_COUNT }, (_, index) => normalizeSlot(parsed[index]));
		} catch (error) {
			console.warn('A10 Studio: could not read presets', error);
			pushToast('Preset storage could not be read.', 'warn');
		}
	});

	function persist(next: (AvatarPreset | null)[]): void {
		slots = next;
		if (!isBrowser()) return;
		try {
			localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
		} catch (error) {
			console.warn('A10 Studio: could not persist presets', error);
			pushToast('Could not write presets to localStorage.', 'error');
		}
	}

	function saveSlot(index: number): void {
		const existing = slots[index];
		const preset: AvatarPreset = {
			id: existing?.id ?? `preset-${index + 1}-${Date.now()}`,
			name: existing?.name ?? `LOADOUT ${index + 1}`,
			config: { ...studio.avatar },
			createdAt: Date.now()
		};
		const next = slots.slice();
		next[index] = preset;
		persist(next);
		pushToast(`Slot ${index + 1} saved: ${preset.name}.`, 'success');
	}

	function loadSlot(index: number): void {
		const preset = slots[index];
		if (!preset) return;
		studio.equip({ ...preset.config });
		pushToast(`Loaded “${preset.name}”.`, 'info');
	}

	function renameSlot(index: number, value: string): void {
		const preset = slots[index];
		const name = value.trim().slice(0, NAME_MAX);
		if (!preset || !name || name === preset.name) return;
		const next = slots.slice();
		next[index] = { ...preset, name };
		persist(next);
	}

	function requestDelete(index: number): void {
		pendingDelete = index;
	}

	function cancelDelete(): void {
		pendingDelete = null;
	}

	function confirmDelete(): void {
		if (pendingDelete === null) return;
		const index = pendingDelete;
		const name = slots[index]?.name ?? 'preset';
		const next = slots.slice();
		next[index] = null;
		persist(next);
		pendingDelete = null;
		pushToast(`Deleted “${name}”.`, 'warn');
	}

	function handleNameKeydown(event: KeyboardEvent): void {
		if (event.key !== 'Enter') return;
		event.preventDefault();
		(event.currentTarget as HTMLInputElement).blur();
	}

	function formatStamp(timestamp: number): string {
		return new Intl.DateTimeFormat('en-GB', {
			day: '2-digit',
			month: 'short',
			hour: '2-digit',
			minute: '2-digit'
		}).format(new Date(timestamp));
	}
</script>

<section class="presets pixel-panel" aria-label="Saved presets">
	<header class="presets__head">
		<h2 class="presets__title font-ui">PRESET SLOTS</h2>
		<span class="presets__hint font-mono">LOCAL · {SLOT_COUNT} SLOTS</span>
	</header>

	<div class="presets__grid">
		{#each slots as preset, index (index)}
			<article class="preset" class:is-empty={!preset}>
				<header class="preset__head">
					<span class="preset__slot font-display">{String(index + 1).padStart(2, '0')}</span>
					{#if preset}
						<span class="preset__stamp font-mono">{formatStamp(preset.createdAt)}</span>
					{:else}
						<span class="preset__stamp font-mono">EMPTY</span>
					{/if}
				</header>

				{#if preset}
					<input
						class="preset__name font-ui"
						type="text"
						value={preset.name}
						maxlength={NAME_MAX}
						aria-label={`Slot ${index + 1} name`}
						onchange={(event) => {
							renameSlot(index, event.currentTarget.value);
							event.currentTarget.value = slots[index]?.name ?? '';
						}}
						onkeydown={handleNameKeydown}
					/>
					<p class="preset__meta font-mono">
						{preset.config.outfit} · {preset.config.expression} · {preset.config.hairStyle}
					</p>
					<div class="preset__actions">
						<PixelButton size="sm" variant="primary" onclick={() => loadSlot(index)}>Load</PixelButton>
						<PixelButton size="sm" onclick={() => saveSlot(index)}>Save</PixelButton>
						<PixelButton size="sm" variant="danger" onclick={() => requestDelete(index)}>Del</PixelButton>
					</div>
				{:else}
					<p class="preset__empty font-mono">NO DATA</p>
					<div class="preset__actions">
						<PixelButton size="sm" variant="accent" onclick={() => saveSlot(index)}>Save here</PixelButton>
					</div>
				{/if}
			</article>
		{/each}
	</div>
</section>

<PixelModal open={pendingDelete !== null} title="DELETE PRESET" onclose={cancelDelete}>
	<p class="presets__confirm">
		Delete “{pendingName}”? The slot will be cleared permanently.
	</p>
	{#snippet footer()}
		<PixelButton size="sm" onclick={cancelDelete}>Cancel</PixelButton>
		<PixelButton size="sm" variant="danger" onclick={confirmDelete}>Delete</PixelButton>
	{/snippet}
</PixelModal>

<style>
	.presets {
		padding: var(--space-3);
	}

	.presets__head {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--space-2);
		margin-bottom: var(--space-3);
		padding-bottom: var(--space-2);
		border-bottom: 3px solid var(--ti-surface-alt);
	}

	.presets__title {
		margin: 0;
		font-size: 0.75rem;
		color: var(--ti-navy);
	}

	.presets__hint {
		font-size: 0.5rem;
		letter-spacing: 0.08em;
		color: var(--ti-ink-soft);
	}

	.presets__grid {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: var(--space-2);
	}

	.preset {
		display: grid;
		align-content: start;
		gap: 8px;
		min-width: 0;
		padding: var(--space-3);
		border: 2px solid var(--ti-navy);
		border-radius: var(--radius-md);
		background: var(--ti-surface-alt);
	}

	.preset.is-empty {
		border-style: dashed;
		border-color: rgb(11 45 107 / 0.32);
		background: var(--ti-surface);
	}

	.preset__head {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 4px;
		min-width: 0;
	}

	.preset__slot {
		font-size: 0.72rem;
		color: var(--ti-orange-deep);
	}

	.preset__stamp {
		font-size: 0.65rem;
		color: var(--ti-ink-soft);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.preset__name {
		width: 100%;
		min-width: 0;
		padding: 5px 8px;
		border: 1.5px solid var(--ti-navy);
		border-radius: var(--radius-sm);
		background: var(--ti-surface);
		color: var(--ti-ink);
		font-size: 0.75rem;
	}

	.preset__meta {
		margin: 0;
		font-size: 0.65rem;
		line-height: 1.4;
		color: var(--ti-ink-muted);
		overflow-wrap: anywhere;
	}

	.preset__empty {
		margin: 0;
		padding: var(--space-2) 0;
		font-size: 0.625rem;
		color: var(--ti-ink-soft);
		text-align: center;
	}

	.preset__actions {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
	}

	.presets__confirm {
		margin: 0;
		font-size: 0.8125rem;
		line-height: 1.5;
	}

	@media (max-width: 720px) {
		.presets__grid {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}

	@media (max-width: 420px) {
		.presets__grid {
			grid-template-columns: minmax(0, 1fr);
		}
	}
</style>
