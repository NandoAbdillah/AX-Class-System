<script>
	import FormField from '#lib/components/FormField.svelte';

	let email = $state('');
	let password = $state('');
	let showPassword = $state(false);
	let errorMsg = $state('');
	let successMsg = $state('');

	/** @param {SubmitEvent} event */
	function handleLogin(event) {
		event.preventDefault();
		errorMsg = '';
		successMsg = '';

		if (!email.trim() || !password) {
			errorMsg = 'Email dan password wajib diisi.';
			return;
		}

		if (password.length < 6) {
			errorMsg = 'Password minimal 6 karakter.';
			return;
		}

		successMsg = 'Data masuk valid. Autentikasi server siap disambungkan di +page.server.js.';
	}
</script>

<svelte:head>
	<title>Masuk | AX Class System UNESA</title>
</svelte:head>

<div class="auth-wrap">
	<section class="auth-card" aria-labelledby="login-title">
		<h1 id="login-title">Masuk</h1>
		<p class="auth-subtitle">Gunakan akun kampus Anda untuk mengakses layanan booking ruang.</p>

		{#if errorMsg}
			<div class="alert alert-error" role="alert">{errorMsg}</div>
		{/if}

		{#if successMsg}
			<div class="alert alert-success" role="status">{successMsg}</div>
		{/if}

		<form class="auth-form" onsubmit={handleLogin}>
			<FormField
				id="login-email"
				label="Email"
				type="email"
				bind:value={email}
				placeholder="nama@unesa.ac.id"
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

			<button type="submit" class="btn btn-primary submit-btn">Masuk</button>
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
