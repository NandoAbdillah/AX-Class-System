<script lang="ts">
	import { enhance } from '$app/forms';
	import { OFFICIAL_PRODI, PRODI_SHORT } from '#lib/prodi.js';
	import { JTIF_LOGO, PRODI_LOGOS, UNESA_LOGO } from '#lib/prodiLogos.js';
	import ProdiBadge from '#lib/components/ProdiBadge.svelte';
	import FormField from '#lib/components/FormField.svelte';
	import AxIcon from '#lib/components/AxIcon.svelte';

	let { data, form } = $props();

	let nama = $state('');
	let email = $state('');
	let peran = $state('mahasiswa');
	let prodi = $state<string>(OFFICIAL_PRODI[0]);
	let kelasAsal = $state('');
	let dosenProdi = $state<string[]>([...OFFICIAL_PRODI]);
	let password = $state('');
	let ulangiPassword = $state('');
	let loading = $state(false);

	const filteredKelas = $derived(
		(data.kelasOptions ?? []).filter((k: { prodi: string; nama_kelas: string }) => k.prodi === prodi)
	);

	$effect(() => {
		if (!filteredKelas.some((k: { nama_kelas: string }) => k.nama_kelas === kelasAsal)) {
			kelasAsal = filteredKelas[0]?.nama_kelas ?? '';
		}
	});

	function toggleDosenProdi(item: string) {
		if (dosenProdi.includes(item)) {
			if (dosenProdi.length > 1) {
				dosenProdi = dosenProdi.filter((p) => p !== item);
			}
		} else {
			dosenProdi = [...dosenProdi, item];
		}
	}
</script>

<svelte:head>
	<title>Daftar Akun | LyfeeAX UNESA</title>
</svelte:head>

<div class="auth-wrap">
	<section class="auth-card" aria-labelledby="register-title">
		<div class="auth-crests">
			<img src={UNESA_LOGO} alt="Logo UNESA" width="26" height="28" data-a11y-keep="true" />
			<img src={JTIF_LOGO} alt="Logo JTIF" width="26" height="25" data-a11y-keep="true" />
			<span class="auth-crests__label font-mono">JTIF UNESA · GEDUNG A10</span>
		</div>
		<h1 id="register-title" class="auth-title-row">
			<AxIcon name="user-plus" size={20} />
			<span>Daftar Akun Warga A10</span>
		</h1>
		<p class="auth-subtitle">
			Buat akun menggunakan email kampus UNESA.
		</p>

		{#if form?.error}
			<div class="alert alert-error" role="alert">{form.error}</div>
		{/if}

		{#if form?.success}
			<div class="alert alert-success" role="status">{form.success}</div>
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
				<span>Daftar / Masuk dengan Google UNESA</span>
			</a>

			<div class="auth-divider" aria-hidden="true">
				<span>atau daftar dengan email</span>
			</div>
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
				<select id="peran" name="peran" bind:value={peran}>
					<option value="mahasiswa">Mahasiswa / Penyewa Ruang</option>
					<option value="pj">Penanggung Jawab (PJ) Kelas</option>
					<option value="dosen">Pengelola (Dosen Pengampu)</option>
					<option value="admin">Pengelola (Admin Tata Usaha)</option>
				</select>
			</div>

			{#if peran === 'dosen'}
				<fieldset class="scope-box">
					<legend>Program Studi yang Diajar (1-3 Prodi)</legend>
					<p class="scope-hint">
						Default mode testing: seluruh 3 prodi aktif dan semua matkul dipantau. Anda bisa menyesuaikan nanti di Dashboard.
					</p>
					<div class="prodi-check-list">
						{#each OFFICIAL_PRODI as item (item)}
							<label class="prodi-check">
								<input
									type="checkbox"
									name="reg-prodi-ajar"
									value={item}
									checked={dosenProdi.includes(item)}
									onchange={() => toggleDosenProdi(item)}
								/>
								<img
									src={PRODI_LOGOS[item]}
									alt={`Logo ${item}`}
									width="22"
									height="22"
									loading="lazy"
									decoding="async"
									data-a11y-keep="true"
								/>
								<span>{PRODI_SHORT[item]} - {item}</span>
							</label>
						{/each}
					</div>
				</fieldset>
			{:else}
				<div class="field">
					<div class="field-head-inline">
						<label for="reg-prodi">Program Studi (Pilih 1 Prodi)</label>
						<ProdiBadge prodi={prodi} size={20} short />
					</div>
					<select id="reg-prodi" name="reg-prodi" bind:value={prodi} required>
						{#each OFFICIAL_PRODI as item (item)}
							<option value={item}>{item}</option>
						{/each}
					</select>
				</div>

				{#if peran === 'mahasiswa' || peran === 'pj'}
					<div class="field">
						<label for="reg-kelas-asal">Kelas Asal ({PRODI_SHORT[prodi]})</label>
						<select id="reg-kelas-asal" name="reg-kelas-asal" bind:value={kelasAsal} required>
							{#each filteredKelas as k (k.nama_kelas)}
								<option value={k.nama_kelas}>{k.nama_kelas}</option>
							{/each}
						</select>
						<p class="scope-hint">
							Mahasiswa/PJ hanya dapat mengajukan booking untuk kelas ini pada prodi {prodi}.
						</p>
					</div>
				{/if}
			{/if}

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
				<AxIcon name="user-plus" size={16} />
				<span>{loading ? 'Menyimpan akun...' : 'Buat Akun LyfeeAX'}</span>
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

	.auth-title-row {
		display: inline-flex;
		align-items: center;
		gap: 9px;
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

	.btn-google:hover {
		background: var(--bg-sunken);
		border-color: var(--border-strong);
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

	.scope-box {
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-sm);
		padding: 12px 14px;
		background: var(--bg-sunken);
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	.scope-box legend {
		padding: 0 6px;
		font-size: 0.84rem;
		font-weight: 700;
		color: var(--text-secondary);
	}

	.scope-hint {
		font-size: 0.78rem;
		color: var(--text-muted);
		line-height: 1.4;
		margin: 0;
	}

	.prodi-check-list {
		display: flex;
		flex-direction: column;
		gap: 6px;
	}

	.prodi-check {
		display: flex;
		align-items: center;
		gap: 10px;
		min-height: 44px;
		padding: 6px 10px;
		border-radius: var(--radius-xs);
		background: var(--bg-surface);
		border: 1px solid var(--border-subtle);
		font-size: 0.88rem;
		color: var(--text-primary);
		cursor: pointer;
	}

	.prodi-check input {
		width: 18px;
		height: 18px;
		accent-color: var(--brand-cobalt);
	}

	.prodi-check img {
		width: 22px;
		height: 22px;
		object-fit: contain;
		flex-shrink: 0;
	}

	.auth-crests {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		margin-bottom: 10px;
	}

	.auth-crests img {
		width: 26px;
		height: 26px;
		object-fit: contain;
	}

	.auth-crests__label {
		font-size: 0.72rem;
		font-weight: 700;
		color: var(--text-muted);
		letter-spacing: 0.06em;
	}

	.field-head-inline {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
	}
</style>
