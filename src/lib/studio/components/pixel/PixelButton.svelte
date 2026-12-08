<script lang="ts">
	import type { Snippet } from 'svelte';

	interface Props {
		variant?: 'default' | 'primary' | 'accent' | 'ghost' | 'danger';
		size?: 'sm' | 'md' | 'lg';
		type?: 'button' | 'submit' | 'reset';
		disabled?: boolean;
		pressed?: boolean;
		ariaLabel?: string;
		title?: string;
		onclick?: (event: MouseEvent) => void;
		children?: Snippet;
	}

	let {
		variant = 'default',
		size = 'md',
		type = 'button',
		disabled = false,
		pressed,
		ariaLabel,
		title,
		onclick,
		children
	}: Props = $props();
</script>

<button
	{type}
	class="pixel-btn pixel-btn--{variant} pixel-btn--{size}"
	class:pixel-btn--pressed={pressed}
	{disabled}
	aria-label={ariaLabel}
	aria-pressed={pressed}
	{title}
	{onclick}
>
	{@render children?.()}
</button>
