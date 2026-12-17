<script lang="ts">
	import { PRODI_SHORT, normalizeProdi } from '#lib/prodi.js';
	import { getProdiLogo } from '#lib/prodiLogos.js';

	let {
		prodi = '',
		size = 18,
		short = false,
		showText = true,
		compact = false
	}: {
		prodi?: string | null;
		size?: number;
		short?: boolean;
		showText?: boolean;
		compact?: boolean;
	} = $props();

	const canonical = $derived(normalizeProdi(prodi));
	const logo = $derived(getProdiLogo(prodi));
	const label = $derived(
		canonical ? (short ? (PRODI_SHORT[canonical] ?? canonical) : canonical) : String(prodi ?? '').trim()
	);
</script>

<span class="prodi-badge" class:is-compact={compact}>
	{#if logo}
		<img
			src={logo}
			alt={`Logo Prodi ${canonical}`}
			width={size}
			height={size}
			loading="lazy"
			decoding="async"
			data-a11y-keep="true"
		/>
	{/if}
	{#if showText && label}
		<span class="prodi-badge__label">{label}</span>
	{/if}
</span>

<style>
	.prodi-badge {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		min-width: 0;
	}

	.prodi-badge.is-compact {
		gap: 4px;
	}

	.prodi-badge img {
		object-fit: contain;
		flex-shrink: 0;
		display: block;
	}

	.prodi-badge__label {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
</style>
