<script lang="ts">
	import { enhance } from '$app/forms';
	import FormField from '#lib/components/FormField.svelte';

	let { form } = $props();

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
</style>
