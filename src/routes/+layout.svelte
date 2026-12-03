<script>
	import '../app.css';
	import { page } from '$app/state';
	import favicon from '#lib/assets/favicon.svg';
	import HeroBanner from '#lib/components/HeroBanner.svelte';
	import Footer from '#lib/components/Footer.svelte';

	let { data, children } = $props();

	let isCompact = $derived(page.url.pathname === '/booking');
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
</svelte:head>

<a class="skip-link" href="#konten-utama">Lompat ke konten utama</a>

<HeroBanner compact={isCompact} user={data.user} />

<main id="konten-utama" class="main-content">
	{@render children()}
</main>

<Footer />

<style>
	.main-content {
		flex: 1;
	}
</style>
