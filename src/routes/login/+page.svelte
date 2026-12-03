<script>
	import { enhance } from '$app/forms';
	import FormField from '#lib/components/FormField.svelte';

	let { form } = $props();

	let email = $state('');
	let password = $state('');
	let showPassword = $state(false);
	let loading = $state(false);
</script>

<svelte:head>
	<title>Masuk | AX Class System UNESA</title>
</svelte:head>

<div class="auth-wrap">
	<section class="auth-card" aria-labelledby="login-title">
		<h1 id="login-title">Masuk</h1>
		<p class="auth-subtitle">
			Masuk menggunakan email kampus dan password Anda (contoh akun: <code>nando@mhs.unesa.ac.id</code>).
		</p>

		{#if form?.error}
			<div class="alert alert-error" role="alert">{form.error}</div>
		{/if}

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
				bind:value={email}
				placeholder="nando@mhs.unesa.ac.id"
				required
			/>

			<FormField
				id="login-password"
				label="Password"
				type={showPassword ? 'text' : 'password'}
				bind:value={password}
				placeholder="Masukkan password"
				required
			/>

			<label class="toggle-row">
				<input type="checkbox" bind:checked={showPassword} />
				<span>Tampilkan password</span>
			</label>

			<button type="submit" class="btn btn-primary submit-btn" disabled={loading}>
				{loading ? 'Memeriksa akun...' : 'Masuk'}
			</button>
		</form>

		<p class="auth-footer">
			Belum punya akun? <a href="/register">Daftar di sini</a>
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
		color: var(--color-muted);
		min-height: 44px;
		width: fit-content;
	}

	.toggle-row input {
		width: 18px;
		height: 18px;
		accent-color: var(--color-primary);
	}

	.submit-btn {
		width: 100%;
	}
</style>
