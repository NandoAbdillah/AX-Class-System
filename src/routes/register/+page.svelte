<script>
	import { enhance } from '$app/forms';
	import FormField from '#lib/components/FormField.svelte';

	let { form } = $props();

	let nama = $state('');
	let email = $state('');
	let prodi = $state('Teknik Informatika');
	let password = $state('');
	let ulangiPassword = $state('');
	let loading = $state(false);
</script>

<svelte:head>
	<title>Daftar Akun | AX Class System UNESA</title>
</svelte:head>

<div class="auth-wrap">
	<section class="auth-card" aria-labelledby="register-title">
		<h1 id="register-title">Daftar Akun</h1>
		<p class="auth-subtitle">
			Password akan di-hash sebelum disimpan ke tabel <code>pengguna</code> di PostgreSQL Neon.
		</p>

		{#if form?.error}
			<div class="alert alert-error" role="alert">{form.error}</div>
		{/if}

		{#if form?.success}
			<div class="alert alert-success" role="status">{form.success}</div>
		{/if}

		<form
			method="POST"
			class="auth-form"
			use:enhance={() => {
				loading = true;
				return async ({ result, update }) => {
					await update();
					loading = false;
					if (result.type === 'success') {
						nama = '';
						email = '';
						password = '';
						ulangiPassword = '';
					}
				};
			}}
		>
			<FormField
				id="reg-nama"
				label="Nama Lengkap"
				bind:value={nama}
				placeholder="Masukkan nama lengkap"
				required
			/>

			<FormField
				id="reg-email"
				label="Email Kampus"
				type="email"
				bind:value={email}
				placeholder="nama@mhs.unesa.ac.id"
				required
			/>

			<div class="field">
				<label for="peran">Peran</label>
				<select id="peran" name="peran">
					<option value="mahasiswa">Mahasiswa</option>
					<option value="pj">PJ Kelas</option>
					<option value="dosen">Dosen</option>
					<option value="admin">Admin TU</option>
				</select>
			</div>

			<FormField
				id="reg-prodi"
				label="Program Studi"
				bind:value={prodi}
				placeholder="Teknik Informatika"
				required
			/>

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

			<button type="submit" class="btn btn-primary submit-btn" disabled={loading}>
				{loading ? 'Menyimpan akun...' : 'Buat Akun'}
			</button>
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

	.field {
		display: flex;
		flex-direction: column;
		gap: 6px;
	}

	.field label {
		font-size: 0.88rem;
		font-weight: 500;
	}

	select {
		width: 100%;
		min-height: 44px;
		padding: 10px 12px;
		border: 1px solid var(--color-border);
		border-radius: var(--radius-sm);
		background-color: #ffffff;
		font-family: inherit;
		font-size: 0.92rem;
		color: var(--color-text);
	}

	.submit-btn {
		width: 100%;
	}
</style>
