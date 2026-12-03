<script>
	import { page } from '$app/state';

	let { user = null } = $props();
	let menuOpen = $state(false);

	const navLinks = [
		{ href: '/', label: 'Beranda' },
		{ href: '/booking', label: 'Booking Ruang' }
	];

	/** @param {string} href */
	function isActive(href) {
		return page.url.pathname === href;
	}

	function closeMenu() {
		menuOpen = false;
	}

	/** @param {KeyboardEvent} event */
	function handleKeydown(event) {
		if (event.key === 'Escape' && menuOpen) {
			menuOpen = false;
		}
	}
</script>

<svelte:window onkeydown={handleKeydown} />

<nav class="navbar" aria-label="Navigasi utama">
	<div class="nav-inner">
		<a href="/" class="brand" onclick={closeMenu}>
			<img src="/images/unesa.png" alt="Logo UNESA" width="42" height="42" />
			<span>KingClaX</span>
		</a>

		<ul class="nav-links">
			{#each navLinks as link}
				<li>
					<a href={link.href} class:active={isActive(link.href)}>
						{link.label}
					</a>
				</li>
			{/each}
		</ul>

		<div class="nav-actions">
			{#if user}
				<span class="user-label">{user.nama_lengkap} ({user.peran})</span>
				<form method="POST" action="/login?/logout">
					<button type="submit" class="nav-btn">Keluar</button>
				</form>
			{:else}
				<a href="/login" class="nav-btn" class:active-btn={isActive('/login')}>Masuk</a>
				<a href="/register" class="nav-btn nav-btn-solid" class:active-btn={isActive('/register')}>
					Daftar
				</a>
			{/if}
		</div>

		<button
			type="button"
			class="menu-toggle"
			aria-expanded={menuOpen}
			aria-controls="mobile-menu"
			onclick={() => (menuOpen = !menuOpen)}
		>
			{menuOpen ? 'Tutup' : 'Menu'}
		</button>
	</div>

	{#if menuOpen}
		<div id="mobile-menu" class="mobile-menu">
			{#each navLinks as link}
				<a href={link.href} class:active={isActive(link.href)} onclick={closeMenu}>
					{link.label}
				</a>
			{/each}

			{#if user}
				<p class="mobile-user">{user.nama_lengkap} ({user.peran})</p>
				<form method="POST" action="/login?/logout">
					<button type="submit" class="mobile-logout">Keluar</button>
				</form>
			{:else}
				<a href="/login" class:active={isActive('/login')} onclick={closeMenu}>Masuk</a>
				<a href="/register" class:active={isActive('/register')} onclick={closeMenu}>Daftar</a>
			{/if}
		</div>
	{/if}
</nav>

<style>
	.navbar {
		position: relative;
		z-index: 10;
		background: rgba(15, 23, 42, 0.45);
		border-bottom: 1px solid rgba(255, 255, 255, 0.18);
	}

	.nav-inner {
		max-width: 1040px;
		margin: 0 auto;
		min-height: 76px;
		padding: 10px 20px;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 16px;
	}

	.brand {
		display: inline-flex;
		align-items: center;
		gap: 10px;
		color: #ffffff;
		text-decoration: none;
		font-weight: 600;
		font-size: 1.05rem;
		min-height: 44px;
	}

	.brand img {
		width: 42px;
		height: 42px;
		object-fit: contain;
	}

	.nav-links {
		display: flex;
		align-items: center;
		gap: 24px;
		list-style: none;
	}

	.nav-links a {
		color: #f3f4f6;
		text-decoration: none;
		font-size: 0.92rem;
		padding: 10px 4px;
		min-height: 44px;
		display: inline-flex;
		align-items: center;
		border-bottom: 2px solid transparent;
	}

	.nav-links a:hover,
	.nav-links a.active {
		color: #ffffff;
		border-bottom-color: var(--color-accent);
	}

	.nav-actions {
		display: flex;
		align-items: center;
		gap: 10px;
	}

	.user-label {
		color: #f3f4f6;
		font-size: 0.88rem;
		font-weight: 500;
	}

	.nav-btn {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-height: 44px;
		padding: 8px 18px;
		border-radius: var(--radius-sm);
		border: 1px solid rgba(255, 255, 255, 0.85);
		background: transparent;
		color: #ffffff;
		text-decoration: none;
		font-family: inherit;
		font-size: 0.88rem;
		font-weight: 500;
		transition: background-color 0.2s, color 0.2s;
	}

	.nav-btn:hover,
	.nav-btn.active-btn {
		background-color: #ffffff;
		color: var(--color-primary);
	}

	.nav-btn-solid {
		background-color: var(--color-primary);
		border-color: var(--color-primary);
	}

	.nav-btn-solid:hover {
		background-color: var(--color-primary-hover);
		border-color: var(--color-primary-hover);
		color: #ffffff;
	}

	.menu-toggle {
		display: none;
		min-height: 44px;
		min-width: 68px;
		padding: 8px 14px;
		background: rgba(15, 23, 42, 0.65);
		color: #ffffff;
		border: 1px solid rgba(255, 255, 255, 0.8);
		border-radius: var(--radius-sm);
		font-family: inherit;
		font-size: 0.88rem;
		font-weight: 500;
	}

	.mobile-menu {
		display: none;
		flex-direction: column;
		gap: 4px;
		padding: 12px 20px 18px;
		background-color: #16243b;
		border-top: 1px solid rgba(255, 255, 255, 0.16);
	}

	.mobile-menu a,
	.mobile-logout {
		color: #ffffff;
		text-decoration: none;
		padding: 12px;
		min-height: 44px;
		border-radius: var(--radius-sm);
		font-family: inherit;
		font-size: 0.95rem;
		text-align: left;
		background: transparent;
		border: none;
		width: 100%;
	}

	.mobile-menu a:hover,
	.mobile-menu a.active,
	.mobile-logout:hover {
		background-color: var(--color-primary);
	}

	.mobile-user {
		color: #d1d5db;
		font-size: 0.86rem;
		padding: 8px 12px 2px;
	}

	@media (max-width: 760px) {
		.nav-links,
		.nav-actions {
			display: none;
		}

		.menu-toggle {
			display: inline-flex;
			align-items: center;
			justify-content: center;
		}

		.mobile-menu {
			display: flex;
		}
	}
</style>
