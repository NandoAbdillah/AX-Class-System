<script lang="ts">
	export type AxIconName =
		| 'home'
		| 'cube-map'
		| 'calendar-check'
		| 'building-key'
		| 'shield-grid'
		| 'accessibility'
		| 'compass'
		| 'sun'
		| 'moon'
		| 'user-edit'
		| 'lock-key'
		| 'trash'
		| 'logout'
		| 'arrow-left'
		| 'users'
		| 'layers'
		| 'graduation'
		| 'clipboard-check'
		| 'receipt'
		| 'wrench'
		| 'clock'
		| 'spark-check'
		| 'volume-wave'
		| 'eye-contrast'
		| 'hand-target'
		| 'text-lines'
		| 'pause-motion'
		| 'focus-frame'
		| 'palette'
		| 'wheelchair'
		| 'reset'
		| 'qr'
		| 'message'
		| 'trophy'
		| 'star'
		| 'sliders'
		| 'mail'
		| 'key-shield'
		| 'user-plus'
		| 'login'
		| 'panel-toggle';

	interface Props {
		name: AxIconName;
		size?: number;
		class?: string;
	}

	let { name, size = 16, class: className = '' }: Props = $props();
</script>

<svg
	class={`ax-icon ${className}`.trim()}
	width={size}
	height={size}
	viewBox="0 0 24 24"
	fill="none"
	stroke="currentColor"
	stroke-width="1.75"
	stroke-linecap="round"
	stroke-linejoin="round"
	aria-hidden="true"
>
	{#if name === 'home'}
		<path d="M4 10.5L12 3.5l8 7V19a1.5 1.5 0 0 1-1.5 1.5H5.5A1.5 1.5 0 0 1 4 19v-8.5Z" class="ax-tone" />
		<path d="M4 10.5L12 3.5l8 7V19a1.5 1.5 0 0 1-1.5 1.5H5.5A1.5 1.5 0 0 1 4 19v-8.5Z" />
		<path d="M9.5 20.5v-6.5h5v6.5" />
	{:else if name === 'cube-map'}
		<polygon points="12 2.8 20 7.3 20 16.7 12 21.2 4 16.7 4 7.3" class="ax-tone" />
		<polygon points="12 2.8 20 7.3 20 16.7 12 21.2 4 16.7 4 7.3" />
		<path d="M4 7.3L12 12l8-4.7M12 12v9.2" />
		<circle cx="12" cy="12" r="1.3" fill="currentColor" stroke="none" />
	{:else if name === 'calendar-check'}
		<rect x="3.5" y="4.5" width="17" height="16" rx="2.5" class="ax-tone" />
		<rect x="3.5" y="4.5" width="17" height="16" rx="2.5" />
		<path d="M8 2.8v3.4M16 2.8v3.4M3.5 9.5h17" />
		<path d="m8.8 14.8 2.1 2.1 4.3-4.3" />
	{:else if name === 'building-key'}
		<path d="M4.5 20.5V5.5L11 3l6.5 2.5v15" class="ax-tone" />
		<path d="M3 20.5h18M4.5 20.5V5.5L11 3l6.5 2.5v15" />
		<path d="M8.5 8.5h2M8.5 12h2M12.5 8.5h2M12.5 12h2M9.5 20.5v-4.5h3v4.5" />
	{:else if name === 'shield-grid'}
		<path d="M12 3l7.5 3v5.5c0 4.8-3.2 8.2-7.5 9.5-4.3-1.3-7.5-4.7-7.5-9.5V6L12 3Z" class="ax-tone" />
		<path d="M12 3l7.5 3v5.5c0 4.8-3.2 8.2-7.5 9.5-4.3-1.3-7.5-4.7-7.5-9.5V6L12 3Z" />
		<path d="M9.2 12.2l2 2 4-4" />
	{:else if name === 'accessibility'}
		<circle cx="12" cy="12" r="9.2" class="ax-tone" />
		<circle cx="12" cy="12" r="9.2" />
		<circle cx="12" cy="7.2" r="1.3" fill="currentColor" stroke="none" />
		<path d="M7.5 10.6h9M12 10.6v4.1l-2.3 3.7M12 14.7l2.3 3.7" />
	{:else if name === 'compass'}
		<circle cx="12" cy="12" r="9.2" class="ax-tone" />
		<circle cx="12" cy="12" r="9.2" />
		<polygon points="15.8 8.2 13.5 13.5 8.2 15.8 10.5 10.5" class="ax-tone" />
		<polygon points="15.8 8.2 13.5 13.5 8.2 15.8 10.5 10.5" />
	{:else if name === 'sun'}
		<circle cx="12" cy="12" r="4.2" class="ax-tone" />
		<circle cx="12" cy="12" r="4.2" />
		<path d="M12 2.8v2.1M12 19.1v2.1M2.8 12h2.1M19.1 12h2.1M5.5 5.5l1.5 1.5M17 17l1.5 1.5M18.5 5.5L17 7M7 17l-1.5 1.5" />
	{:else if name === 'moon'}
		<path d="M19.2 14.2A7.5 7.5 0 0 1 9.8 4.8a7.5 7.5 0 1 0 9.4 9.4Z" class="ax-tone" />
		<path d="M19.2 14.2A7.5 7.5 0 0 1 9.8 4.8a7.5 7.5 0 1 0 9.4 9.4Z" />
	{:else if name === 'user-edit'}
		<circle cx="10" cy="7.5" r="3.5" class="ax-tone" />
		<circle cx="10" cy="7.5" r="3.5" />
		<path d="M3.8 19.5c.6-3.3 3.2-5 6.2-5 1.2 0 2.3.3 3.2.8" />
		<path d="M14.5 19.5l4.8-4.8 1.5 1.5-4.8 4.8H14.5v-1.5Z" class="ax-tone" />
		<path d="M14.5 19.5l4.8-4.8 1.5 1.5-4.8 4.8H14.5v-1.5Z" />
	{:else if name === 'lock-key'}
		<rect x="4.5" y="10.5" width="15" height="9.5" rx="2.5" class="ax-tone" />
		<rect x="4.5" y="10.5" width="15" height="9.5" rx="2.5" />
		<path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" />
		<circle cx="12" cy="15.2" r="1.2" fill="currentColor" stroke="none" />
	{:else if name === 'trash'}
		<path d="M5.5 7h13l-1 13a1.5 1.5 0 0 1-1.5 1.4H8A1.5 1.5 0 0 1 6.5 20L5.5 7Z" class="ax-tone" />
		<path d="M4 7h16M9 7V4.5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1V7M5.5 7l1 13a1.5 1.5 0 0 0 1.5 1.4h8A1.5 1.5 0 0 0 17.5 20l1-13M10 11v6M14 11v6" />
	{:else if name === 'logout'}
		<rect x="4" y="4" width="6" height="16" rx="1.5" class="ax-tone" stroke="none" />
		<path d="M9.5 4H5.5A1.5 1.5 0 0 0 4 5.5v13A1.5 1.5 0 0 0 5.5 20h4" />
		<path d="M10 12h9.5m0 0-3.2-3.2M19.5 12l-3.2 3.2" />
	{:else if name === 'arrow-left'}
		<path d="M19 12H5m0 0 5-5m-5 5 5 5" />
	{:else if name === 'users'}
		<circle cx="9.2" cy="8.2" r="3.2" class="ax-tone" />
		<circle cx="9.2" cy="8.2" r="3.2" />
		<path d="M3.5 19.2c.6-3 3-4.6 5.7-4.6s5.1 1.6 5.7 4.6" />
		<path d="M15.8 6.4a2.7 2.7 0 0 1 0 5.2M17.2 14.9c1.9.5 3.3 1.9 3.7 4.3" />
	{:else if name === 'layers'}
		<polygon points="12 3.5 20.5 8 12 12.5 3.5 8" class="ax-tone" />
		<polygon points="12 3.5 20.5 8 12 12.5 3.5 8" />
		<path d="M3.5 12.2L12 16.7l8.5-4.5M3.5 16.2L12 20.7l8.5-4.5" />
	{:else if name === 'graduation'}
		<polygon points="12 4 21.5 8.8 12 13.6 2.5 8.8" class="ax-tone" />
		<polygon points="12 4 21.5 8.8 12 13.6 2.5 8.8" />
		<path d="M6.5 11.4v4.6c0 1.8 2.5 3.2 5.5 3.2s5.5-1.4 5.5-3.2v-4.6M20.5 9.5v5.5" />
	{:else if name === 'clipboard-check'}
		<rect x="5" y="4.5" width="14" height="16.5" rx="2" class="ax-tone" />
		<rect x="5" y="4.5" width="14" height="16.5" rx="2" />
		<path d="M9 4.5h6v-1a1.5 1.5 0 0 0-1.5-1.5h-3A1.5 1.5 0 0 0 9 3.5v1Z" />
		<path d="m9 13.5 2 2 4-4" />
	{:else if name === 'receipt'}
		<path d="M5.5 3.5h13v17l-2.2-1.4-2.1 1.4-2.2-1.4-2.2 1.4-2.1-1.4-2.2 1.4v-17Z" class="ax-tone" />
		<path d="M5.5 3.5h13v17l-2.2-1.4-2.1 1.4-2.2-1.4-2.2 1.4-2.1-1.4-2.2 1.4v-17Z" />
		<path d="M8.5 8.5h7M8.5 12h7M8.5 15.5h4.5" />
	{:else if name === 'wrench'}
		<path d="M14.7 6.3a4.2 4.2 0 0 0-5.4 5.4l-5 5a1.6 1.6 0 0 0 2.3 2.3l5-5a4.2 4.2 0 0 0 5.4-5.4l-2.3 2.3-2.3-2.3 2.3-2.3Z" class="ax-tone" />
		<path d="M14.7 6.3a4.2 4.2 0 0 0-5.4 5.4l-5 5a1.6 1.6 0 0 0 2.3 2.3l5-5a4.2 4.2 0 0 0 5.4-5.4l-2.3 2.3-2.3-2.3 2.3-2.3Z" />
	{:else if name === 'clock'}
		<circle cx="12" cy="12" r="8.8" class="ax-tone" />
		<circle cx="12" cy="12" r="8.8" />
		<path d="M12 7.5v4.8l3.2 1.8" />
	{:else if name === 'spark-check'}
		<path d="M12 3l2.2 4.8L19 10l-4.8 2.2L12 17l-2.2-4.8L5 10l4.8-2.2L12 3Z" class="ax-tone" />
		<path d="M12 3l2.2 4.8L19 10l-4.8 2.2L12 17l-2.2-4.8L5 10l4.8-2.2L12 3Z" />
		<path d="M18 16.5l1.2 1.2 2.3-2.3" />
	{:else if name === 'volume-wave'}
		<polygon points="4.5 9.5 8.8 9.5 13.5 5.5 13.5 18.5 8.8 14.5 4.5 14.5" class="ax-tone" />
		<polygon points="4.5 9.5 8.8 9.5 13.5 5.5 13.5 18.5 8.8 14.5 4.5 14.5" />
		<path d="M16.5 9a4.2 4.2 0 0 1 0 6M18.8 6.5a7.5 7.5 0 0 1 0 11" />
	{:else if name === 'eye-contrast'}
		<path d="M2.5 12s3.8-6 9.5-6 9.5 6 9.5 6-3.8 6-9.5 6-9.5-6-9.5-6Z" class="ax-tone" />
		<path d="M2.5 12s3.8-6 9.5-6 9.5 6 9.5 6-3.8 6-9.5 6-9.5-6-9.5-6Z" />
		<circle cx="12" cy="12" r="2.8" />
		<path d="M12 9.2v5.6" />
	{:else if name === 'hand-target'}
		<circle cx="12" cy="12" r="8.5" class="ax-tone" />
		<circle cx="12" cy="12" r="8.5" />
		<circle cx="12" cy="12" r="4.5" />
		<circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none" />
	{:else if name === 'text-lines'}
		<rect x="3.5" y="4.5" width="17" height="15" rx="2.5" class="ax-tone" />
		<path d="M7.5 8.5h9M12 8.5v7.5M7 16h10" />
	{:else if name === 'pause-motion'}
		<circle cx="12" cy="12" r="9" class="ax-tone" />
		<circle cx="12" cy="12" r="9" />
		<path d="M9.8 8.8v6.4M14.2 8.8v6.4" />
	{:else if name === 'focus-frame'}
		<rect x="7" y="7" width="10" height="10" rx="2" class="ax-tone" />
		<path d="M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8M20 16v2.5A1.5 1.5 0 0 1 18.5 20H16M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16" />
		<circle cx="12" cy="12" r="1.8" />
	{:else if name === 'palette'}
		<path d="M12 3.2a8.8 8.8 0 0 0 0 17.6 1.8 1.8 0 0 0 1.8-1.8c0-.5-.2-.9-.5-1.2-.3-.3-.5-.7-.5-1.2a1.8 1.8 0 0 1 1.8-1.8h2.1A4.3 4.3 0 0 0 21 10.5C21 6.3 17 3.2 12 3.2Z" class="ax-tone" />
		<path d="M12 3.2a8.8 8.8 0 0 0 0 17.6 1.8 1.8 0 0 0 1.8-1.8c0-.5-.2-.9-.5-1.2-.3-.3-.5-.7-.5-1.2a1.8 1.8 0 0 1 1.8-1.8h2.1A4.3 4.3 0 0 0 21 10.5C21 6.3 17 3.2 12 3.2Z" />
		<circle cx="8" cy="10.2" r="1" fill="currentColor" stroke="none" />
		<circle cx="11.8" cy="7.6" r="1" fill="currentColor" stroke="none" />
		<circle cx="15.8" cy="10" r="1" fill="currentColor" stroke="none" />
	{:else if name === 'wheelchair'}
		<circle cx="10.5" cy="15.8" r="4.5" class="ax-tone" />
		<circle cx="10.5" cy="15.8" r="4.5" />
		<circle cx="12" cy="5.5" r="1.4" fill="currentColor" stroke="none" />
		<path d="M11.5 9v4.2h4.8l1.7 4.6M11.5 10.5h3.5" />
	{:else if name === 'reset'}
		<circle cx="12" cy="12" r="6" class="ax-tone" stroke="none" />
		<path d="M4.5 11.5A7.5 7.5 0 1 1 7 17.4" />
		<path d="M4.5 6.5v5h5" />
	{:else if name === 'qr'}
		<rect x="4" y="4" width="6.5" height="6.5" rx="1.2" class="ax-tone" />
		<rect x="4" y="4" width="6.5" height="6.5" rx="1.2" />
		<rect x="13.5" y="4" width="6.5" height="6.5" rx="1.2" />
		<rect x="4" y="13.5" width="6.5" height="6.5" rx="1.2" />
		<path d="M14 14h2.5v2.5H14zM18 14h2v2M14 19.5h6M18 18v2" />
	{:else if name === 'message'}
		<path d="M4.5 5.5h15a1.5 1.5 0 0 1 1.5 1.5v8.5a1.5 1.5 0 0 1-1.5 1.5H9.5l-4.5 3.5V17H4.5A1.5 1.5 0 0 1 3 15.5V7a1.5 1.5 0 0 1 1.5-1.5Z" class="ax-tone" />
		<path d="M4.5 5.5h15a1.5 1.5 0 0 1 1.5 1.5v8.5a1.5 1.5 0 0 1-1.5 1.5H9.5l-4.5 3.5V17H4.5A1.5 1.5 0 0 1 3 15.5V7a1.5 1.5 0 0 1 1.5-1.5Z" />
		<path d="M8 10h8M8 13.2h5" />
	{:else if name === 'trophy'}
		<path d="M7.5 4.5h9v5.2a4.5 4.5 0 0 1-9 0V4.5Z" class="ax-tone" />
		<path d="M7.5 4.5h9v5.2a4.5 4.5 0 0 1-9 0V4.5Z" />
		<path d="M7.5 6.5H4.8a1.5 1.5 0 0 0-1.3 1.7c.3 1.8 1.5 3 4 3.2M16.5 6.5h2.7a1.5 1.5 0 0 1 1.3 1.7c-.3 1.8-1.5 3-4 3.2M12 14.2v4.3M8.5 19.5h7" />
	{:else if name === 'star'}
		<polygon points="12 3.5 14.7 8.9 20.6 9.8 16.3 14 17.3 19.9 12 17.1 6.7 19.9 7.7 14 3.4 9.8 9.3 8.9" class="ax-tone" />
		<polygon points="12 3.5 14.7 8.9 20.6 9.8 16.3 14 17.3 19.9 12 17.1 6.7 19.9 7.7 14 3.4 9.8 9.3 8.9" />
	{:else if name === 'sliders'}
		<circle cx="8" cy="7" r="2.2" class="ax-tone" />
		<circle cx="16" cy="17" r="2.2" class="ax-tone" />
		<path d="M4 7h1.8M10.2 7H20M4 12h10.5M18.5 12H20M4 17h9.8M18.2 17H20" />
		<circle cx="8" cy="7" r="2" />
		<circle cx="16.5" cy="12" r="2" />
		<circle cx="16" cy="17" r="2" />
	{:else if name === 'mail'}
		<rect x="3.5" y="5.5" width="17" height="13" rx="2" class="ax-tone" />
		<rect x="3.5" y="5.5" width="17" height="13" rx="2" />
		<path d="m4.5 7 7.5 5.5L19.5 7" />
	{:else if name === 'key-shield'}
		<path d="M12 3l7.5 3v5.5c0 4.8-3.2 8.2-7.5 9.5-4.3-1.3-7.5-4.7-7.5-9.5V6L12 3Z" class="ax-tone" />
		<path d="M12 3l7.5 3v5.5c0 4.8-3.2 8.2-7.5 9.5-4.3-1.3-7.5-4.7-7.5-9.5V6L12 3Z" />
		<circle cx="12" cy="10.2" r="1.8" />
		<path d="M12 12v4M12 14.5h2" />
	{:else if name === 'user-plus'}
		<circle cx="9.8" cy="7.8" r="3.4" class="ax-tone" />
		<circle cx="9.8" cy="7.8" r="3.4" />
		<path d="M3.8 19.5c.6-3.2 3.1-4.8 6-4.8s5.4 1.6 6 4.8" />
		<path d="M18 8v5M15.5 10.5h5" />
	{:else if name === 'login'}
		<rect x="14" y="4" width="6" height="16" rx="1.5" class="ax-tone" stroke="none" />
		<path d="M14.5 4h4A1.5 1.5 0 0 1 20 5.5v13a1.5 1.5 0 0 1-1.5 1.5h-4" />
		<path d="M4 12h11m0 0-3.5-3.5M15 12l-3.5 3.5" />
	{:else if name === 'panel-toggle'}
		<rect x="3.5" y="4.5" width="17" height="15" rx="2.5" class="ax-tone" />
		<rect x="3.5" y="4.5" width="17" height="15" rx="2.5" />
		<path d="M14.5 4.5v15" />
	{/if}
</svg>

<style>
	.ax-icon {
		flex-shrink: 0;
		display: inline-block;
		vertical-align: middle;
	}

	.ax-icon :global(.ax-tone) {
		fill: var(--ax-icon-tone, currentColor);
		fill-opacity: var(--ax-icon-tone-opacity, 0.2);
	}
</style>
