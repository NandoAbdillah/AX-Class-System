<script>
	import FormField from '#lib/components/FormField.svelte';

	const daftarRuang = [
		'Ruang A10.01.01',
		'Ruang A10.01.02',
		'Ruang A10.02.01',
		'Lab Komputer A10.02.04'
	];

	let nama = $state('');
	let nim = $state('');
	let ruang = $state(daftarRuang[0]);
	let tanggal = $state('');
	let jamMulai = $state('08:00');
	let jamSelesai = $state('10:00');
	let keperluan = $state('');

	/**
	 * @type {Array<{id: number, nama: string, nim: string, ruang: string, tanggal: string, jamMulai: string, jamSelesai: string, keperluan: string}>}
	 */
	let bookings = $state([]);
	let loading = $state(false);
	let errorMsg = $state('');
	let successMsg = $state('');
	let filterRuang = $state('semua');

	let filteredBookings = $derived(
		filterRuang === 'semua'
			? bookings
			: bookings.filter((item) => item.ruang === filterRuang)
	);

	/** @param {SubmitEvent} event */
	function handleSubmit(event) {
		event.preventDefault();
		errorMsg = '';
		successMsg = '';

		if (!nama.trim() || !nim.trim() || !tanggal || !keperluan.trim()) {
			errorMsg = 'Lengkapi semua kolom formulir terlebih dahulu.';
			return;
		}

		if (jamSelesai <= jamMulai) {
			errorMsg = 'Jam selesai harus lebih akhir daripada jam mulai.';
			return;
		}

		const bentrok = bookings.some(
			(item) =>
				item.ruang === ruang &&
				item.tanggal === tanggal &&
				jamMulai < item.jamSelesai &&
				jamSelesai > item.jamMulai
		);

		if (bentrok) {
			errorMsg = 'Jadwal bentrok dengan pengajuan lain di ruang dan tanggal yang sama.';
			return;
		}

		loading = true;

		setTimeout(() => {
			bookings = [
				{
					id: Date.now(),
					nama: nama.trim(),
					nim: nim.trim(),
					ruang,
					tanggal,
					jamMulai,
					jamSelesai,
					keperluan: keperluan.trim()
				},
				...bookings
			];

			nama = '';
			nim = '';
			keperluan = '';
			loading = false;
			successMsg = 'Pengajuan peminjaman ruang berhasil dicatat untuk sesi ini.';
		}, 250);
	}

	/** @param {number} id */
	function hapusBooking(id) {
		bookings = bookings.filter((item) => item.id !== id);
		successMsg = '';
	}
</script>

<svelte:head>
	<title>Booking Ruang | AX Class System UNESA</title>
</svelte:head>

<div class="booking-page container">
	<div class="page-head">
		<h1>Booking Ruang Kelas</h1>
		<p>
			Ajukan peminjaman ruang kelas di bawah ini. Data sementara disimpan di browser selama sesi aktif.
		</p>
	</div>

	<div class="booking-grid">
		<section class="form-card" aria-labelledby="form-heading">
			<h2 id="form-heading">Formulir Peminjaman</h2>

			{#if errorMsg}
				<div class="alert alert-error" role="alert">{errorMsg}</div>
			{/if}

			{#if successMsg}
				<div class="alert alert-success" role="status">{successMsg}</div>
			{/if}

			<form class="booking-form" onsubmit={handleSubmit}>
				<FormField
					id="nama-peminjam"
					label="Nama Peminjam"
					bind:value={nama}
					placeholder="Masukkan nama lengkap"
					required
				/>

				<FormField
					id="nim-peminjam"
					label="NIM / NIP"
					bind:value={nim}
					placeholder="Contoh: 23051204001"
					required
				/>

				<div class="field">
					<label for="pilih-ruang">Ruang Kelas</label>
					<select id="pilih-ruang" bind:value={ruang}>
						{#each daftarRuang as item}
							<option value={item}>{item}</option>
						{/each}
					</select>
				</div>

				<FormField
					id="tanggal-booking"
					label="Tanggal Peminjaman"
					type="date"
					bind:value={tanggal}
					required
				/>

				<div class="time-row">
					<FormField
						id="jam-mulai"
						label="Jam Mulai"
						type="time"
						bind:value={jamMulai}
						required
					/>
					<FormField
						id="jam-selesai"
						label="Jam Selesai"
						type="time"
						bind:value={jamSelesai}
						required
					/>
				</div>

				<div class="field">
					<label for="keperluan">Keperluan</label>
					<textarea
						id="keperluan"
						rows="3"
						bind:value={keperluan}
						placeholder="Tuliskan mata kuliah atau kegiatan"
						required
					></textarea>
				</div>

				<button type="submit" class="btn btn-primary submit-btn" disabled={loading}>
					{loading ? 'Menyimpan pengajuan...' : 'Kirim Pengajuan'}
				</button>
			</form>
		</section>

		<section class="list-card" aria-labelledby="list-heading">
			<div class="list-head">
				<h2 id="list-heading">Daftar Pengajuan</h2>
				<div class="filter-box">
					<label for="filter-ruang">Filter ruang</label>
					<select id="filter-ruang" bind:value={filterRuang}>
						<option value="semua">Semua ruang</option>
						{#each daftarRuang as item}
							<option value={item}>{item}</option>
						{/each}
					</select>
				</div>
			</div>

			{#if loading}
				<p class="state-box" role="status">Menyimpan pengajuan peminjaman ruang...</p>
			{:else if filteredBookings.length === 0}
				<div class="state-box">
					<p>
						{bookings.length === 0
							? 'Belum ada pengajuan peminjaman ruang di sesi ini.'
							: 'Tidak ada pengajuan untuk ruang yang dipilih.'}
					</p>
					<p class="state-hint">
						{bookings.length === 0
							? 'Isi formulir untuk menambahkan pengajuan pertama.'
							: 'Pilih opsi Semua ruang untuk melihat seluruh daftar.'}
					</p>
				</div>
			{:else}
				<ul class="booking-list">
					{#each filteredBookings as item (item.id)}
						<li class="booking-item">
							<div class="item-info">
								<p class="item-room">{item.ruang}</p>
								<p class="item-meta">
									{item.tanggal} | {item.jamMulai} - {item.jamSelesai}
								</p>
								<p class="item-user">{item.nama} ({item.nim})</p>
								<p class="item-note">{item.keperluan}</p>
							</div>
							<button
								type="button"
								class="btn btn-danger cancel-btn"
								onclick={() => hapusBooking(item.id)}
							>
								Batalkan
							</button>
						</li>
					{/each}
				</ul>
			{/if}
		</section>
	</div>
</div>

<style>
	.booking-page {
		padding-top: 28px;
		padding-bottom: 48px;
	}

	.page-head {
		margin-bottom: 24px;
	}

	.page-head h1 {
		font-size: clamp(1.4rem, 2.8vw, 1.85rem);
		margin-bottom: 6px;
	}

	.page-head p {
		color: var(--color-muted);
		font-size: 0.94rem;
	}

	.booking-grid {
		display: grid;
		grid-template-columns: 1fr 1.15fr;
		gap: 24px;
		align-items: start;
	}

	.form-card,
	.list-card {
		background-color: var(--color-surface);
		border: 1px solid #e5e7eb;
		border-radius: var(--radius-md);
		padding: 22px;
	}

	.form-card h2,
	.list-card h2 {
		font-size: 1.1rem;
		margin-bottom: 16px;
	}

	.booking-form {
		display: flex;
		flex-direction: column;
		gap: 14px;
		margin-top: 12px;
	}

	.field {
		display: flex;
		flex-direction: column;
		gap: 6px;
	}

	.field label,
	.filter-box label {
		font-size: 0.88rem;
		font-weight: 500;
	}

	select,
	textarea {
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

	.list-head h2 {
		margin-bottom: 0;
	}

	.filter-box {
		display: flex;
		flex-direction: column;
		gap: 4px;
		min-width: 180px;
	}

	.state-box {
		background-color: #ffffff;
		border: 1px dashed var(--color-border);
		border-radius: var(--radius-sm);
		padding: 24px 18px;
		text-align: center;
		color: var(--color-text);
		font-size: 0.92rem;
	}

	.state-hint {
		margin-top: 6px;
		color: var(--color-muted);
		font-size: 0.86rem;
	}

	.booking-list {
		list-style: none;
		display: flex;
		flex-direction: column;
		gap: 12px;
	}

	.booking-item {
		background-color: #ffffff;
		border: 1px solid #e5e7eb;
		border-radius: var(--radius-sm);
		padding: 14px;
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: 12px;
	}

	.item-info {
		display: flex;
		flex-direction: column;
		gap: 3px;
		min-width: 0;
	}

	.item-room {
		font-weight: 600;
		color: var(--color-primary);
	}

	.item-meta,
	.item-user {
		font-size: 0.88rem;
		color: var(--color-text);
	}

	.item-note {
		font-size: 0.86rem;
		color: var(--color-muted);
		overflow-wrap: anywhere;
	}

	.cancel-btn {
		flex-shrink: 0;
	}

	@media (max-width: 860px) {
		.booking-grid {
			grid-template-columns: 1fr;
		}
	}

	@media (max-width: 520px) {
		.time-row {
			grid-template-columns: 1fr;
		}

		.booking-item {
			flex-direction: column;
		}

		.cancel-btn {
			width: 100%;
		}
	}
</style>
