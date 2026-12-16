<script>
	import '../app.css';
	import { onMount } from 'svelte';
	import favicon from '#lib/assets/favicon.svg';
	import Navbar from '#lib/components/Navbar.svelte';
	import Footer from '#lib/components/Footer.svelte';
	import AxAssistantShell from '#lib/components/lyfeeax/AxAssistantShell.svelte';
	import { campusUi } from '#lib/stores/campusUi.svelte.ts';

	let { data, children } = $props();

	/** @type {import('svelte').Component<any> | null} */
	let A11ySuiteComp = $state(null);
	/** @type {import('svelte').Component<any> | null} */
	let WalkthroughComp = $state(null);

	function loadA11ySuite() {
		if (A11ySuiteComp) return;
		import('#lib/components/AccessibilitySuite.svelte')
			.then((mod) => {
				A11ySuiteComp = mod.default;
			})
			.catch(() => {});
	}

	function loadWalkthrough() {
		if (WalkthroughComp) return;
		import('#lib/components/FeatureWalkthrough.svelte')
			.then((mod) => {
				WalkthroughComp = mod.default;
			})
			.catch(() => {});
	}

	onMount(() => {
		campusUi.hydrateFromLocal();

		try {
			if (localStorage.getItem('lyfeeax-a11y-v1')) {
				loadA11ySuite();
			}
		} catch {
			// Ignore storage restrictions.
		}

		if (data?.user) {
			loadWalkthrough();
		}

		/** @param {KeyboardEvent} e */
		const onGlobalKey = (e) => {
			if (e.altKey && (e.key === 'a' || e.key === 'A' || e.key === 'r' || e.key === 'R')) {
				loadA11ySuite();
				if (e.key === 'a' || e.key === 'A') {
					e.preventDefault();
					campusUi.a11yPanelOpen = !campusUi.a11yPanelOpen;
				}
			}
		};
		window.addEventListener('keydown', onGlobalKey);
		return () => window.removeEventListener('keydown', onGlobalKey);
	});

	$effect(() => {
		if (data?.user?.avatar_config) {
			campusUi.setAvatar(data.user.avatar_config, false);
		}
	});

	$effect(() => {
		if (campusUi.a11yPanelOpen) {
			loadA11ySuite();
		}
	});

	$effect(() => {
		if (campusUi.walkthroughOpen || data?.user) {
			loadWalkthrough();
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

{#if A11ySuiteComp}
	<A11ySuiteComp />
{/if}
<AxAssistantShell />
{#if WalkthroughComp}
	<WalkthroughComp user={data.user} />
{/if}

<style>
	.main-content {
		flex: 1;
		display: flex;
		flex-direction: column;
	}
</style>
