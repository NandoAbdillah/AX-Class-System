<script lang="ts">
	import { enhance } from '$app/forms';
	import { OFFICIAL_PRODI, PRODI_SHORT } from '#lib/prodi.js';
	import { JTIF_LOGO, PRODI_LOGOS } from '#lib/prodiLogos.js';
	import ProdiBadge from '#lib/components/ProdiBadge.svelte';
	import FormField from '#lib/components/FormField.svelte';
	import ChibiMiniAvatar from '#lib/components/lyfeeax/ChibiMiniAvatar.svelte';
	import { ROLE_LABELS, defaultHomeForRole } from '#lib/roles.js';
	import { campusUi } from '#lib/stores/campusUi.svelte.ts';
	import AxIcon from '#lib/components/AxIcon.svelte';

	let { data, form } = $props();

	let nama = $state('');
	let savingName = $state(false);
	let academicProdi = $state<string>(OFFICIAL_PRODI[0]);
	let academicKelas = $state('');
	let savingAcademic = $state(false);
	let dosenProdiAjar = $state<string[]>([...OFFICIAL_PRODI]);
	let dosenMatkulMode = $state<'semua' | 'pilih'>('semua');
	let dosenMatkulAjar = $state<string[]>([]);
	let savingDosenScope = $state(false);

	let passwordLama = $state('');
	let passwordBaru = $state('');
	let konfirmasiPassword = $state('');
	let showPassword = $state(false);
	let savingPassword = $state(false);

	let showDeleteConfirm = $state(false);
	let konfirmasiHapus = $state('');
	let passwordHapus = $state('');
	let deletingAccount = $state(false);

	$effect(() => {
		nama = data.profile.nama_lengkap;
		academicProdi = OFFICIAL_PRODI.includes(data.profile.prodi as (typeof OFFICIAL_PRODI)[number])
			? data.profile.prodi
			: OFFICIAL_PRODI[0];
		academicKelas = data.profile.kelas_asal ?? '';
		dosenProdiAjar =
			Array.isArray(data.profile.prodi_ajar) && data.profile.prodi_ajar.length > 0
				? [...data.profile.prodi_ajar]
				: [...OFFICIAL_PRODI];
		const initialMatkul = Array.isArray(data.profile.matkul_ajar) ? data.profile.matkul_ajar : [];
		dosenMatkulMode = initialMatkul.length === 0 ? 'semua' : 'pilih';
		dosenMatkulAjar = [...initialMatkul];
	});

	const filteredKelas = $derived(
		(data.kelasOptions ?? []).filter((k: { prodi: string; nama_kelas: string }) => k.prodi === academicProdi)
	);

	const filteredDosenMatkul = $derived(
		(data.matkulOptions ?? []).filter((m: { prodi: string; kode_matkul: string; nama_matkul: string }) =>
			dosenProdiAjar.includes(m.prodi)
		)
	);

	$effect(() => {
		if (
			academicKelas &&
			!filteredKelas.some((k: { nama_kelas: string }) => k.nama_kelas === academicKelas)
		) {
			academicKelas = filteredKelas[0]?.nama_kelas ?? '';
		}
	});

	function toggleDosenProdi(item: string) {
		if (dosenProdiAjar.includes(item)) {
			if (dosenProdiAjar.length > 1) {
				dosenProdiAjar = dosenProdiAjar.filter((p) => p !== item);
			}
		} else {
			dosenProdiAjar = [...dosenProdiAjar, item];
		}
	}

	function toggleDosenMatkul(kode: string) {
		if (dosenMatkulAjar.includes(kode)) {
			dosenMatkulAjar = dosenMatkulAjar.filter((c) => c !== kode);
		} else {
			dosenMatkulAjar = [...dosenMatkulAjar, kode];
		}
	}

	$effect(() => {
		if (form?.section === 'delete' && form?.error) {
			showDeleteConfirm = true;
		}
	});

	const roleText = $derived(ROLE_LABELS[data.profile.peran] ?? data.profile.peran);
	const homeHref = $derived(defaultHomeForRole(data.profile.peran));
</script>

<svelte:head>
	<title>Edit Profil | LyfeeAX UNESA</title>
</svelte:head>

<div class="container profile-page">
	<section class="profile-summary" aria-labelledby="profile-title">
		<div class="profile-summary__main">
			<ChibiMiniAvatar config={data.profile.avatar_config} size={64} cropBust />
			<div class="profile-summary__info">
				<div class="profile-summary__badges">
					<span class="role-badge">{roleText}</span>
					<span class="xp-badge font-mono">{data.profile.xp ?? 0} XP</span>
				</div>
				<h1 id="profile-title">{data.profile.nama_lengkap}</h1>
				<p class="profile-summary__meta">
					<span>{data.profile.email}</span>
					<span aria-hidden="true">·</span>
					{#if data.profile.peran === 'dosen'}
						<span class="dosen-prodi-summary">
							<img src={JTIF_LOGO} alt="Logo JTIF" width="16" height="16" data-a11y-keep="true" />
							<span>
								Prodi Diajar: {(data.profile.prodi_ajar ?? []).map((p: string) => PRODI_SHORT[p] ?? p).join(', ')}
							</span>
						</span>
					{:else}
						<ProdiBadge prodi={data.profile.prodi} size={18} />
						{#if data.profile.kelas_asal}
							<span>· Kelas {data.profile.kelas_asal}</span>
						{/if}
					{/if}
				</p>
			</div>
		</div>
		<div class="profile-summary__actions">
			<button
				type="button"
				class="btn btn-outline btn-sm profile-summary__back"
				data-tour="profil-tour"
				onclick={() => (campusUi.walkthroughOpen = true)}
			>
				<AxIcon name="compass" size={15} />
				<span>Panduan Fitur</span>
			</button>
			<a href={homeHref} class="btn btn-outline btn-sm profile-summary__back">
				<AxIcon name="arrow-left" size={15} />
				<span>Kembali ke Beranda</span>
			</a>
		</div>
	</section>

	<div class="profile-grid">
		<section class="profile-card" data-tour="profil-name" aria-labelledby="edit-name-title">
			<h2 id="edit-name-title" class="card-heading">
				<AxIcon name="user-edit" size={18} class="card-heading__icon" />
				<span>Edit Nama Profil</span>
			</h2>
			<p class="profile-card__sub">
				Nama ini ditampilkan di bilah navigasi, peminjaman ruang, check-in kelas, dan AX Feed.
			</p>

			{#if form?.section === 'name' && form?.error}
				<div class="alert alert-error" role="alert">{form.error}</div>
			{:else if form?.section === 'name' && form?.success}
				<div class="alert alert-success" role="status">{form.success}</div>
			{/if}

			<form
				method="POST"
				action="?/updateName"
				class="profile-form"
				use:enhance={() => {
					savingName = true;
					return async ({ update }) => {
						await update({ reset: false });
						savingName = false;
					};
				}}
			>
				<FormField
					id="profil-nama"
					label="Nama Lengkap"
					autocomplete="name"
					bind:value={nama}
					placeholder="Masukkan nama lengkap"
					required
				/>

				<div class="profile-meta-note">
					<span>Email: <strong>{data.profile.email}</strong></span>
					<span>Peran: <strong>{roleText}</strong></span>
				</div>

				<button type="submit" class="btn btn-primary submit-btn" disabled={savingName}>
					{savingName ? 'Menyimpan...' : 'Simpan Nama'}
				</button>
			</form>
		</section>

		<section class="profile-card" data-tour="profil-password" aria-labelledby="edit-password-title">
			<h2 id="edit-password-title" class="card-heading">
				<AxIcon name="lock-key" size={18} class="card-heading__icon" />
				<span>{data.hasPassword ? 'Ubah Password' : 'Buat Password Akun'}</span>
			</h2>
			<p class="profile-card__sub">
				{#if data.hasPassword}
					Masukkan password saat ini lalu tentukan password baru minimal 6 karakter.
				{:else}
					Akun Google Anda belum memiliki password login email. Anda dapat membuat password baru di sini.
				{/if}
			</p>

			{#if form?.section === 'password' && form?.error}
				<div class="alert alert-error" role="alert">{form.error}</div>
			{:else if form?.section === 'password' && form?.success}
				<div class="alert alert-success" role="status">{form.success}</div>
			{/if}

			<form
				method="POST"
				action="?/updatePassword"
				class="profile-form"
				use:enhance={() => {
					savingPassword = true;
					return async ({ result, update }) => {
						await update();
						savingPassword = false;
						if (result.type === 'success') {
							passwordLama = '';
							passwordBaru = '';
							konfirmasiPassword = '';
						}
					};
				}}
			>
				{#if data.hasPassword}
					<FormField
						id="profil-password-lama"
						label="Password Saat Ini"
						type={showPassword ? 'text' : 'password'}
						autocomplete="current-password"
						bind:value={passwordLama}
						placeholder="Masukkan password saat ini"
						required
					/>
				{/if}

				<FormField
					id="profil-password-baru"
					label="Password Baru"
					type={showPassword ? 'text' : 'password'}
					autocomplete="new-password"
					bind:value={passwordBaru}
					placeholder="Minimal 6 karakter"
					required
				/>

				<FormField
					id="profil-konfirmasi-password"
					label="Konfirmasi Password Baru"
					type={showPassword ? 'text' : 'password'}
					autocomplete="new-password"
					bind:value={konfirmasiPassword}
					placeholder="Ulangi password baru"
					required
				/>

				<div class="password-aux-row">
					<label class="toggle-row">
						<input type="checkbox" bind:checked={showPassword} />
						<span>Tampilkan password</span>
					</label>
					{#if data.hasPassword}
						<a
							href={`/lupa-password?email=${encodeURIComponent(data.profile.email)}`}
							class="forgot-link"
						>
							<AxIcon name="lock-key" size={14} />
							<span>Lupa password?</span>
						</a>
					{/if}
				</div>

				<button type="submit" class="btn btn-primary submit-btn" disabled={savingPassword}>
					{savingPassword
						? 'Menyimpan...'
						: data.hasPassword
							? 'Perbarui Password'
							: 'Buat Password'}
				</button>
			</form>
		</section>
	</div>

	<section class="profile-card" aria-labelledby="academic-scope-title">
		{#if data.profile.peran === 'dosen'}
			<h2 id="academic-scope-title" class="card-heading">
				<AxIcon name="graduation" size={18} class="card-heading__icon" />
				<span>Prodi &amp; Mata Kuliah yang Diajar</span>
			</h2>
			<p class="profile-card__sub">
				Dosen dapat mengampu hingga 3 prodi sekaligus. Persetujuan booking di Dashboard akan otomatis disaring sesuai pilihan ini (mode testing: seluruh prodi &amp; matkul aktif).
			</p>

			{#if form?.section === 'dosen_scope' && form?.error}
				<div class="alert alert-error" role="alert">{form.error}</div>
			{:else if form?.section === 'dosen_scope' && form?.success}
				<div class="alert alert-success" role="status">{form.success}</div>
			{/if}

			<form
				method="POST"
				action="?/updateDosenScope"
				class="profile-form"
				use:enhance={() => {
					savingDosenScope = true;
					return async ({ update }) => {
						await update({ reset: false });
						savingDosenScope = false;
					};
				}}
			>
				<div class="scope-grid">
					{#each OFFICIAL_PRODI as item (item)}
						<label class="toggle-chip">
							<input
								type="checkbox"
								name="prodi_ajar"
								value={item}
								checked={dosenProdiAjar.includes(item)}
								onchange={() => toggleDosenProdi(item)}
							/>
							<img
								src={PRODI_LOGOS[item]}
								alt={`Logo ${item}`}
								width="20"
								height="20"
								loading="lazy"
								decoding="async"
								data-a11y-keep="true"
							/>
							<span>{PRODI_SHORT[item]} · {item}</span>
						</label>
					{/each}
				</div>

				<div class="scope-mode-row">
					<label class="toggle-row">
						<input type="radio" name="mode_matkul" value="semua" bind:group={dosenMatkulMode} />
						<span>Pantau semua mata kuliah pada prodi terpilih (Mode Testing)</span>
					</label>
					<label class="toggle-row">
						<input type="radio" name="mode_matkul" value="pilih" bind:group={dosenMatkulMode} />
						<span>Batasi ke mata kuliah tertentu</span>
					</label>
				</div>

				{#if dosenMatkulMode === 'pilih'}
					<div class="scope-grid">
						{#each filteredDosenMatkul as mk (`${mk.prodi}-${mk.kode_matkul}`)}
							<label class="toggle-chip">
								<input
									type="checkbox"
									name="matkul_ajar"
									value={mk.kode_matkul}
									checked={dosenMatkulAjar.includes(mk.kode_matkul)}
									onchange={() => toggleDosenMatkul(mk.kode_matkul)}
								/>
								{#if PRODI_LOGOS[mk.prodi]}
									<img
										src={PRODI_LOGOS[mk.prodi]}
										alt={`Logo ${mk.prodi}`}
										width="18"
										height="18"
										loading="lazy"
										decoding="async"
										data-a11y-keep="true"
									/>
								{/if}
								<span>
									<strong>{mk.kode_matkul}</strong> · {mk.nama_matkul} ({PRODI_SHORT[mk.prodi] ?? mk.prodi})
								</span>
							</label>
						{/each}
					</div>
				{/if}

				<button type="submit" class="btn btn-primary submit-btn" disabled={savingDosenScope}>
					{savingDosenScope ? 'Menyimpan...' : 'Simpan Cakupan Dosen'}
				</button>
			</form>
		{:else}
			<h2 id="academic-scope-title" class="card-heading">
				<AxIcon name="graduation" size={18} class="card-heading__icon" />
				<span>Program Studi &amp; Kelas Asal</span>
			</h2>
			<p class="profile-card__sub">
				Setiap mahasiswa/PJ hanya terhubung ke 1 program studi resmi dan 1 kelas asal untuk pengajuan booking ruangan.
			</p>

			{#if form?.section === 'academic' && form?.error}
				<div class="alert alert-error" role="alert">{form.error}</div>
			{:else if form?.section === 'academic' && form?.success}
				<div class="alert alert-success" role="status">{form.success}</div>
			{/if}

			<form
				method="POST"
				action="?/updateAcademic"
				class="profile-form"
				use:enhance={() => {
					savingAcademic = true;
					return async ({ update }) => {
						await update({ reset: false });
						savingAcademic = false;
					};
				}}
			>
				<div class="academic-row">
					<div class="select-field">
						<div class="select-label-row">
							<label for="profil-prodi">Program Studi (1 Pilihan)</label>
							<ProdiBadge prodi={academicProdi} size={18} short />
						</div>
						<select id="profil-prodi" name="profil-prodi" bind:value={academicProdi} required>
							{#each OFFICIAL_PRODI as item (item)}
								<option value={item}>{item}</option>
							{/each}
						</select>
					</div>

					<div class="select-field">
						<label for="profil-kelas">Kelas Asal</label>
						<select
							id="profil-kelas"
							name="profil-kelas"
							bind:value={academicKelas}
							required={data.profile.peran === 'mahasiswa' || data.profile.peran === 'pj'}
						>
							{#if data.profile.peran !== 'mahasiswa' && data.profile.peran !== 'pj'}
								<option value="">Unit Tata Usaha / Pengelola</option>
							{/if}
							{#each filteredKelas as k (k.nama_kelas)}
								<option value={k.nama_kelas}>{k.nama_kelas}</option>
							{/each}
						</select>
					</div>
				</div>

				<button type="submit" class="btn btn-primary submit-btn" disabled={savingAcademic}>
					{savingAcademic ? 'Menyimpan...' : 'Simpan Prodi & Kelas'}
				</button>
			</form>
		{/if}
	</section>

	<section id="hapus-akun" class="profile-card profile-card--danger" aria-labelledby="delete-account-title">
		<div class="danger-head">
			<div>
				<h2 id="delete-account-title" class="card-heading">
					<AxIcon name="trash" size={18} />
					<span>Hapus Akun</span>
				</h2>
				<p class="profile-card__sub">
					Menghapus akun akan menghapus profil, sesi login, dan seluruh riwayat peminjaman Anda secara permanen.
				</p>
			</div>
			{#if data.profile.peran !== 'superadmin' && !showDeleteConfirm}
				<button
					type="button"
					class="btn btn-danger-outline"
					onclick={() => (showDeleteConfirm = true)}
				>
					Hapus Akun
				</button>
			{/if}
		</div>

		{#if data.profile.peran === 'superadmin'}
			<p class="profile-meta-note">
				Akun Superadmin tidak dapat dihapus sendiri untuk menjaga akses pengelolaan sistem.
			</p>
		{:else if showDeleteConfirm}
			{#if form?.section === 'delete' && form?.error}
				<div class="alert alert-error" role="alert">{form.error}</div>
			{/if}

			<form
				method="POST"
				action="?/deleteAccount"
				class="profile-form"
				use:enhance={() => {
					deletingAccount = true;
					return async ({ update }) => {
						await update({ reset: false });
						deletingAccount = false;
					};
				}}
			>
				<FormField
					id="profil-konfirmasi-hapus"
					label="Ketik HAPUS untuk konfirmasi"
					bind:value={konfirmasiHapus}
					placeholder="HAPUS"
					required
				/>

				{#if data.hasPassword}
					<FormField
						id="profil-password-hapus"
						label="Password Saat Ini"
						type="password"
						autocomplete="current-password"
						bind:value={passwordHapus}
						placeholder="Masukkan password Anda"
						required
					/>
				{/if}

				<div class="delete-actions">
					<button
						type="button"
						class="btn btn-outline"
						onclick={() => {
							showDeleteConfirm = false;
							konfirmasiHapus = '';
							passwordHapus = '';
						}}
					>
						Batal
					</button>
					<button
						type="submit"
						class="btn btn-danger"
						disabled={deletingAccount || konfirmasiHapus.trim().toUpperCase() !== 'HAPUS'}
					>
						{deletingAccount ? 'Menghapus Akun...' : 'Hapus Akun Permanen'}
					</button>
				</div>
			</form>
		{/if}
	</section>
</div>

<style>
	.profile-page {
		padding-top: 28px;
		padding-bottom: 96px;
		display: flex;
		flex-direction: column;
		gap: 20px;
	}

	.profile-summary {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 16px;
		flex-wrap: wrap;
		padding: 22px 24px;
		border-radius: var(--radius-lg);
		background-color: var(--bg-surface);
		border: 1.5px solid color-mix(in srgb, var(--accent-terracotta) 28%, var(--border-subtle));
		box-shadow: var(--shadow-drawer);
	}

	.profile-summary__main {
		display: flex;
		align-items: center;
		gap: 16px;
		min-width: 0;
	}

	.profile-summary__info {
		display: flex;
		flex-direction: column;
		gap: 4px;
		min-width: 0;
	}

	.profile-summary__info h1 {
		font-size: 1.45rem;
		overflow-wrap: anywhere;
	}

	.profile-summary__badges {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 8px;
	}

	.role-badge {
		padding: 3px 10px;
		border-radius: 999px;
		background-color: var(--brand-cobalt-soft);
		color: var(--brand-cobalt);
		font-size: 0.76rem;
		font-weight: 700;
	}

	.xp-badge {
		padding: 3px 8px;
		border-radius: var(--radius-xs);
		background-color: var(--accent-terracotta-soft);
		color: var(--accent-terracotta);
		font-size: 0.76rem;
		font-weight: 600;
	}

	.profile-summary__meta {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 6px;
		font-size: 0.88rem;
		color: var(--text-muted);
	}

	.profile-summary__actions {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 10px;
	}

	.profile-grid {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 20px;
	}

	.profile-card {
		min-width: 0;
		max-width: 100%;
		display: flex;
		flex-direction: column;
		gap: 14px;
		padding: 24px;
		border-radius: var(--radius-lg);
		background-color: var(--bg-surface);
		border: 1.5px solid var(--border-subtle);
		box-shadow: var(--shadow-drawer);
	}

	.profile-card h2 {
		font-size: 1.2rem;
	}

	.card-heading {
		display: inline-flex;
		align-items: center;
		gap: 8px;
	}

	:global(.card-heading__icon) {
		color: var(--accent-terracotta);
	}

	.profile-card__sub {
		font-size: 0.88rem;
		color: var(--text-muted);
	}

	.profile-form {
		display: flex;
		flex-direction: column;
		gap: 14px;
		margin-top: 2px;
	}

	.profile-meta-note {
		display: flex;
		flex-direction: column;
		gap: 4px;
		padding: 10px 12px;
		border-radius: var(--radius-sm);
		background-color: var(--bg-sunken);
		border: 1px solid var(--border-subtle);
		font-size: 0.84rem;
		color: var(--text-secondary);
		overflow-wrap: anywhere;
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

	.password-aux-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		flex-wrap: wrap;
	}

	.forgot-link {
		font-size: 0.86rem;
		font-weight: 600;
		color: var(--brand-cobalt);
		text-decoration: none;
		min-height: 44px;
		display: inline-flex;
		align-items: center;
		gap: 6px;
	}

	.forgot-link:hover {
		text-decoration: underline;
	}

	.submit-btn {
		width: 100%;
	}

	.profile-card--danger {
		border-color: color-mix(in srgb, var(--state-danger, #ef4444) 45%, var(--border-subtle));
	}

	.danger-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 16px;
		flex-wrap: wrap;
	}

	.danger-head h2 {
		color: var(--state-danger, #ef4444);
	}

	.btn-danger-outline {
		min-height: 42px;
		padding: 8px 16px;
		border-radius: var(--radius-sm);
		border: 1.5px solid color-mix(in srgb, var(--state-danger, #ef4444) 65%, transparent);
		background: transparent;
		color: var(--state-danger, #ef4444);
		font-family: inherit;
		font-size: 0.88rem;
		font-weight: 700;
		cursor: pointer;
	}

	.btn-danger-outline:hover {
		background-color: color-mix(in srgb, var(--state-danger, #ef4444) 14%, transparent);
	}

	.btn-danger {
		min-height: 44px;
		padding: 10px 18px;
		border-radius: var(--radius-sm);
		border: 1px solid var(--state-danger, #ef4444);
		background-color: var(--state-danger, #ef4444);
		color: #ffffff;
		font-family: inherit;
		font-size: 0.9rem;
		font-weight: 700;
		cursor: pointer;
	}

	.btn-danger:disabled {
		opacity: 0.55;
		cursor: not-allowed;
	}

	.delete-actions {
		display: flex;
		align-items: center;
		justify-content: flex-end;
		flex-wrap: wrap;
		gap: 10px;
	}

	@media (max-width: 768px) {
		.profile-grid,
		.academic-row {
			grid-template-columns: minmax(0, 1fr);
		}
	}

	.academic-row {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 14px;
	}

	.select-field {
		display: flex;
		flex-direction: column;
		gap: 6px;
	}

	.select-field label {
		font-size: 0.85rem;
		font-weight: 600;
		color: var(--text-secondary);
	}

	.select-field select {
		width: 100%;
		min-height: 44px;
		padding: 10px 12px;
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-sm);
		background-color: var(--bg-surface);
		color: var(--text-primary);
		font-family: inherit;
		font-size: 0.9rem;
	}

	.scope-grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
		gap: 10px;
	}

	.scope-mode-row {
		display: flex;
		flex-wrap: wrap;
		gap: 16px;
	}

	.toggle-chip {
		display: flex;
		align-items: center;
		gap: 10px;
		min-height: 44px;
		padding: 8px 12px;
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-sm);
		background-color: var(--bg-sunken);
		font-size: 0.86rem;
		color: var(--text-primary);
		cursor: pointer;
	}

	.toggle-chip input {
		width: 18px;
		height: 18px;
		accent-color: var(--brand-cobalt);
		flex-shrink: 0;
	}

	.toggle-chip img,
	.dosen-prodi-summary img {
		width: 20px;
		height: 20px;
		object-fit: contain;
		flex-shrink: 0;
	}

	.dosen-prodi-summary {
		display: inline-flex;
		align-items: center;
		gap: 6px;
	}

	.select-label-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
	}

	@media (max-width: 680px) {
		.profile-page {
			padding-top: 18px;
			padding-bottom: 104px;
			gap: 14px;
		}

		.profile-summary,
		.profile-card {
			padding: 18px 16px;
		}

		.profile-summary__actions {
			width: 100%;
		}

		.profile-summary__back {
			width: 100%;
			min-height: 44px;
		}

		.btn-danger-outline,
		.delete-actions > button {
			width: 100%;
			min-height: 44px;
		}
	}
</style>
