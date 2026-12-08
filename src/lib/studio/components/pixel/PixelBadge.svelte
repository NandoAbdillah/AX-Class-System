<script lang="ts">
	import type { Snippet } from 'svelte';

	interface Props {
		tone?: 'neutral' | 'info' | 'success' | 'warning' | 'danger';
		class?: string;
		children?: Snippet;
	}

	let { tone = 'neutral', class: className = '', children }: Props = $props();
</script>

<span class="pixel-badge pixel-badge--{tone} {className}">
	{@render children?.()}
</span>
