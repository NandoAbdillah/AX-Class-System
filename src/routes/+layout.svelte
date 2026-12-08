<script>
	import '../app.css';
	import favicon from '#lib/assets/favicon.svg';
	import Navbar from '#lib/components/Navbar.svelte';
	import Footer from '#lib/components/Footer.svelte';

	let { data, children } = $props();
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
</svelte:head>

<a class="skip-link" href="#konten-utama">Lompat ke konten utama</a>

<Navbar user={data.user} />

<main id="konten-utama" class="main-content">
	{@render children()}
</main>

<Footer />

<style>
	.main-content {
		flex: 1;
		display: flex;
		flex-direction: column;
	}
</style>
