<script lang="ts">
	import { ICONS, type IconName, type IconRect } from './icons';

	interface Props {
		name: IconName;
		size?: number;
		title?: string;
		class?: string;
	}

	let { name, size = 16, title, class: className = '' }: Props = $props();

	let rects: readonly IconRect[] = $derived(ICONS[name]);
</script>

<svg
	class="pixel-icon {className}"
	width={size}
	height={size}
	viewBox="0 0 16 16"
	fill="currentColor"
	shape-rendering="crispEdges"
	xmlns="http://www.w3.org/2000/svg"
	role={title ? 'img' : 'presentation'}
	aria-hidden={title ? undefined : 'true'}
>
	{#if title}<title>{title}</title>{/if}
	{#each rects as [x, y, w, h], i (i)}
		<rect {x} {y} width={w} height={h} />
	{/each}
</svg>

<style>
	.pixel-icon {
		display: inline-block;
		vertical-align: middle;
		flex-shrink: 0;
	}
</style>
