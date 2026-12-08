<script lang="ts">
	import type { AssetTag } from '../../types';
	import PixelBadge from '../pixel/PixelBadge.svelte';
	import PixelIcon from '../pixel/PixelIcon.svelte';

	export interface InventoryItem {
		id: string;
		label: string;
		description?: string;
		tags: AssetTag[];
		/** Real PNG path or generated overlay data URL; empty renders a "none" tile. */
		thumb?: string | null;
		thumbKind?: 'image' | 'overlay';
	}

	interface Props {
		items: InventoryItem[];
		selectedId: string;
		label: string;
		columns?: number;
		onselect: (id: string) => void;
	}

	let { items, selectedId, label, columns = 3, onselect }: Props = $props();

	const TAG_TONE: Record<AssetTag, 'info' | 'success' | 'neutral' | 'warning'> = {
		OFFICIAL: 'info',
		PDH: 'success',
		CASUAL: 'neutral',
		MODULAR: 'warning'
	};
</script>

<div class="inventory" role="group" aria-label={label} style:--cols={columns}>
	{#each items as item (item.id)}
		<button
			type="button"
			class="inventory__item"
			class:is-selected={item.id === selectedId}
			aria-pressed={item.id === selectedId}
			title={item.description}
			onclick={() => onselect(item.id)}
		>
			<span class="inventory__thumb" class:is-hd={item.thumbKind === 'image'}>
				{#if item.thumb}
					<img src={item.thumb} alt="" loading="lazy" decoding="async" draggable="false" />
				{:else}
					<span class="inventory__none" aria-hidden="true">
						<PixelIcon name="cross" size={18} />
					</span>
				{/if}
				{#if item.id === selectedId}
					<span class="inventory__check" aria-hidden="true">
						<PixelIcon name="check" size={10} />
					</span>
				{/if}
			</span>

			<span class="inventory__label font-ui">{item.label}</span>

			{#if item.tags.length > 0}
				<span class="inventory__tags">
					{#each item.tags as tag (tag)}
						<PixelBadge tone={TAG_TONE[tag]}>{tag}</PixelBadge>
					{/each}
				</span>
			{/if}
		</button>
	{/each}
</div>

<style>
	.inventory {
		display: grid;
		grid-template-columns: repeat(var(--cols, 3), minmax(0, 1fr));
		gap: var(--space-2);
		min-width: 0;
	}

	.inventory__item {
		display: grid;
		grid-template-rows: auto auto 1fr;
		justify-items: start;
		gap: 6px;
		min-width: 0;
		padding: 8px;
		border: 2px solid var(--ti-navy);
		border-radius: var(--radius-md);
		background: var(--ti-surface);
		color: var(--ti-ink);
		text-align: left;
		cursor: pointer;
		box-shadow: 0 3px 0 0 var(--ti-shadow);
		transition:
			transform 130ms cubic-bezier(0.22, 1, 0.36, 1),
			background-color 130ms ease;
	}

	.inventory__item:hover {
		background: var(--ti-surface-alt);
		transform: translateY(-2px);
	}

	.inventory__item.is-selected {
		background: var(--ti-yellow-soft);
		border-color: var(--ti-orange-deep);
		box-shadow: inset 0 -3px 0 0 var(--ti-gold);
		transform: translateY(1px);
	}

	.inventory__thumb {
		position: relative;
		display: grid;
		place-items: center;
		width: 100%;
		aspect-ratio: 1;
		border: 1.5px solid rgb(11 45 107 / 0.25);
		border-radius: var(--radius-sm);
		background: var(--ti-surface-alt);
		overflow: hidden;
	}

	.inventory__thumb img {
		width: 100%;
		height: 100%;
		object-fit: contain;
		image-rendering: auto;
	}

	.inventory__none {
		display: grid;
		place-items: center;
		width: 100%;
		height: 100%;
		color: var(--ti-ink-soft);
		background: var(--ti-surface);
	}

	.inventory__check {
		position: absolute;
		right: 4px;
		bottom: 4px;
		display: grid;
		place-items: center;
		width: 18px;
		height: 18px;
		border: 1.5px solid var(--ti-navy);
		border-radius: 50%;
		background: var(--ti-yellow);
		color: var(--ti-ink);
	}

	.inventory__label {
		font-size: 0.74rem;
		line-height: 1.25;
		overflow-wrap: anywhere;
	}

	.inventory__tags {
		display: flex;
		flex-wrap: wrap;
		gap: 4px;
	}

	.inventory__tags :global(.pixel-badge) {
		font-size: 0.58rem;
		padding: 2px 6px;
	}
</style>
