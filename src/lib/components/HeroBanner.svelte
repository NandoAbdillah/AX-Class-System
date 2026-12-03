<script>
	import Navbar from './Navbar.svelte';

	let { compact = false, user = null } = $props();
</script>

<header class="hero" class:compact>
	<img
		src="/images/banner2.png"
		alt=""
		class="hero-bg"
		width="1600"
		height="420"
		fetchpriority="high"
	/>
	<div class="hero-overlay" aria-hidden="true"></div>
	<Navbar {user} />
</header>

<style>
	.hero {
		position: relative;
		width: 100%;
		min-height: 240px;
		border-radius: 0 0 18px 18px;
		overflow: hidden;
		background-color: #16243b;
	}

	.hero.compact {
		min-height: 150px;
	}

	.hero-bg {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		object-fit: cover;
		object-position: center;
		z-index: 0;
	}

	.hero-overlay {
		position: absolute;
		inset: 0;
		background: rgba(15, 23, 42, 0.56);
		z-index: 1;
	}

	@media (max-width: 640px) {
		.hero {
			min-height: 190px;
			border-radius: 0 0 14px 14px;
		}

		.hero.compact {
			min-height: 120px;
		}
	}
</style>
