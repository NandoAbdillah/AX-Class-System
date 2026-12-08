<script lang="ts" generics="T extends string">
	import { tick } from 'svelte';
	import type { IconName } from './icons';
	import PixelIcon from './PixelIcon.svelte';

	interface Tab<T extends string> {
		id: T;
		label: string;
		icon?: IconName;
	}

	interface Props {
		tabs: Tab<T>[];
		value: T;
		label?: string;
		onchange?: (id: T) => void;
	}

	let { tabs, value, label, onchange }: Props = $props();

	let activeIndex = $derived(tabs.findIndex((tab) => tab.id === value));

	async function handleKeydown(event: KeyboardEvent): Promise<void> {
		const count = tabs.length;
		if (count === 0) return;

		const current = activeIndex >= 0 ? activeIndex : 0;
		let next = current;

		if (event.key === 'ArrowRight') next = (current + 1) % count;
		else if (event.key === 'ArrowLeft') next = (current - 1 + count) % count;
		else if (event.key === 'Home') next = 0;
		else if (event.key === 'End') next = count - 1;
		else return;

		event.preventDefault();
		const list = event.currentTarget as HTMLElement;
		onchange?.(tabs[next].id);
		await tick();
		list.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus();
	}

	function select(id: T): void {
		onchange?.(id);
	}
</script>

<div
	class="pixel-tabs"
	role="tablist"
	aria-label={label}
	aria-orientation="horizontal"
	tabindex="-1"
	onkeydown={handleKeydown}
>
	{#each tabs as tab, index (tab.id)}
		<button
			type="button"
			role="tab"
			class="pixel-tabs__tab font-ui"
			aria-selected={tab.id === value}
			tabindex={tab.id === value || (activeIndex < 0 && index === 0) ? 0 : -1}
			onclick={() => select(tab.id)}
		>
			{#if tab.icon}
				<PixelIcon name={tab.icon} size={14} />
			{/if}
			<span>{tab.label}</span>
		</button>
	{/each}
</div>

<style>
	.pixel-tabs {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 6px;
		min-width: 0;
	}

	.pixel-tabs__tab {
		display: inline-flex;
		flex: 0 0 auto;
		align-items: center;
		gap: 6px;
		padding: 7px 12px;
		border: 2px solid var(--ti-navy);
		border-radius: var(--radius-sm);
		background: var(--ti-surface);
		color: var(--ti-ink);
		font-size: 0.72rem;
		font-weight: 700;
		line-height: 1.1;
		letter-spacing: 0.02em;
		white-space: nowrap;
		cursor: pointer;
		box-shadow:
			inset 0 -2px 0 0 var(--ti-surface-sunken),
			0 2px 0 0 var(--ti-shadow);
		transition:
			transform 130ms cubic-bezier(0.22, 1, 0.36, 1),
			background-color 130ms ease,
			box-shadow 130ms ease;
	}

	.pixel-tabs__tab:hover {
		background: var(--ti-surface-alt);
		transform: translateY(-1px);
	}

	.pixel-tabs__tab[aria-selected='true'] {
		background: var(--ti-yellow);
		color: var(--ti-navy-deep);
		box-shadow: inset 0 -2px 0 0 var(--ti-gold);
		transform: translateY(1px);
	}
</style>
