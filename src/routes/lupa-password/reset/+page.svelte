<script lang="ts">
	import { enhance } from '$app/forms';
	import FormField from '#lib/components/FormField.svelte';
	import AxIcon from '#lib/components/AxIcon.svelte';

	let { data, form } = $props();

	let passwordBaru = $state('');
	let konfirmasiPassword = $state('');
	let showPassword = $state(false);
	let loading = $state(false);
</script>

<svelte:head>
	<title>Buat Password Baru | LyfeeAX UNESA</title>
</svelte:head>

<div class="auth-wrap">
	<section class="auth-card" aria-labelledby="new-pass-title">
		<h1 id="new-pass-title" class="auth-title-row">
			<AxIcon name="lock-key" size={20} />
			<span>Buat Password Baru</span>
		</h1>
		<p class="auth-subtitle">
			OTP terverifikasi untuk <strong>{data.email}</strong>. Silakan tentukan password baru Anda.
		</p>

		{#if form?.error}
			<div class="alert alert-error" role="alert">{form.error}</div>
		{/if}

		<form
			method="POST"
			action="?/savePassword"
			class="auth-form"
			use:enhance={() => {
				loading = true;
				return async ({ update }) => {
					await update({ reset: false });
					loading = false;
				};
			}}
		>
			<FormField
				id="reset-password-baru"
				label="Password Baru"
				type={showPassword ? 'text' : 'password'}
				autocomplete="new-password"
				bind:value={passwordBaru}
				placeholder="Minimal 6 karakter"
				required
			/>

			<FormField
				id="reset-konfirmasi-password"
				label="Konfirmasi Password Baru"
				type={showPassword ? 'text' : 'password'}
				autocomplete="new-password"
				bind:value={konfirmasiPassword}
				placeholder="Ulangi password baru"
				required
			/>

			<label class="toggle-row">
				<input type="checkbox" bind:checked={showPassword} />
				<span>Tampilkan password</span>
			</label>

			<button type="submit" class="btn btn-primary submit-btn" disabled={loading}>
				<AxIcon name="lock-key" size={16} />
				<span>{loading ? 'Menyimpan...' : 'Simpan Password Baru'}</span>
			</button>
		</form>

		<p class="auth-footer">
			<a href="/lupa-password">Minta ulang kode OTP</a>
		</p>
	</section>
</div>

<style>
	.alert {
		margin-bottom: 14px;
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

	.auth-title-row {
		display: inline-flex;
		align-items: center;
		gap: 9px;
	}
</style>
