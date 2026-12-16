<script lang="ts">
	import { enhance } from '$app/forms';
	import FormField from '#lib/components/FormField.svelte';

	let { data, form } = $props();

	let peran = $state<'dosen' | 'admin'>('dosen');
	let prodi = $state('Teknik Informatika');
	let loading = $state(false);
</script>

<svelte:head>
	<title>Pilih Peran Staff UNESA | LyfeeAX</title>
</svelte:head>

<div class="auth-wrap">
	<section class="auth-card" aria-labelledby="role-title">
		<h1 id="role-title">Pilih Peran Akun UNESA</h1>
		<p class="auth-subtitle">
			Akun <strong>{data.name}</strong> (<span class="font-mono">{data.email}</span>) terverifikasi
			menggunakan email institusi <code class="font-mono">@unesa.ac.id</code>. Pilih peran Anda di
			Gedung A10:
		</p>

		{#if form?.error}
			<div class="alert alert-error" role="alert">{form.error}</div>
		{/if}

		<form
			method="POST"
			class="auth-form"
			use:enhance={() => {
				loading = true;
				return async ({ update }) => {
					await update();
					loading = false;
				};
			}}
		>
			<div class="role-options" role="radiogroup" aria-label="Pilihan peran akun staff">
				<label class="role-card" class:is-selected={peran === 'dosen'}>
					<input type="radio" name="peran" value="dosen" bind:group={peran} />
					<div class="role-card__body">
						<strong>Dosen Pengampu</strong>
						<span>Mengelola persetujuan peminjaman kelas, jadwal kuliah, dan tiket fasilitas.</span>
					</div>
				</label>

				<label class="role-card" class:is-selected={peran === 'admin'}>
					<input type="radio" name="peran" value="admin" bind:group={peran} />
					<div class="role-card__body">
						<strong>Admin / Staff Tata Usaha</strong>
						<span>Mengelola persetujuan ruang, sewa Auditorium, dan administrasi Gedung A10.</span>
					</div>
				</label>
			</div>

			<FormField
				id="staff-prodi"
				name="prodi"
				label="Program Studi / Unit"
				autocomplete="organization"
				bind:value={prodi}
				placeholder="Teknik Informatika"
				required
			/>

			<button type="submit" class="btn btn-primary submit-btn" disabled={loading}>
				{loading ? 'Menyimpan peran...' : 'Simpan Role & Masuk'}
			</button>
		</form>

		<p class="auth-footer">
			Bukan akun yang dimaksud? <a href="/login">Kembali ke halaman masuk</a>
		</p>
	</section>
</div>

<style>
	.alert {
		margin-bottom: 16px;
	}

	.role-options {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}

	.role-card {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		gap: 12px;
		align-items: start;
		min-height: 44px;
		padding: 12px 14px;
		border: 1.5px solid var(--border-subtle);
		border-radius: var(--radius-sm);
		background: var(--bg-surface);
		cursor: pointer;
		transition:
			border-color 140ms ease,
			background-color 140ms ease;
	}

	.role-card.is-selected {
		border-color: var(--brand-cobalt);
		background: var(--brand-cobalt-soft);
	}

	.role-card input {
		margin-top: 3px;
		width: 18px;
		height: 18px;
		accent-color: var(--brand-cobalt);
	}

	.role-card__body {
		display: flex;
		flex-direction: column;
		gap: 3px;
	}

	.role-card__body strong {
		font-size: 0.92rem;
		color: var(--text-primary);
	}

	.role-card__body span {
		font-size: 0.8rem;
		line-height: 1.45;
		color: var(--text-secondary);
	}

	.submit-btn {
		width: 100%;
	}
</style>
