<script lang="ts">
	import { onDestroy } from 'svelte';
	import { enhance } from '$app/forms';
	import FormField from '#lib/components/FormField.svelte';
	import AxIcon from '#lib/components/AxIcon.svelte';

	let { data, form } = $props();

	let email = $state('');
	let otp = $state('');
	let step = $state<'request' | 'verify'>('request');
	let loading = $state(false);
	let resending = $state(false);
	let cooldown = $state(0);
	let devOtp = $state<string | null>(null);
	let cooldownTimer: ReturnType<typeof setInterval> | null = null;

	function startCooldown(seconds: number) {
		if (cooldownTimer) clearInterval(cooldownTimer);
		cooldown = Math.max(0, seconds);
		if (cooldown <= 0) return;
		cooldownTimer = setInterval(() => {
			if (cooldown <= 1) {
				cooldown = 0;
				if (cooldownTimer) clearInterval(cooldownTimer);
				cooldownTimer = null;
			} else {
				cooldown -= 1;
			}
		}, 1000);
	}

	$effect(() => {
		if (!email && data.initialEmail) {
			email = data.initialEmail;
		}
	});

	$effect(() => {
		if (form?.email) {
			email = form.email;
		}
		if (form?.step === 'verify') {
			step = 'verify';
		} else if (form?.step === 'request') {
			step = 'request';
		}
		if (typeof form?.cooldownSeconds === 'number' && form.cooldownSeconds > 0) {
			startCooldown(form.cooldownSeconds);
		}
		if (form && 'devOtp' in form) {
			devOtp = form.devOtp ?? null;
		}
	});

	onDestroy(() => {
		if (cooldownTimer) clearInterval(cooldownTimer);
	});
</script>

<svelte:head>
	<title>Verifikasi OTP | LyfeeAX UNESA</title>
</svelte:head>

<div class="auth-wrap">
	<section class="auth-card" aria-labelledby="forgot-title">
		<h1 id="forgot-title" class="auth-title-row">
			<AxIcon name={step === 'request' ? 'mail' : 'key-shield'} size={20} />
			<span>{step === 'request' ? 'Lupa Password' : 'Verifikasi Kode OTP'}</span>
		</h1>
		<p class="auth-subtitle">
			{#if step === 'request'}
				Masukkan email akun UNESA Anda untuk menerima kode OTP 6 digit.
			{:else}
				Masukkan kode OTP 6 digit yang dikirim ke <strong>{email}</strong> sebelum membuat password baru.
			{/if}
		</p>

		{#if form?.error}
			<div class="alert alert-error" role="alert">{form.error}</div>
		{:else if data.expired}
			<div class="alert alert-error" role="alert">
				Sesi verifikasi sudah kedaluwarsa. Silakan minta dan verifikasi kode OTP lagi.
			</div>
		{:else if form?.success}
			<div class="alert alert-success" role="status">{form.success}</div>
		{/if}

		{#if devOtp}
			<div class="otp-dev-box" role="status">
				<span>Email pengirim belum dikonfigurasi. Kode OTP sementara:</span>
				<strong class="font-mono">{devOtp}</strong>
			</div>
		{/if}

		{#if step === 'request'}
			<form
				method="POST"
				action="?/requestOtp"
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
					id="reset-email"
					label="Email Kampus"
					type="email"
					autocomplete="email"
					bind:value={email}
					placeholder="nama@mhs.unesa.ac.id"
					required
				/>

				<button type="submit" class="btn btn-primary submit-btn" disabled={loading}>
					<AxIcon name="mail" size={16} />
					<span>{loading ? 'Mengirim OTP...' : 'Kirim Kode OTP'}</span>
				</button>
			</form>
		{:else}
			<form
				method="POST"
				action="?/verifyOtp"
				class="auth-form"
				use:enhance={() => {
					loading = true;
					return async ({ update }) => {
						await update({ reset: false });
						loading = false;
					};
				}}
			>
				<input type="hidden" name="reset-email" value={email} />

				<div class="field">
					<label for="reset-otp">Kode OTP (6 Digit)</label>
					<input
						id="reset-otp"
						name="reset-otp"
						type="text"
						inputmode="numeric"
						maxlength="6"
						autocomplete="one-time-code"
						bind:value={otp}
						placeholder="123456"
						required
					/>
				</div>

				<button type="submit" class="btn btn-primary submit-btn" disabled={loading}>
					<AxIcon name="key-shield" size={16} />
					<span>{loading ? 'Memeriksa OTP...' : 'Verifikasi OTP'}</span>
				</button>
			</form>

			<div class="otp-secondary-actions">
				<form
					method="POST"
					action="?/requestOtp"
					use:enhance={() => {
						resending = true;
						return async ({ update }) => {
							await update({ reset: false });
							resending = false;
						};
					}}
				>
					<input type="hidden" name="reset-email" value={email} />
					<button
						type="submit"
						class="btn btn-outline btn-sm"
						disabled={resending || cooldown > 0}
					>
						{#if resending}
							Mengirim ulang...
						{:else if cooldown > 0}
							Kirim ulang OTP ({cooldown} dtk)
						{:else}
							Kirim Ulang OTP
						{/if}
					</button>
				</form>

				<button
					type="button"
					class="btn-link"
					onclick={() => {
						step = 'request';
						otp = '';
						devOtp = null;
					}}
				>
					Ganti email
				</button>
			</div>
		{/if}

		<p class="auth-footer">
			Sudah ingat password Anda? <a href="/login">Kembali ke Masuk</a>
		</p>
	</section>
</div>

<style>
	.alert {
		margin-bottom: 14px;
	}

	.otp-dev-box {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
		padding: 10px 14px;
		margin-bottom: 14px;
		border-radius: var(--radius-sm);
		background-color: var(--brand-cobalt-soft);
		border: 1px solid color-mix(in srgb, var(--brand-cobalt) 45%, transparent);
		font-size: 0.84rem;
		color: var(--text-primary);
	}

	.otp-dev-box strong {
		font-size: 1.08rem;
		letter-spacing: 0.14em;
		color: var(--brand-cobalt);
	}

	.field {
		display: flex;
		flex-direction: column;
		gap: 6px;
		width: 100%;
	}

	.field label {
		font-size: 0.88rem;
		font-weight: 500;
		color: var(--color-text);
	}

	.field input {
		width: 100%;
		min-height: 44px;
		padding: 10px 14px;
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-sm);
		background-color: var(--bg-surface);
		font-family: var(--font-mono, monospace);
		font-size: 1.15rem;
		letter-spacing: 0.24em;
		text-align: center;
		color: var(--text-primary);
	}

	.submit-btn {
		width: 100%;
	}

	.auth-title-row {
		display: inline-flex;
		align-items: center;
		gap: 9px;
	}

	.otp-secondary-actions {
		margin-top: 14px;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
		flex-wrap: wrap;
	}

	.btn-link {
		min-height: 44px;
		padding: 6px 4px;
		border: 0;
		background: transparent;
		color: var(--brand-cobalt);
		font-family: inherit;
		font-size: 0.86rem;
		font-weight: 600;
		cursor: pointer;
	}

	.btn-link:hover {
		text-decoration: underline;
	}
</style>
