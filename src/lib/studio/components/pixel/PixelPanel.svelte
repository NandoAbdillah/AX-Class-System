<script lang="ts">
	import type { Snippet } from 'svelte';

	interface Props {
		title?: string;
		subtitle?: string;
		label?: string;
		variant?: 'default' | 'raised' | 'inset';
		class?: string;
		actions?: Snippet;
		footer?: Snippet;
		children?: Snippet;
	}

	let {
		title,
		subtitle,
		label,
		variant = 'default',
		class: className = '',
		actions,
		footer,
		children
	}: Props = $props();
</script>

<section class="pixel-panel pixel-panel--{variant} {className}" aria-label={label}>
	{#if title || subtitle || actions}
		<header class="pixel-panel__head">
			<div class="pixel-panel__heading">
				{#if title}<h2 class="pixel-panel__title font-ui">{title}</h2>{/if}
				{#if subtitle}<p class="pixel-panel__subtitle">{subtitle}</p>{/if}
			</div>
			{#if actions}
				<div class="pixel-panel__actions">{@render actions()}</div>
			{/if}
		</header>
	{/if}

	<div class="pixel-panel__body">
		{@render children?.()}
	</div>

	{#if footer}
		<footer class="pixel-panel__footer">{@render footer()}</footer>
	{/if}
</section>

<style>
	.pixel-panel__head {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: var(--space-3);
		margin-bottom: var(--space-3);
		padding-bottom: var(--space-2);
		border-bottom: 3px solid var(--ti-surface-alt);
	}

	.pixel-panel__heading {
		display: grid;
		gap: 4px;
		min-width: 0;
	}

	.pixel-panel__title {
		margin: 0;
		font-size: 0.8125rem;
		color: var(--ti-navy);
		text-transform: uppercase;
	}

	.pixel-panel__subtitle {
		margin: 0;
		font-size: 0.75rem;
		color: var(--ti-ink-muted);
	}

	.pixel-panel__actions {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		flex-shrink: 0;
	}

	.pixel-panel__body {
		min-width: 0;
	}

	.pixel-panel__footer {
		margin-top: var(--space-3);
		padding-top: var(--space-2);
		border-top: 3px solid var(--ti-surface-alt);
	}
</style>
