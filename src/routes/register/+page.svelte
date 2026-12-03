<script>
	import FormField from '#lib/components/FormField.svelte';

	let nama = $state('');
	let email = $state('');
	let telepon = $state('');
	let tanggalLahir = $state('');
	let gender = $state('Pria');
	let password = $state('');
	let ulangiPassword = $state('');

	let errorMsg = $state('');
	let successMsg = $state('');

	/** @param {SubmitEvent} event */
	function handleRegister(event) {
		event.preventDefault();
		errorMsg = '';
		successMsg = '';

		if (!nama.trim() || !email.trim() || !telepon.trim() || !tanggalLahir) {
			errorMsg = 'Lengkapi seluruh data diri pada formulir.';
			return;
		}

		if (password.length < 6) {
			errorMsg = 'Password minimal 6 karakter.';
			return;
		}

		if (password !== ulangiPassword) {
			errorMsg = 'Konfirmasi password tidak sama.';
			return;
		}

		successMsg = 'Data pendaftaran valid. Penyimpanan ke database siap disambungkan di +page.server.js.';
	}
</script>

<svelte:head>
	<title>Daftar Akun | AX Class System UNESA</title>
</svelte:head>

<div class="auth-wrap">
	<section class="auth-card" aria-labelledby="register-title">
		<h1 id="register-title">Daftar Akun</h1>
		<p class="auth-subtitle">Buat akun baru untuk mengajukan peminjaman ruang kelas.</p>

		{#if errorMsg}
			<div class="alert alert-error" role="alert">{errorMsg}</div>
		{/if}

		{#if successMsg}
			<div class="alert alert-success" role="status">{successMsg}</div>
		{/if}

		<form class="auth-form" onsubmit={handleRegister}>
			<FormField
				id="reg-nama"
				label="Nama Lengkap"
				bind:value={nama}
				placeholder="Masukkan nama lengkap"
				required
			/>

			<FormField
				id="reg-email"
				label="Email"
				type="email"
				bind:value={email}
				placeholder="nama@unesa.ac.id"
				required
			/>

			<FormField
				id="reg-telepon"
				label="No Telp / WA"
				type="tel"
				bind:value={telepon}
				placeholder="08xxxxxxxxxx"
				required
			/>

			<div class="form-row">
				<FormField
					id="reg-tanggal"
					label="Tanggal Lahir"
					type="date"
					bind:value={tanggalLahir}
					required
				/>

				<fieldset class="gender-group">
					<legend>Jenis Kelamin</legend>
					<div class="gender-options">
						<label>
							<input type="radio" name="gender" value="Pria" bind:group={gender} />
							<span>Pria</span>
						</label>
						<label>
							<input type="radio" name="gender" value="Wanita" bind:group={gender} />
							<span>Wanita</span>
						</label>
					</div>
				</fieldset>
			</div>

			<FormField
				id="reg-password"
				label="Password"
				type="password"
				bind:value={password}
				placeholder="Minimal 6 karakter"
				required
			/>

			<FormField
				id="reg-ulangi-password"
				label="Ulangi Password"
				type="password"
				bind:value={ulangiPassword}
				placeholder="Ketik ulang password"
				required
			/>

			<button type="submit" class="btn btn-primary submit-btn">Buat Akun</button>
		</form>

		<p class="auth-footer">
			Sudah punya akun? <a href="/login">Masuk di sini</a>
		</p>
	</section>
</div>

<style>
	.alert {
		margin-bottom: 16px;
	}

	.form-row {
		display: grid;
		grid-template-columns: 1fr auto;
		gap: 14px;
		align-items: end;
	}

	.gender-group {
		border: none;
		padding: 0;
	}

	.gender-group legend {
		font-size: 0.88rem;
		font-weight: 500;
		margin-bottom: 6px;
	}

	.gender-options {
		display: flex;
		align-items: center;
		gap: 16px;
		min-height: 44px;
	}

	.gender-options label {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		font-size: 0.9rem;
		min-height: 44px;
	}

	.gender-options input {
		width: 18px;
		height: 18px;
		accent-color: var(--color-primary);
	}

	.submit-btn {
		width: 100%;
	}

	@media (max-width: 560px) {
		.form-row {
			grid-template-columns: 1fr;
		}
	}
</style>
