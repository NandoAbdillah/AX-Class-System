<script lang="ts">
	import { enhance } from '$app/forms';
	import FormField from '#lib/components/FormField.svelte';

	let { data, form } = $props();

	let email = $state('');
	let password = $state('');
	let showPassword = $state(false);
	let loading = $state(false);
</script>

<svelte:head>
	<title>Masuk Akun | LyfeeAX UNESA</title>
</svelte:head>

<div class="auth-wrap">
	<section class="auth-card" aria-labelledby="login-title">
		<h1 id="login-title">Masuk ke LyfeeAX</h1>
		<p class="auth-subtitle">
			Gunakan email kampus UNESA untuk melakukan QR check-in ruang, meminjam kelas, atau mengelola
			fasilitas Gedung A10.
		</p>

		{#if form?.error}
			<div class="alert alert-error" role="alert">{form.error}</div>
		{:else if data.oauthError}
			<div class="alert alert-error" role="alert">{data.oauthError}</div>
		{/if}

		{#if data.googleEnabled}
			<a href="/auth/google" class="btn-google">
				<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
					<path
						fill="#4285F4"
						d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
					/>
					<path
						fill="#34A853"
						d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.08.72-2.45 1.16-4.22 1.16-3.24 0-5.99-2.19-6.97-5.13H1.05v3.14C3.06 21.15 7.21 24 12 24Z"
					/>
					<path
						fill="#FBBC05"
						d="M5.03 14.02c-.25-.74-.39-1.54-.39-2.36 0-.82.14-1.62.39-2.36V6.16H1.05C.38 7.5 0 9.01 0 11.66s.38 4.16 1.05 5.5l3.98-3.14Z"
					/>
					<path
						fill="#EA4335"
						d="M12 4.75c1.8 0 3.41.62 4.68 1.84l3.51-3.51C18.07 1.19 15.3 0 12 0 7.21 0 3.06 2.85 1.05 6.84l3.98 3.14C6.01 6.94 8.76 4.75 12 4.75Z"
					/>
				</svg>
				<span>Lanjutkan dengan Google UNESA</span>
			</a>
		{:else}
			<button type="button" class="btn-google" disabled title="Tambahkan GOOGLE_CLIENT_ID & GOOGLE_CLIENT_SECRET di .env">
				<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
					<path
						fill="#4285F4"
						d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
					/>
					<path
						fill="#34A853"
						d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.08.72-2.45 1.16-4.22 1.16-3.24 0-5.99-2.19-6.97-5.13H1.05v3.14C3.06 21.15 7.21 24 12 24Z"
					/>
					<path
						fill="#FBBC05"
						d="M5.03 14.02c-.25-.74-.39-1.54-.39-2.36 0-.82.14-1.62.39-2.36V6.16H1.05C.38 7.5 0 9.01 0 11.66s.38 4.16 1.05 5.5l3.98-3.14Z"
					/>
					<path
						fill="#EA4335"
						d="M12 4.75c1.8 0 3.41.62 4.68 1.84l3.51-3.51C18.07 1.19 15.3 0 12 0 7.21 0 3.06 2.85 1.05 6.84l3.98 3.14C6.01 6.94 8.76 4.75 12 4.75Z"
					/>
				</svg>
				<span>Lanjutkan dengan Google</span>
			</button>
			<p class="oauth-hint">Aktifkan dengan mengisi <code class="font-mono">GOOGLE_CLIENT_ID</code> &amp; <code class="font-mono">GOOGLE_CLIENT_SECRET</code> di <code class="font-mono">.env</code>.</p>
		{/if}

		<div class="auth-divider" aria-hidden="true">
			<span>atau masuk dengan email</span>
		</div>

		<form
			method="POST"
			action="?/login"
			class="auth-form"
			use:enhance={() => {
				loading = true;
				return async ({ update }) => {
					await update();
					loading = false;
				};
			}}
		>
			<FormField
				id="login-email"
				label="Email Kampus"
				type="email"
				autocomplete="email"
				bind:value={email}
				placeholder="nama@mhs.unesa.ac.id"
				required
			/>

			<FormField
				id="login-password"
				label="Password"
				type={showPassword ? 'text' : 'password'}
				autocomplete="current-password"
				bind:value={password}
				placeholder="Masukkan password akun"
				required
			/>

			<label class="toggle-row">
				<input type="checkbox" bind:checked={showPassword} />
				<span>Tampilkan password</span>
			</label>

			<button type="submit" class="btn btn-primary submit-btn" disabled={loading}>
				{loading ? 'Memeriksa sesi akun...' : 'Masuk ke Peta A10'}
			</button>
		</form>

		<p class="auth-footer">
			Belum memiliki akun kampus? <a href="/register">Daftar akun baru</a>
		</p>
	</section>
</div>

<style>
	.alert {
		margin-bottom: 16px;
	}

	.toggle-row {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		font-size: 0.88rem;
		color: var(--text-secondary);
		min-height: 44px;
		width: fit-content;
	}

	.toggle-row input {
		width: 18px;
		height: 18px;
		accent-color: var(--brand-cobalt);
	}

	.submit-btn {
		width: 100%;
	}

	.btn-google {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 10px;
		width: 100%;
		min-height: 44px;
		padding: 10px 16px;
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-sm);
		background: var(--bg-surface);
		color: var(--text-primary);
		font-family: var(--font-sans);
		font-size: 0.92rem;
		font-weight: 600;
		text-decoration: none;
		transition:
			background-color 140ms ease,
			border-color 140ms ease;
	}

	.btn-google:hover:not(:disabled) {
		background: var(--bg-sunken);
		border-color: var(--border-strong);
	}

	.oauth-hint {
		margin-top: 8px;
		font-size: 0.78rem;
		color: var(--text-muted);
		text-align: center;
	}

	.auth-divider {
		display: flex;
		align-items: center;
		gap: 10px;
		margin: 16px 0;
		color: var(--text-muted);
		font-size: 0.8rem;
	}

	.auth-divider::before,
	.auth-divider::after {
		content: '';
		flex: 1;
		height: 1px;
		background: var(--border-subtle);
	}
</style>
