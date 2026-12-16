<script>
	import '../app.css';
	import { onMount } from 'svelte';
	import favicon from '#lib/assets/favicon.svg';
	import Navbar from '#lib/components/Navbar.svelte';
	import Footer from '#lib/components/Footer.svelte';
	import AccessibilitySuite from '#lib/components/AccessibilitySuite.svelte';
	import AxAssistantDrawer from '#lib/components/lyfeeax/AxAssistantDrawer.svelte';
	import FeatureWalkthrough from '#lib/components/FeatureWalkthrough.svelte';
	import { campusUi } from '#lib/stores/campusUi.svelte.ts';

	let { data, children } = $props();

	onMount(() => {
		campusUi.hydrateFromLocal();
	});

	$effect(() => {
		if (data?.user?.avatar_config) {
			campusUi.setAvatar(data.user.avatar_config, false);
		}
	});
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

<AccessibilitySuite />
<AxAssistantDrawer />
<FeatureWalkthrough user={data.user} />

<style>
	.main-content {
		flex: 1;
		display: flex;
		flex-direction: column;
	}
</style>
