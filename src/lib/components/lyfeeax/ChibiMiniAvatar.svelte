<script lang="ts">
	import { STAGE_SIZE } from '#lib/studio/data/avatarCatalog.ts';
	import { AVATAR_THUMB_MAP } from '#lib/studio/data/avatarThumbMap.ts';
	import { layerClipPath, placementFor, resolveLayers } from '#lib/studio/components/avatar/avatarLayers.ts';
	import { DEFAULT_AVATAR } from '#lib/studio/stores/studio.svelte.ts';
	import type { AvatarConfig } from '#lib/studio/types.ts';

	interface Props {
		config?: Partial<AvatarConfig> | Record<string, unknown> | null;
		size?: number;
		cropBust?: boolean;
		eager?: boolean;
		label?: string;
	}

	let { config = null, size = 44, cropBust = true, eager = false, label = '' }: Props = $props();

	const merged = $derived<AvatarConfig>({
		...DEFAULT_AVATAR,
		...(config && typeof config === 'object' ? (config as Partial<AvatarConfig>) : {}),
		viewAngle:
			cropBust
				? 'front'
				: ((config as Partial<AvatarConfig> | null)?.viewAngle ?? DEFAULT_AVATAR.viewAngle)
	});

	const layers = $derived(resolveLayers(merged));
	const useThumb = $derived(size <= 112);
</script>

<span
	class="mini-avatar"
	class:is-bust={cropBust}
	style:--av-size="{size}px"
	role={label ? 'img' : undefined}
	aria-label={label || undefined}
	aria-hidden={label ? undefined : 'true'}
>
	<span class="mini-avatar__canvas">
		{#each layers as layer (layer.id)}
			{@const place = placementFor(layer, merged)}
			{@const resolvedSrc = useThumb ? (AVATAR_THUMB_MAP[layer.src] ?? layer.src) : layer.src}
			<img
				class="mini-avatar__layer"
				src={resolvedSrc}
				alt=""
				width="64"
				height="96"
				draggable="false"
				loading={eager ? 'eager' : 'lazy'}
				fetchpriority={eager ? 'high' : 'low'}
				decoding="async"
				style:left={`${(place.left / STAGE_SIZE.width) * 100}%`}
				style:top={`${(place.top / STAGE_SIZE.height) * 100}%`}
				style:width={`${(place.width / STAGE_SIZE.width) * 100}%`}
				style:height={`${(place.height / STAGE_SIZE.height) * 100}%`}
				style:clip-path={layerClipPath(place)}
				style:z-index={layer.z}
			/>
		{/each}
	</span>
</span>

<style>
	.mini-avatar {
		position: relative;
		display: inline-block;
		width: var(--av-size, 44px);
		height: var(--av-size, 44px);
		border-radius: var(--radius-sm);
		background-color: var(--bg-sunken);
		border: 1px solid var(--border-subtle);
		overflow: hidden;
		flex-shrink: 0;
		contain: layout style paint;
	}

	.mini-avatar:not(.is-bust) {
		height: calc(var(--av-size, 44px) * 1.5);
		background: transparent;
		border: 0;
		border-radius: 0;
	}

	.mini-avatar__canvas {
		position: absolute;
		left: 0;
		top: 0;
		width: 100%;
		aspect-ratio: 512 / 768;
	}

	.mini-avatar.is-bust .mini-avatar__canvas {
		width: 124%;
		left: -12%;
		top: -4%;
	}

	.mini-avatar__layer {
		position: absolute;
		display: block;
		max-width: none;
		pointer-events: none;
		user-select: none;
	}
</style>
