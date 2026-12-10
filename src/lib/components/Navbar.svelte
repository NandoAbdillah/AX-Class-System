<script>
	import { onMount } from 'svelte';
	import { page } from '$app/state';

	let { user = null } = $props();
	let menuOpen = $state(false);
	let theme = $state('light');

	const navLinks = [
		{ href: '/', label: 'Beranda' },
		{ href: '/studio', label: 'Virtual Gedung A10' },
		{ href: '/booking', label: 'Jadwal & Booking' }
	];

	/** @param {string} href */
	function isActive(href) {
		if (href === '/') return page.url.pathname === '/';
		return page.url.pathname.startsWith(href);
	}

	function closeMenu() {
		menuOpen = false;
	}

	function toggleTheme() {
		const next = theme === 'dark' ? 'light' : 'dark';
		theme = next;
		document.documentElement.dataset.theme = next;
		try {
			localStorage.setItem('lyfeeax-theme', next);
		} catch {}
	}

	/** @param {KeyboardEvent} event */
	function handleKeydown(event) {
		if (event.key === 'Escape' && menuOpen) {
			menuOpen = false;
		}
	}

	onMount(() => {
		const current = document.documentElement.dataset.theme;
		theme = current === 'dark' ? 'dark' : 'light';
	});
</script>

<svelte:window onkeydown={handleKeydown} />

<header class="site-header">
	<nav class="navbar container" aria-label="Navigasi utama LyfeeAX">
		<a href="/" class="brand" onclick={closeMenu}>
			<img src="/images/unesa.png" alt="Logo UNESA" width="36" height="36" />
			<span class="brand-text">
				<strong class="brand-name">LyfeeAX</strong>
				<span class="brand-sub">Gedung A10 UNESA</span>
			</span>
		</a>

		<ul class="nav-links">
			{#each navLinks as link (link.href)}
				<li>
					<a
						href={link.href}
						class="nav-link"
						class:active={isActive(link.href)}
						aria-current={isActive(link.href) ? 'page' : undefined}
					>
						{link.label}
					</a>
				</li>
			{/each}
		</ul>

		<div class="nav-actions">
			<button
				type="button"
				class="theme-btn"
				onclick={toggleTheme}
				aria-label={theme === 'dark' ? 'Ganti ke tema terang' : 'Ganti ke tema gelap'}
			>
				{#if theme === 'dark'}
					<svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8">
						<circle cx="10" cy="10" r="4" />
						<path d="M10 2v2m0 12v2M2 10h2m12 0h2m-2.9-5.1l-1.4 1.4M6.3 13.7l-1.4 1.4m0-10.2l1.4 1.4m7.4 7.4l1.4 1.4" stroke-linecap="round" />
					</svg>
					<span>Terang</span>
				{:else}
					<svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8">
						<path d="M16.5 11.8A6.8 6.8 0 0 1 8.2 3.5a6.8 6.8 0 1 0 8.3 8.3Z" stroke-linejoin="round" />
					</svg>
					<span>Gelap</span>
				{/if}
			</button>

			{#if user}
				<div class="user-chip">
					<span class="user-name">{user.nama_lengkap}</span>
					<span class="user-xp font-mono">{user.xp ?? 0} XP</span>
				</div>
				<form method="POST" action="/login?/logout">
					<button type="submit" class="btn btn-outline btn-sm">Keluar</button>
				</form>
			{:else}
				<a href="/login" class="btn btn-outline btn-sm">Masuk</a>
				<a href="/register" class="btn btn-primary btn-sm">Daftar</a>
			{/if}
		</div>

		<div class="mobile-controls">
			<button
				type="button"
				class="theme-btn"
				onclick={toggleTheme}
				aria-label={theme === 'dark' ? 'Ganti ke tema terang' : 'Ganti ke tema gelap'}
			>
				<span>{theme === 'dark' ? 'Terang' : 'Gelap'}</span>
			</button>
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
	</nav>

	{#if menuOpen}
		<div id="mobile-menu" class="mobile-menu">
			{#each navLinks as link (link.href)}
				<a
					href={link.href}
					class="mobile-link"
					class:active={isActive(link.href)}
					onclick={closeMenu}
				>
					{link.label}
				</a>
			{/each}

			{#if user}
				<div class="mobile-user">
					<span>{user.nama_lengkap} ({user.peran})</span>
					<span class="code-tag">{user.xp ?? 0} XP</span>
				</div>
				<form method="POST" action="/login?/logout">
					<button type="submit" class="btn btn-outline mobile-full">Keluar</button>
				</form>
			{:else}
				<div class="mobile-auth">
					<a href="/login" class="btn btn-outline" onclick={closeMenu}>Masuk</a>
					<a href="/register" class="btn btn-primary" onclick={closeMenu}>Daftar</a>
				</div>
			{/if}
		</div>
	{/if}
</header>

<style>
	.site-header {
		position: sticky;
		top: 0;
		z-index: 60;
		background-color: var(--bg-surface);
		border-bottom: 1px solid var(--border-subtle);
	}

	.navbar {
		min-height: 68px;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 16px;
	}

	.brand {
		display: inline-flex;
		align-items: center;
		gap: 10px;
		text-decoration: none;
		color: var(--text-primary);
		min-height: 44px;
	}

	.brand img {
		width: 36px;
		height: 36px;
		object-fit: contain;
	}

	.brand-text {
		display: flex;
		flex-direction: column;
		line-height: 1.15;
	}

	.brand-name {
		font-family: var(--font-display);
		font-size: 1.15rem;
		font-weight: 700;
		letter-spacing: -0.02em;
	}

	.brand-sub {
		font-size: 0.72rem;
		color: var(--text-muted);
		font-weight: 500;
	}

	.nav-links {
		list-style: none;
		display: flex;
		align-items: center;
		gap: 6px;
	}

	.nav-link {
		display: inline-flex;
		align-items: center;
		min-height: 44px;
		padding: 8px 14px;
		border-radius: var(--radius-sm);
		color: var(--text-secondary);
		text-decoration: none;
		font-size: 0.9rem;
		font-weight: 600;
		transition: background-color 140ms ease, color 140ms ease;
	}

	.nav-link:hover {
		background-color: var(--bg-sunken);
		color: var(--text-primary);
	}

	.nav-link.active {
		background-color: var(--brand-cobalt-soft);
		color: var(--brand-cobalt);
	}

	.nav-actions {
		display: flex;
		align-items: center;
		gap: 10px;
	}

	.theme-btn {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		min-height: 40px;
		padding: 7px 12px;
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-sm);
		background-color: var(--bg-sunken);
		color: var(--text-primary);
		font-family: inherit;
		font-size: 0.82rem;
		font-weight: 600;
	}

	.theme-btn:hover {
		border-color: var(--border-strong);
	}

	.user-chip {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		padding: 5px 10px;
		border-radius: var(--radius-sm);
		background-color: var(--bg-sunken);
		border: 1px solid var(--border-subtle);
		font-size: 0.84rem;
	}

	.user-name {
		font-weight: 600;
		max-width: 130px;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.user-xp {
		padding: 2px 6px;
		border-radius: var(--radius-xs);
		background-color: var(--accent-terracotta-soft);
		color: var(--accent-terracotta);
		font-size: 0.74rem;
		font-weight: 600;
	}

	.mobile-controls {
		display: none;
		align-items: center;
		gap: 8px;
	}

	.menu-toggle {
		min-height: 44px;
		padding: 8px 14px;
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-sm);
		background-color: var(--bg-surface);
		color: var(--text-primary);
		font-family: inherit;
		font-size: 0.86rem;
		font-weight: 600;
	}

	.mobile-menu {
		display: none;
		flex-direction: column;
		gap: 8px;
		padding: 14px 20px 18px;
		background-color: var(--bg-surface);
		border-top: 1px solid var(--border-subtle);
	}

	.mobile-link {
		display: flex;
		align-items: center;
		min-height: 44px;
		padding: 8px 12px;
		border-radius: var(--radius-sm);
		text-decoration: none;
		color: var(--text-primary);
		font-weight: 600;
	}

	.mobile-link.active {
		background-color: var(--brand-cobalt-soft);
		color: var(--brand-cobalt);
	}

	.mobile-user {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 8px 4px;
		font-size: 0.88rem;
		color: var(--text-secondary);
	}

	.mobile-auth {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 10px;
		margin-top: 4px;
	}

	.mobile-full {
		width: 100%;
	}

	@media (max-width: 900px) {
		.nav-links,
		.nav-actions {
			display: none;
		}

		.mobile-controls {
			display: flex;
		}

		.mobile-menu {
			display: flex;
		}
	}
</style>
