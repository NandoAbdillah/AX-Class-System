<script lang="ts">
	import { enhance } from '$app/forms';
	import { ROLE_LABELS, canBookClass, isFacilityAdminRole, isManagerRole } from '#lib/roles.js';
	import ProdiBadge from '#lib/components/ProdiBadge.svelte';
	import FormField from '#lib/components/FormField.svelte';
	import AxIcon from '#lib/components/AxIcon.svelte';

	let { data, form } = $props();

	type FormMode = 'akademik' | 'sewa';

	let userSelectedMode = $state<FormMode | null>(null);
	const formMode = $derived<FormMode>(
		userSelectedMode ?? (data.user && !canBookClass(data.user.peran) ? 'sewa' : 'akademik')
	);
	let tanggal = $state(new Date().toISOString().slice(0, 10));
	let jamMulai = $state('08:00');
	let jamSelesai = $state('10:00');
	let jumlahMahasiswa = $state('36');
	let catatan = $state('');
	let namaAcara = $state('');
	let metodeBayar = $state('QRIS');
	let filterRuang = $state('semua');
	let cariMahasiswa = $state('');
	let loading = $state(false);

	const isManager = $derived(isManagerRole(data.user?.peran));
	const isFacilityAdmin = $derived(isFacilityAdminRole(data.user?.peran));
	const allowClassBooking = $derived(canBookClass(data.user?.peran));

	const bookableRooms = $derived(
		(data.ruang ?? []).filter(
			(r: Record<string, any>) =>
				r.tipe_ruang !== 'fasilitas' && r.tipe_ruang !== 'dosen' && Number(r.lantai) !== 2
		)
	);

	const rentableRooms = $derived(
		(data.ruang ?? []).filter(
			(r: Record<string, any>) =>
				(Number(r.tarif_sewa ?? 0) > 0 || r.tipe_ruang === 'auditorium') &&
				r.tipe_ruang !== 'fasilitas' &&
				r.tipe_ruang !== 'dosen' &&
				Number(r.lantai) !== 2
		)
	);

	const filteredBookings = $derived(
		filterRuang === 'semua'
			? data.peminjaman
			: data.peminjaman.filter((item: Record<string, any>) => item.kode_ruang === filterRuang)
	);

	const filteredStudents = $derived.by(() => {
		const q = cariMahasiswa.trim().toLowerCase();
		const list = (data.studentAccounts ?? []) as Array<{
			id_pengguna: number;
			email: string;
			nama_lengkap: string;
			peran: 'mahasiswa' | 'pj';
			prodi: string;
		}>;
		if (!q) return list;
		return list.filter(
			(s) =>
				s.nama_lengkap.toLowerCase().includes(q) ||
				s.email.toLowerCase().includes(q) ||
				(s.prodi ?? '').toLowerCase().includes(q)
		);
	});

	function formatWaktu(value: string | Date): string {
		return new Intl.DateTimeFormat('id-ID', {
			day: '2-digit',
			month: 'short',
			year: 'numeric',
			hour: '2-digit',
			minute: '2-digit',
			timeZone: 'Asia/Jakarta'
		}).format(new Date(value));
	}

	function formatRupiah(nominal: number): string {
		return new Intl.NumberFormat('id-ID', {
			style: 'currency',
			currency: 'IDR',
			maximumFractionDigits: 0
		}).format(nominal);
	}

	function labelStatus(status: string): string {
		return status.replaceAll('_', ' ');
	}
</script>

<svelte:head>
	<title>Jadwal, Booking Kelas & Sewa Ruang | LyfeeAX UNESA</title>
</svelte:head>

<div class="booking-page container">
	<header class="page-head">
		<div>
			<h1>Jadwal Kelas, Peminjaman &amp; Sewa Auditorium A10</h1>
		</div>
		<a href="/studio" class="btn btn-outline btn-sm">Buka Peta 3D</a>
	</header>

	{#if data.dbError}
		<div class="alert alert-error" role="alert">{data.dbError}</div>
	{/if}

	{#if form?.error}
		<div class="alert alert-error" role="alert">{form.error}</div>
	{/if}

	{#if form?.success}
		<div class="alert alert-success" role="status">{form.success}</div>
	{/if}

	<div class="booking-grid">
		<section class="form-card" data-tour="booking-form" aria-labelledby="form-heading">
			<div class="mode-tabs" data-tour="booking-modes" role="tablist" aria-label="Jenis pengajuan ruang">
				<button
					type="button"
					role="tab"
					class="mode-tab"
					class:is-active={formMode === 'akademik'}
					aria-selected={formMode === 'akademik'}
					onclick={() => (userSelectedMode = 'akademik')}
				>
					<AxIcon name="calendar-check" size={16} />
					<span>Booking Kelas (Gratis)</span>
				</button>
				<button
					type="button"
					role="tab"
					class="mode-tab"
					class:is-active={formMode === 'sewa'}
					aria-selected={formMode === 'sewa'}
					onclick={() => (userSelectedMode = 'sewa')}
				>
					<AxIcon name="building-key" size={16} />
					<span>Sewa Auditorium / Event</span>
				</button>
			</div>

			{#if !data.user}
				<div class="auth-prompt">
					<p class="auth-prompt__title">Masuk akun kampus untuk mengajukan jadwal atau sewa.</p>
					<p class="auth-prompt__sub">
						Masuk dengan akun UNESA untuk mengajukan jadwal kelas atau sewa ruang.
					</p>
					<a href="/login" class="btn btn-primary btn-sm">Masuk ke LyfeeAX</a>
				</div>
			{:else if formMode === 'akademik'}
				{#if !allowClassBooking}
					<div class="auth-prompt">
						<p class="auth-prompt__title">Booking kelas kuliah khusus untuk PJ Kelas.</p>
						<p class="auth-prompt__sub">
							Akun Anda berstatus <strong>{ROLE_LABELS[data.user.peran] ?? data.user.peran}</strong>.
							Mahasiswa biasa hanya dapat menggunakan <strong>Sewa Ruang</strong>.
						</p>
						<button
							type="button"
							class="btn btn-primary btn-sm"
							onclick={() => (userSelectedMode = 'sewa')}
						>
							Buka Tab Sewa Ruang
						</button>
					</div>
				{:else}
				<h2 id="form-heading">Formulir Peminjaman Kelas Kuliah</h2>
				<form
					method="POST"
					action="?/create"
					class="booking-form"
					use:enhance={() => {
						loading = true;
						return async ({ result, update }) => {
							await update();
							loading = false;
							if (result.type === 'success') {
								catatan = '';
							}
						};
					}}
				>
					<div class="field">
						<label for="id_ruang">Ruang Kelas / Laboratorium</label>
						<select id="id_ruang" name="id_ruang" required>
							{#each bookableRooms as r}
								<option value={r.id_ruang}>
									{r.kode_ruang} · {r.nama_ruang} (Lt. {r.lantai}, {r.kapasitas} kursi)
								</option>
							{/each}
						</select>
					</div>

					<div class="field">
						<label for="id_kelas">
							{data.user?.peran === 'pj'
								? 'Mata Kuliah & Kelas Anda'
								: 'Mata Kuliah / Kelas (Opsional)'}
						</label>
						<p class="scope-chip">
							<span class="scope-chip__identity">
								<ProdiBadge prodi={data.user?.prodi} size={18} />
								{#if data.user?.kelas_asal}
									<span>· Kelas: <strong>{data.user.kelas_asal}</strong></span>
								{/if}
							</span>
							{#if !data.user?.kelas_asal}
								<a href="/profil">Atur kelas di Profil</a>
							{/if}
						</p>
						<select id="id_kelas" name="id_kelas" required={data.user?.peran === 'pj'}>
							{#if data.user?.peran === 'pj'}
								<option value="">Pilih mata kuliah kelas Anda...</option>
							{:else}
								<option value="">Kegiatan studi mandiri / tanpa mata kuliah</option>
							{/if}
							{#each data.kelas as k (k.id_kelas)}
								<option value={k.id_kelas}>
									{k.kode_matkul} · {k.nama_matkul} ({k.nama_kelas})
								</option>
							{/each}
						</select>
					</div>

					<div class="field">
						<label for="jenis">Kategori Jadwal</label>
						<select id="jenis" name="jenis" required>
							<option value="tambahan">Kelas Tambahan / Pengganti</option>
							<option value="reguler">Kuliah Reguler</option>
							<option value="pindah">Pindah Ruang Sementara</option>
							{#if isManager}
								<option value="blokir">Blokir Pemeliharaan Fasilitas</option>
							{/if}
						</select>
					</div>

					<FormField
						id="tanggal"
						label="Tanggal Penggunaan"
						type="date"
						bind:value={tanggal}
						required
					/>

					<div class="time-row">
						<FormField
							id="jam_mulai"
							label="Jam Mulai"
							type="time"
							bind:value={jamMulai}
							required
						/>
						<FormField
							id="jam_selesai"
							label="Jam Selesai"
							type="time"
							bind:value={jamSelesai}
							required
						/>
					</div>

					<FormField
						id="jumlah_mahasiswa"
						label="Estimasi Peserta"
						type="number"
						bind:value={jumlahMahasiswa}
						placeholder="36"
					/>

					<div class="field">
						<label for="catatan">Keperluan Perkuliahan</label>
						<textarea
							id="catatan"
							name="catatan"
							rows="3"
							bind:value={catatan}
							placeholder="Contoh: Kelas pengganti Pemrograman Berbasis Platform TI 2024B"
							required
						></textarea>
					</div>

					<button type="submit" class="btn btn-primary submit-btn" disabled={loading}>
						{loading ? 'Menyimpan...' : 'Ajukan Peminjaman Kelas'}
					</button>
				</form>
				{/if}
			{:else}
				<h2 id="form-heading">Sewa Auditorium & Ruang Kegiatan</h2>
				<form
					method="POST"
					action="?/rentRoom"
					class="booking-form"
					use:enhance={() => {
						loading = true;
						return async ({ result, update }) => {
							await update();
							loading = false;
							if (result.type === 'success') {
								namaAcara = '';
							}
						};
					}}
				>
					<div class="field">
						<label for="rent_ruang">Ruang Sewa</label>
						<select id="rent_ruang" name="id_ruang" required>
							{#each rentableRooms.length > 0 ? rentableRooms : data.ruang as r}
								<option value={r.id_ruang}>
									{r.kode_ruang} · {r.nama_ruang} ({formatRupiah(Number(r.tarif_sewa || 250000))}/sesi)
								</option>
							{/each}
						</select>
					</div>

					<FormField
						id="nama_acara"
						label="Nama Seminar / Kegiatan"
						bind:value={namaAcara}
						placeholder="Contoh: Workshop Game Development HMP TI"
						required
					/>

					<FormField
						id="rent_tanggal"
						name="tanggal"
						label="Tanggal Acara"
						type="date"
						bind:value={tanggal}
						required
					/>

					<div class="time-row">
						<FormField
							id="rent_mulai"
							name="jam_mulai"
							label="Jam Mulai"
							type="time"
							bind:value={jamMulai}
							required
						/>
						<FormField
							id="rent_selesai"
							name="jam_selesai"
							label="Jam Selesai"
							type="time"
							bind:value={jamSelesai}
							required
						/>
					</div>

					<FormField
						id="jumlah_peserta"
						label="Estimasi Peserta"
						type="number"
						bind:value={jumlahMahasiswa}
						placeholder="120"
					/>

					<div class="field">
						<label for="metode_bayar">Metode Pembayaran</label>
						<select id="metode_bayar" name="metode_bayar" bind:value={metodeBayar}>
							<option value="QRIS">QRIS</option>
							<option value="VA BNI">Virtual Account BNI</option>
							<option value="VA Mandiri">Virtual Account Mandiri</option>
						</select>
					</div>

					<button type="submit" class="btn btn-primary submit-btn" disabled={loading}>
						{loading ? 'Memproses...' : 'Buat Tagihan Sewa'}
					</button>
				</form>
			{/if}
		</section>

		<div class="right-stack">
			{#if (data.invoices ?? []).length > 0}
				<section class="list-card" aria-labelledby="invoice-heading">
					<div class="list-head">
						<h2 id="invoice-heading" class="section-heading">
							<AxIcon name="receipt" size={17} />
							<span>Invoice Sewa Ruang ({data.invoices.length})</span>
						</h2>
					</div>

					<ul class="invoice-list">
						{#each data.invoices as inv (inv.id_transaksi)}
							<li class="invoice-item">
								<div>
									<div class="item-top">
										<span class="code-tag">{inv.kode_invoice}</span>
										<span
											class="status-pill"
											class:status-pill--open={inv.status_bayar === 'lunas'}
											class:status-pill--busy={inv.status_bayar !== 'lunas'}
										>
											{inv.status_bayar}
										</span>
									</div>
									<p class="invoice-title">
										<strong>{inv.nama_acara}</strong> · {inv.kode_ruang} ({inv.nama_ruang})
									</p>
									<p class="item-meta font-mono">
										{formatRupiah(Number(inv.nominal))} · {inv.metode_bayar} · Penyewa: {inv.nama_penyewa}
									</p>
								</div>

								{#if inv.status_bayar !== 'lunas'}
									<form method="POST" action="?/paySandbox" use:enhance>
										<input type="hidden" name="kode_invoice" value={inv.kode_invoice} />
										<button type="submit" class="btn btn-secondary btn-sm">
											Konfirmasi Pembayaran
										</button>
									</form>
								{/if}
							</li>
						{/each}
					</ul>
				</section>
			{/if}

			{#if isFacilityAdmin && (data.tickets ?? []).length > 0}
				<section class="list-card" aria-labelledby="ticket-heading">
					<div class="list-head">
						<h2 id="ticket-heading" class="section-heading">
							<AxIcon name="wrench" size={17} />
							<span>Tiket Perbaikan Fasilitas ({data.tickets.length})</span>
						</h2>
					</div>

					<ul class="invoice-list">
						{#each data.tickets as tk (tk.id_ulasan)}
							<li class="invoice-item">
								<div>
									<div class="item-top">
										<span class="code-tag">{tk.kode_ruang}</span>
										<span
											class="status-pill"
											class:status-pill--open={tk.status_tiket === 'selesai'}
											class:status-pill--busy={tk.status_tiket !== 'selesai'}
										>
											{tk.status_tiket}
										</span>
									</div>
									<p class="invoice-title">
										AC: <strong>{tk.kondisi_ac}</strong> · Proyektor:
										<strong>{tk.kondisi_proyektor}</strong> (Rating {tk.rating}/5)
									</p>
									{#if tk.komentar}
										<p class="item-note">{tk.komentar} (Pelapor: {tk.pelapor})</p>
									{/if}
								</div>

								{#if tk.status_tiket === 'terbuka'}
									<form method="POST" action="?/resolveTicket" use:enhance>
										<input type="hidden" name="id_ulasan" value={tk.id_ulasan} />
										<button type="submit" class="btn btn-outline btn-sm">Tandai Selesai</button>
									</form>
								{/if}
							</li>
						{/each}
					</ul>
				</section>
			{/if}

			{#if isManager}
				<section class="list-card" aria-labelledby="student-role-heading">
					<div class="list-head">
						<h2 id="student-role-heading">
							Kelola Role Mahasiswa &amp; PJ Kelas ({(data.studentAccounts ?? []).length})
						</h2>
						<span class="code-tag">PENGELOLA A10</span>
					</div>

					<div class="student-search">
						<label for="cari-mahasiswa" class="sr-only">Cari nama atau email mahasiswa</label>
						<input
							id="cari-mahasiswa"
							type="search"
							bind:value={cariMahasiswa}
							placeholder="Cari nama, email @mhs.unesa.ac.id, atau prodi..."
						/>
					</div>

					{#if filteredStudents.length === 0}
						<p class="state-box">Tidak ada akun mahasiswa yang cocok dengan pencarian.</p>
					{:else}
						<ul class="invoice-list student-role-list">
							{#each filteredStudents as student (student.id_pengguna)}
								<li class="invoice-item">
									<div>
										<div class="item-top">
											<strong>{student.nama_lengkap}</strong>
											<span
												class="status-pill"
												class:status-pill--open={student.peran === 'pj'}
												class:status-pill--busy={student.peran !== 'pj'}
											>
												{student.peran === 'pj' ? 'PJ Kelas' : 'Mahasiswa'}
											</span>
										</div>
										<p class="item-meta font-mono">
											{student.email} · {student.prodi}
										</p>
									</div>

									<form method="POST" action="?/setStudentRole" use:enhance>
										<input type="hidden" name="id_pengguna" value={student.id_pengguna} />
										<input
											type="hidden"
											name="peran_baru"
											value={student.peran === 'pj' ? 'mahasiswa' : 'pj'}
										/>
										<button type="submit" class="btn btn-outline btn-sm">
											{student.peran === 'pj' ? 'Kembalikan ke Mahasiswa' : 'Jadikan PJ Kelas'}
										</button>
									</form>
								</li>
							{/each}
						</ul>
					{/if}
				</section>
			{/if}

			<section class="list-card" data-tour="booking-list" aria-labelledby="list-heading">
				<div class="list-head">
					<h2 id="list-heading" class="section-heading">
						<AxIcon name="calendar-check" size={17} />
						<span>Daftar Peminjaman Ruang ({filteredBookings.length})</span>
					</h2>
					<div class="filter-box">
						<label for="filter-ruang">Saring kode ruang</label>
						<select id="filter-ruang" bind:value={filterRuang}>
							<option value="semua">Semua ruang ({data.peminjaman.length})</option>
							{#each data.ruang as r}
								<option value={r.kode_ruang}>{r.kode_ruang} · {r.nama_ruang}</option>
							{/each}
						</select>
					</div>
				</div>

				{#if loading}
					<p class="state-box" role="status">Memuat jadwal ruangan...</p>
				{:else if filteredBookings.length === 0}
					<div class="state-box">
						<p>Tidak ada jadwal peminjaman pada filter ruang ini.</p>
						<p class="state-hint">
							Pilih ruang lain atau gunakan formulir di sebelah kiri untuk mengajukan jadwal baru.
						</p>
					</div>
				{:else}
					<ul class="booking-list">
						{#each filteredBookings as item (item.id_peminjaman)}
							<li class="booking-item">
								<div class="item-top">
									<div class="item-room-wrap">
										<a
											href={`/studio?room=${encodeURIComponent(item.kode_ruang)}`}
											class="code-tag room-chip"
										>
											{item.kode_ruang}
										</a>
										<strong class="item-room">{item.nama_ruang}</strong>
										<span class="item-id font-mono">#{item.id_peminjaman}</span>
									</div>
									<span
										class="status-pill"
										class:status-pill--open={item.status === 'disetujui' || item.status === 'selesai'}
										class:status-pill--busy={item.status !== 'disetujui' && item.status !== 'selesai'}
									>
										{labelStatus(item.status)}
									</span>
								</div>

								<p class="item-meta font-mono">
									{formatWaktu(item.waktu_mulai)} - {formatWaktu(item.waktu_selesai)} WIB
								</p>
								<p class="item-user">
									Pemohon: <strong>{item.nama_pemohon ?? 'Tidak tercatat'}</strong> ({item.jenis})
									{#if item.prodi_kelas || item.prodi_pemohon}
										· <ProdiBadge prodi={item.prodi_kelas || item.prodi_pemohon} size={15} short compact />
									{/if}
									{#if item.nama_matkul}
										· {item.nama_matkul} ({item.nama_kelas})
									{/if}
								</p>
								{#if item.catatan}
									<p class="item-note">{item.catatan}</p>
								{/if}

								{#if isManager}
									<div class="item-actions">
										<form method="POST" action="?/updateStatus" use:enhance>
											<input type="hidden" name="id_peminjaman" value={item.id_peminjaman} />
											<input type="hidden" name="status" value="disetujui" />
											<button
												type="submit"
												class="btn btn-outline btn-sm"
												disabled={item.status === 'disetujui'}
											>
												Setujui
											</button>
										</form>

										<form method="POST" action="?/updateStatus" use:enhance>
											<input type="hidden" name="id_peminjaman" value={item.id_peminjaman} />
											<input type="hidden" name="status" value="selesai" />
											<button
												type="submit"
												class="btn btn-outline btn-sm"
												disabled={item.status === 'selesai'}
											>
												Tandai Selesai
											</button>
										</form>

										<form method="POST" action="?/delete" use:enhance>
											<input type="hidden" name="id_peminjaman" value={item.id_peminjaman} />
											<button type="submit" class="btn btn-danger-outline btn-sm">Hapus</button>
										</form>
									</div>
								{/if}
							</li>
						{/each}
					</ul>
				{/if}
			</section>
		</div>
	</div>
</div>

<style>
	.booking-page {
		padding-top: 28px;
		padding-bottom: 56px;
		display: flex;
		flex-direction: column;
		gap: 20px;
	}

	.page-head {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		justify-content: space-between;
		gap: 14px;
	}

	.page-head h1 {
		font-size: clamp(1.5rem, 2.8vw, 2rem);
		margin-bottom: 6px;
	}

	.booking-grid {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 1.32fr);
		gap: 24px;
		align-items: start;
	}

	.right-stack {
		display: flex;
		flex-direction: column;
		gap: 20px;
	}

	.form-card,
	.list-card {
		background-color: var(--bg-surface);
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-md);
		padding: 22px;
	}

	.mode-tabs {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 6px;
		padding: 5px;
		background: var(--bg-sunken);
		border-radius: var(--radius-sm);
		border: 1px solid var(--border-subtle);
		margin-bottom: 18px;
	}

	.mode-tab {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 7px;
		min-height: 38px;
		padding: 8px 10px;
		border: 0;
		border-radius: var(--radius-xs);
		background: transparent;
		color: var(--text-secondary);
		font-family: var(--font-sans);
		font-size: 0.82rem;
		font-weight: 600;
	}

	.mode-tab.is-active {
		background: var(--bg-surface);
		color: var(--text-primary);
		box-shadow: 0 1px 3px rgba(18, 24, 38, 0.1);
	}

	.form-card h2,
	.list-card h2 {
		font-size: 1.08rem;
		color: var(--text-primary);
	}

	.section-heading {
		display: inline-flex;
		align-items: center;
		gap: 8px;
	}

	.auth-prompt {
		padding: 16px;
		border-radius: var(--radius-sm);
		background: var(--bg-sunken);
		border: 1px dashed var(--border-strong);
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 8px;
	}

	.auth-prompt__title {
		font-weight: 700;
		font-size: 0.92rem;
		color: var(--text-primary);
	}

	.auth-prompt__sub {
		font-size: 0.85rem;
		color: var(--text-secondary);
	}

	.booking-form {
		display: flex;
		flex-direction: column;
		gap: 14px;
		margin-top: 14px;
	}

	.field {
		display: flex;
		flex-direction: column;
		gap: 6px;
	}

	.field label,
	.filter-box label {
		font-size: 0.86rem;
		font-weight: 600;
		color: var(--text-secondary);
	}

	select,
	textarea {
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

	select:focus,
	textarea:focus {
		border-color: var(--brand-cobalt);
	}

	textarea {
		resize: vertical;
	}

	.time-row {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 12px;
	}

	.submit-btn {
		width: 100%;
	}

	.list-head {
		display: flex;
		align-items: flex-end;
		justify-content: space-between;
		flex-wrap: wrap;
		gap: 12px;
		margin-bottom: 16px;
	}

	.filter-box {
		display: flex;
		flex-direction: column;
		gap: 4px;
		min-width: 200px;
	}

	.state-box {
		background-color: var(--bg-sunken);
		border: 1px dashed var(--border-strong);
		border-radius: var(--radius-sm);
		padding: 22px 18px;
		text-align: center;
		font-size: 0.9rem;
		color: var(--text-primary);
	}

	.state-hint {
		margin-top: 6px;
		color: var(--text-muted);
		font-size: 0.84rem;
	}

	.booking-list,
	.invoice-list {
		list-style: none;
		display: flex;
		flex-direction: column;
		gap: 12px;
	}

	.booking-item,
	.invoice-item {
		background-color: var(--bg-canvas);
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-sm);
		padding: 14px;
	}

	.booking-item {
		display: flex;
		flex-direction: column;
		gap: 6px;
	}

	.invoice-item {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
	}

	.invoice-title {
		font-size: 0.9rem;
		color: var(--text-primary);
		margin-top: 6px;
		margin-bottom: 2px;
	}

	.item-top {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
		flex-wrap: wrap;
	}

	.item-room-wrap {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
	}

	.room-chip {
		text-decoration: none;
	}

	.item-room {
		color: var(--text-primary);
		font-size: 0.92rem;
	}

	.item-id {
		font-size: 0.78rem;
		color: var(--text-muted);
	}

	.item-meta {
		font-size: 0.82rem;
		color: var(--text-secondary);
	}

	.item-user {
		font-size: 0.86rem;
		color: var(--text-secondary);
	}

	.item-note {
		font-size: 0.84rem;
		color: var(--text-muted);
		overflow-wrap: anywhere;
	}

	.item-actions {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		margin-top: 6px;
	}

	.btn-danger-outline {
		background: var(--state-danger-bg);
		color: var(--state-danger);
		border-color: var(--state-danger);
	}

	.btn-danger-outline:hover:not(:disabled) {
		opacity: 0.9;
	}

	.student-search {
		margin-bottom: 12px;
	}

	.student-search input {
		width: 100%;
		min-height: 44px;
		padding: 10px 12px;
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-sm);
		background: var(--bg-canvas);
		color: var(--text-primary);
		font-family: inherit;
		font-size: 0.9rem;
	}

	.student-role-list {
		max-height: 360px;
		overflow-y: auto;
		padding-right: 2px;
	}

	.scope-chip {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		flex-wrap: wrap;
		margin: 0;
		padding: 6px 10px;
		border-radius: var(--radius-xs);
		border: 1px solid var(--border-subtle);
		background: var(--bg-sunken);
		font-size: 0.78rem;
		color: var(--text-secondary);
	}

	.scope-chip a {
		color: var(--brand-cobalt);
		font-weight: 600;
		text-decoration: underline;
	}

	.scope-chip__identity {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		flex-wrap: wrap;
	}

	@media (max-width: 900px) {
		.booking-grid {
			grid-template-columns: 1fr;
		}
	}

	@media (max-width: 520px) {
		.time-row,
		.mode-tabs {
			grid-template-columns: 1fr;
		}
	}
</style>
