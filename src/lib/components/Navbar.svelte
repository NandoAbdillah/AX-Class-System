<script>
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { PRODI_SHORT, resolveDosenProdiList } from '#lib/prodi.js';
	import { JTIF_LOGO, UNESA_LOGO, getProdiLogo } from '#lib/prodiLogos.js';
	import { ROLE_LABELS, dashboardLabelForRole, isManagerRole } from '#lib/roles.js';
	import { campusUi } from '#lib/stores/campusUi.svelte.ts';
	import AxIcon from '#lib/components/AxIcon.svelte';
	import ChibiMiniAvatar from '#lib/components/lyfeeax/ChibiMiniAvatar.svelte';

	let { user = null } = $props();
	let menuOpen = $state(false);
	let profileMenuOpen = $state(false);
	let theme = $state('dark');
	let profileWrapEl = $state(/** @type {HTMLElement | null} */ (null));

	const baseLinks = [
		{ href: '/', label: 'Beranda', icon: /** @type {const} */ ('home') },
		{ href: '/studio', label: 'Peta 3D', icon: /** @type {const} */ ('cube-map') },
		{ href: '/booking', label: 'Jadwal & Sewa', icon: /** @type {const} */ ('calendar-check') }
	];

	const navLinks = $derived.by(() => {
		if (!isManagerRole(user?.peran)) return baseLinks;
		return [
			...baseLinks,
			{
				href: '/dashboard',
				label: dashboardLabelForRole(user?.peran),
				icon: /** @type {const} */ ('shield-grid')
			}
		];
	});

	/** @param {string} href */
	function isActive(href) {
		if (href === '/') return page.url.pathname === '/';
		return page.url.pathname.startsWith(href);
	}

	function closeMenu() {
		menuOpen = false;
	}

	function closeProfileMenu() {
		profileMenuOpen = false;
	}

	function toggleTheme() {
		const next = theme === 'dark' ? 'light' : 'dark';
		theme = next;
		document.documentElement.dataset.theme = next;
		try {
			localStorage.setItem('lyfeeax-theme', next);
		} catch {}
	}

	function openA11y() {
		closeMenu();
		closeProfileMenu();
		campusUi.a11yPanelOpen = true;
	}

	function openWalkthrough() {
		closeMenu();
		closeProfileMenu();
		campusUi.walkthroughOpen = true;
	}

	/** @param {KeyboardEvent} event */
	function handleKeydown(event) {
		if (event.key === 'Escape') {
			menuOpen = false;
			profileMenuOpen = false;
		}
	}

	/** @param {MouseEvent} event */
	function handleWindowClick(event) {
		if (!profileMenuOpen || !profileWrapEl) return;
		if (event.target instanceof Node && !profileWrapEl.contains(event.target)) {
			profileMenuOpen = false;
		}
	}

	onMount(() => {
		const current = document.documentElement.dataset.theme;
		theme = current === 'light' ? 'light' : 'dark';
	});
</script>

<svelte:window onkeydown={handleKeydown} onclick={handleWindowClick} />

<header class="site-header" data-theme-active={theme}>
	<div class="header-hud-frame" aria-hidden="true">
		<svg viewBox="0 0 1440 76" preserveAspectRatio="none" fill="none">
			<path
				d="M 16 14 L 16 42 L 42 64 L 418 64 L 444 48 L 996 48 L 1022 64 L 1398 64 L 1424 42 L 1424 14"
				class="hud-frame-outer"
				stroke-width="1.35"
			/>
			<path
				d="M 78 69 L 368 69 M 1072 69 L 1362 69"
				class="hud-frame-accent"
				stroke-width="2"
				stroke-linecap="round"
			/>
		</svg>
	</div>

	<nav class="navbar container" aria-label="Navigasi utama LyfeeAX">
		<a href="/" class="brand" onclick={closeMenu}>
			<span class="brand-crests">
				<img src={UNESA_LOGO} alt="Logo UNESA" width="32" height="35" data-a11y-keep="true" />
				<span class="brand-divider" aria-hidden="true"></span>
				<img src={JTIF_LOGO} alt="Logo JTIF UNESA" width="32" height="31" data-a11y-keep="true" />
			</span>
			<span class="brand-text">
				<strong class="brand-name">LyfeeAX</strong>
				<span class="brand-sub">Gedung A10 · JTIF UNESA</span>
			</span>
		</a>

		<ul class="nav-pill-group">
			{#each navLinks as link (link.href)}
				<li>
					<a
						href={link.href}
						class="nav-link"
						class:active={isActive(link.href)}
						aria-current={isActive(link.href) ? 'page' : undefined}
						data-tour={link.href === '/studio'
							? 'studio'
							: link.href === '/booking'
								? 'booking'
								: link.href === '/dashboard'
									? 'dashboard'
									: undefined}
					>
						<AxIcon name={link.icon} size={15} />
						<span>{link.label}</span>
					</a>
				</li>
			{/each}
			<li>
				<button
					type="button"
					class="nav-link nav-link--btn"
					class:active={campusUi.a11yPanelOpen}
					aria-expanded={campusUi.a11yPanelOpen}
					data-tour="a11y"
					onclick={openA11y}
				>
					<AxIcon name="accessibility" size={15} />
					<span>Aksesibilitas</span>
				</button>
			</li>
		</ul>

		<div class="nav-actions">
			<button
				type="button"
				class="theme-btn"
				onclick={openWalkthrough}
				aria-label="Buka panduan fitur"
			>
				<AxIcon name="compass" size={15} />
				<span>Panduan</span>
			</button>

			<button
				type="button"
				class="theme-btn"
				onclick={toggleTheme}
				aria-label={theme === 'dark' ? 'Ganti ke tema terang' : 'Ganti ke tema gelap'}
			>
				{#if theme === 'dark'}
					<AxIcon name="sun" size={15} />
					<span>Terang</span>
				{:else}
					<AxIcon name="moon" size={15} />
					<span>Gelap</span>
				{/if}
			</button>

			{#if user}
				<div class="profile-menu-wrap" bind:this={profileWrapEl}>
					<button
						type="button"
						class="avatar-trigger"
						class:active={profileMenuOpen || isActive('/profil')}
						data-tour="profil"
						aria-haspopup="menu"
						aria-expanded={profileMenuOpen}
						aria-label={`Menu profil ${user.nama_lengkap}`}
						title={`${user.nama_lengkap} · ${ROLE_LABELS[user.peran] ?? user.peran}`}
						onclick={() => (profileMenuOpen = !profileMenuOpen)}
					>
						<ChibiMiniAvatar config={user.avatar_config ?? campusUi.avatarConfig} size={40} cropBust />
					</button>

					{#if profileMenuOpen}
						<div class="profile-dropdown" role="menu" aria-label="Menu akun pengguna">
							<div class="profile-dropdown__head">
								<ChibiMiniAvatar config={user.avatar_config ?? campusUi.avatarConfig} size={44} cropBust />
								<div class="profile-dropdown__info">
									<strong class="profile-dropdown__name">{user.nama_lengkap}</strong>
									<span class="profile-dropdown__email">{user.email}</span>
									<div class="profile-dropdown__badges">
										<span class="user-role">{ROLE_LABELS[user.peran] ?? user.peran}</span>
										<span class="user-xp font-mono">{user.xp ?? 0} XP</span>
										{#if user.peran === 'dosen'}
											<span class="user-prodi-tag">
												<img src={JTIF_LOGO} alt="Logo JTIF" width="14" height="14" data-a11y-keep="true" />
												<span>{resolveDosenProdiList(user).map((p) => PRODI_SHORT[p] ?? p).join(' · ')}</span>
											</span>
										{:else if getProdiLogo(user.prodi)}
											<span class="user-prodi-tag">
												<img
													src={getProdiLogo(user.prodi)}
													alt={`Logo ${user.prodi}`}
													width="14"
													height="14"
													data-a11y-keep="true"
												/>
												<span>{PRODI_SHORT[user.prodi] ?? user.prodi}</span>
											</span>
										{/if}
									</div>
								</div>
							</div>

							<a
								href="/profil"
								class="profile-dropdown__item"
								role="menuitem"
								onclick={closeProfileMenu}
							>
								<AxIcon name="user-edit" size={16} />
								<span>Edit Profil &amp; Password</span>
							</a>
							<button
								type="button"
								class="profile-dropdown__item"
								role="menuitem"
								onclick={openWalkthrough}
							>
								<AxIcon name="compass" size={16} />
								<span>Panduan Fitur</span>
							</button>
							{#if user.peran !== 'superadmin'}
								<a
									href="/profil#hapus-akun"
									class="profile-dropdown__item profile-dropdown__danger"
									role="menuitem"
									onclick={closeProfileMenu}
								>
									<AxIcon name="trash" size={16} />
									<span>Hapus Akun</span>
								</a>
							{/if}
							<form method="POST" action="/login?/logout">
								<button type="submit" class="profile-dropdown__item profile-dropdown__logout" role="menuitem">
									<AxIcon name="logout" size={16} />
									<span>Keluar</span>
								</button>
							</form>
						</div>
					{/if}
				</div>
			{:else}
				<a href="/login" class="nav-auth-ghost" data-tour="auth">Masuk</a>
				<a href="/register" class="nav-auth-cta">Daftar</a>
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
					<AxIcon name={link.icon} size={17} />
					<span>{link.label}</span>
				</a>
			{/each}

			<button type="button" class="mobile-link mobile-link--btn" onclick={openA11y}>
				<AxIcon name="accessibility" size={17} />
				<span>Aksesibilitas</span>
			</button>

			<button type="button" class="mobile-link mobile-link--btn" onclick={openWalkthrough}>
				<AxIcon name="compass" size={17} />
				<span>Panduan Fitur</span>
			</button>

			{#if user}
				<div class="mobile-user">
					<span class="mobile-user__identity">
						<ChibiMiniAvatar config={user.avatar_config ?? campusUi.avatarConfig} size={34} cropBust />
						<span>{user.nama_lengkap} ({ROLE_LABELS[user.peran] ?? user.peran})</span>
					</span>
					<span class="code-tag">{user.xp ?? 0} XP</span>
				</div>
				<a
					href="/profil"
					class="mobile-link"
					class:active={isActive('/profil')}
					aria-current={isActive('/profil') ? 'page' : undefined}
					onclick={closeMenu}
				>
					Edit Profil
				</a>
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
		background-color: var(--bg-canvas);
		border-bottom: 1px solid var(--border-subtle);
	}

	.header-hud-frame {
		position: absolute;
		inset: 0;
		pointer-events: none;
		overflow: hidden;
	}

	.header-hud-frame svg {
		width: 100%;
		height: 100%;
		display: block;
	}

	.hud-frame-outer {
		stroke: color-mix(in srgb, var(--accent-terracotta) 48%, var(--border-strong));
	}

	.hud-frame-accent {
		stroke: var(--accent-terracotta);
		opacity: 0.78;
	}

	.navbar {
		position: relative;
		z-index: 2;
		min-height: 74px;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 14px;
	}

	.brand {
		display: inline-flex;
		align-items: center;
		gap: 11px;
		text-decoration: none;
		color: var(--text-primary);
		min-height: 44px;
		min-width: 0;
	}

	.brand-crests {
		display: inline-flex;
		align-items: center;
		gap: 7px;
		flex-shrink: 0;
	}

	.brand-crests img {
		width: 30px;
		height: 30px;
		object-fit: contain;
		flex-shrink: 0;
	}

	.brand-divider {
		width: 1px;
		height: 22px;
		background-color: var(--border-strong);
		opacity: 0.65;
	}

	.brand-text {
		display: flex;
		flex-direction: column;
		line-height: 1.15;
		min-width: 0;
	}

	.brand-name {
		font-family: var(--font-display);
		font-size: 1.18rem;
		font-weight: 800;
		letter-spacing: -0.02em;
	}

	.brand-sub {
		font-size: 0.72rem;
		color: var(--text-muted);
		font-weight: 500;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.nav-pill-group {
		list-style: none;
		display: flex;
		align-items: center;
		gap: 4px;
		padding: 5px;
		border-radius: 999px;
		border: 1px solid color-mix(in srgb, var(--border-strong) 75%, transparent);
		background-color: var(--bg-surface);
		box-shadow: 0 8px 24px rgba(5, 8, 17, 0.14);
	}

	.nav-link {
		display: inline-flex;
		align-items: center;
		gap: 7px;
		min-height: 38px;
		padding: 6px 15px;
		border-radius: 999px;
		border: 1px solid transparent;
		background: transparent;
		color: var(--text-secondary);
		text-decoration: none;
		font-family: inherit;
		font-size: 0.86rem;
		font-weight: 600;
		transition:
			background-color 150ms ease,
			border-color 150ms ease,
			color 150ms ease;
	}

	.nav-link:hover {
		background-color: var(--bg-sunken);
		color: var(--text-primary);
	}

	.nav-link.active {
		background-color: var(--bg-elevated);
		border-color: color-mix(in srgb, var(--accent-terracotta) 48%, var(--border-strong));
		color: var(--text-primary);
	}

	.nav-actions {
		display: flex;
		align-items: center;
		gap: 8px;
	}

	.nav-auth-ghost,
	.nav-auth-cta {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-height: 40px;
		padding: 8px 18px;
		border-radius: 999px;
		font-size: 0.85rem;
		font-weight: 700;
		text-decoration: none;
		transition:
			background-color 150ms ease,
			border-color 150ms ease,
			transform 150ms ease;
	}

	.nav-auth-ghost {
		background-color: var(--bg-surface);
		border: 1px solid var(--border-strong);
		color: var(--text-primary);
	}

	.nav-auth-ghost:hover {
		background-color: var(--bg-elevated);
		border-color: var(--accent-terracotta);
	}

	.nav-auth-cta {
		background: linear-gradient(180deg, #f27c38 0%, #c84b15 100%);
		border: 1px solid #ff9d5c;
		color: #ffffff;
		box-shadow: 0 6px 18px rgba(200, 75, 21, 0.28);
	}

	:global([data-theme='light']) .nav-auth-cta {
		background: var(--accent-terracotta);
		border-color: var(--accent-terracotta);
		color: #ffffff;
	}

	.nav-auth-cta:hover {
		transform: translateY(-1px);
	}

	.theme-btn {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		min-height: 40px;
		padding: 7px 12px;
		border: 1px solid var(--border-subtle);
		border-radius: 999px;
		background-color: var(--bg-surface);
		color: var(--text-primary);
		font-family: inherit;
		font-size: 0.8rem;
		font-weight: 600;
	}

	.theme-btn:hover {
		border-color: var(--border-strong);
	}

	.profile-menu-wrap {
		position: relative;
		display: inline-flex;
		align-items: center;
	}

	.avatar-trigger {
		width: 44px;
		height: 44px;
		padding: 0;
		border-radius: 50%;
		border: 2px solid color-mix(in srgb, var(--accent-terracotta) 55%, var(--border-strong));
		background-color: var(--bg-surface);
		display: inline-flex;
		align-items: center;
		justify-content: center;
		overflow: hidden;
		cursor: pointer;
		transition:
			border-color 150ms ease,
			transform 150ms ease,
			box-shadow 150ms ease;
	}

	.avatar-trigger:hover,
	.avatar-trigger.active {
		border-color: var(--accent-terracotta);
		transform: translateY(-1px);
		box-shadow: 0 0 0 3px var(--accent-terracotta-soft);
	}

	.profile-dropdown {
		position: absolute;
		top: calc(100% + 10px);
		right: 0;
		width: 276px;
		padding: 12px;
		border-radius: var(--radius-lg);
		background-color: var(--bg-surface);
		border: 1.5px solid var(--border-strong);
		box-shadow: 0 18px 42px rgba(5, 8, 17, 0.42);
		display: flex;
		flex-direction: column;
		gap: 6px;
		z-index: 90;
	}

	.profile-dropdown__head {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 4px 4px 10px;
		border-bottom: 1px solid var(--border-subtle);
		margin-bottom: 2px;
	}

	.profile-dropdown__info {
		display: flex;
		flex-direction: column;
		gap: 3px;
		min-width: 0;
	}

	.profile-dropdown__name {
		font-size: 0.9rem;
		line-height: 1.25;
		color: var(--text-primary);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.profile-dropdown__email {
		font-size: 0.74rem;
		color: var(--text-muted);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.profile-dropdown__badges {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 6px;
		margin-top: 2px;
	}

	.profile-dropdown__item {
		width: 100%;
		min-height: 40px;
		padding: 8px 10px;
		border-radius: var(--radius-sm);
		border: 0;
		background: transparent;
		color: var(--text-primary);
		text-align: left;
		text-decoration: none;
		font-family: inherit;
		font-size: 0.85rem;
		font-weight: 600;
		display: flex;
		align-items: center;
		gap: 9px;
		cursor: pointer;
	}

	.profile-dropdown__item:hover {
		background-color: var(--bg-sunken);
	}

	.profile-dropdown__logout,
	.profile-dropdown__danger {
		color: var(--state-danger, #ef4444);
	}

	.user-role {
		padding: 2px 7px;
		border-radius: 999px;
		background-color: var(--brand-cobalt-soft);
		color: var(--brand-cobalt);
		font-size: 0.72rem;
		font-weight: 700;
	}

	.user-xp {
		padding: 2px 6px;
		border-radius: var(--radius-xs);
		background-color: var(--accent-terracotta-soft);
		color: var(--accent-terracotta);
		font-size: 0.72rem;
		font-weight: 600;
	}

	.user-prodi-tag {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		padding: 2px 7px;
		border-radius: 999px;
		border: 1px solid var(--border-subtle);
		background-color: var(--bg-sunken);
		color: var(--text-secondary);
		font-size: 0.71rem;
		font-weight: 700;
	}

	.user-prodi-tag img {
		width: 14px;
		height: 14px;
		object-fit: contain;
		display: block;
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
		gap: 10px;
		min-height: 44px;
		padding: 8px 12px;
		border-radius: var(--radius-sm);
		border: 0;
		background: transparent;
		text-align: left;
		text-decoration: none;
		color: var(--text-primary);
		font-family: inherit;
		font-size: 0.94rem;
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
		gap: 8px;
		padding: 8px 4px;
		font-size: 0.88rem;
		color: var(--text-secondary);
	}

	.mobile-user__identity {
		display: inline-flex;
		align-items: center;
		gap: 10px;
		min-width: 0;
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

	@media (max-width: 960px) {
		.header-hud-frame,
		.nav-pill-group,
		.nav-actions {
			display: none;
		}

		.brand-sub {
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
