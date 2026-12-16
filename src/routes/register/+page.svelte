<script lang="ts">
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
	<title>Daftar Akun | LyfeeAX UNESA</title>
</svelte:head>

<div class="auth-wrap">
	<section class="auth-card" aria-labelledby="register-title">
		<h1 id="register-title">Daftar Akun Warga A10</h1>
		<p class="auth-subtitle">
			Pilih kelompok peran sesuai tugas Anda: Mahasiswa / PJ Kelas untuk aktivitas perkuliahan,
			atau Dosen / Admin TU untuk pengelola ruang Gedung A10.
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
				autocomplete="name"
				bind:value={nama}
				placeholder="Masukkan nama lengkap sesuai SIAKAD"
				required
			/>

			<FormField
				id="reg-email"
				label="Email Kampus"
				type="email"
				autocomplete="email"
				bind:value={email}
				placeholder="nama@mhs.unesa.ac.id"
				required
			/>

			<div class="field">
				<label for="peran">Peran di Gedung A10</label>
				<select id="peran" name="peran">
					<option value="mahasiswa">Mahasiswa / Penyewa Ruang</option>
					<option value="pj">Penanggung Jawab (PJ) Kelas</option>
					<option value="dosen">Pengelola (Dosen Pengampu)</option>
					<option value="admin">Pengelola (Admin Tata Usaha)</option>
				</select>
			</div>

			<FormField
				id="reg-prodi"
				label="Program Studi / Unit"
				autocomplete="organization"
				bind:value={prodi}
				placeholder="Teknik Informatika"
				required
			/>

			<FormField
				id="reg-password"
				label="Password"
				type="password"
				autocomplete="new-password"
				bind:value={password}
				placeholder="Minimal 6 karakter"
				required
			/>

			<FormField
				id="reg-ulangi-password"
				label="Ulangi Password"
				type="password"
				autocomplete="new-password"
				bind:value={ulangiPassword}
				placeholder="Ketik ulang password"
				required
			/>

			<button type="submit" class="btn btn-primary submit-btn" disabled={loading}>
				{loading ? 'Menyimpan akun...' : 'Buat Akun LyfeeAX'}
			</button>
		</form>

		<p class="auth-footer">
			Sudah terdaftar? <a href="/login">Masuk ke akun</a>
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
		font-size: 0.86rem;
		font-weight: 600;
		color: var(--text-secondary);
	}

	select {
		width: 100%;
		min-height: 44px;
		padding: 10px 12px;
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-sm);
		background-color: var(--bg-surface);
		font-family: inherit;
		font-size: 0.9rem;
		color: var(--text-primary);
	}

	select:focus {
		border-color: var(--brand-cobalt);
	}

	.submit-btn {
		width: 100%;
	}
</style>
