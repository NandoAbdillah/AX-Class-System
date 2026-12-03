<script>
	let { data } = $props();

	/** @param {string | Date} value */
	function formatWaktu(value) {
		const date = new Date(value);
		return new Intl.DateTimeFormat('id-ID', {
			day: '2-digit',
			month: 'short',
			year: 'numeric',
			hour: '2-digit',
			minute: '2-digit',
			timeZone: 'Asia/Jakarta'
		}).format(date);
	}

	/** @param {string} status */
	function labelStatus(status) {
		return status.replaceAll('_', ' ');
	}
</script>

<svelte:head>
	<title>Beranda | AX Class System UNESA</title>
</svelte:head>

<section class="intro container">
	<div class="intro-box">
		<h1>Sistem Peminjaman Ruang Kelas AX</h1>
		<p class="lead">
			Portal peminjaman ruang kelas gedung A10 UNESA yang terhubung langsung ke database PostgreSQL Neon.
		</p>
		<div class="actions">
			<a href="/booking" class="btn btn-primary">Kelola Booking Ruang</a>
			<a href="/api/rooms" class="btn btn-outline">Lihat JSON API Ruang</a>
		</div>
	</div>
</section>

<section class="data-section container" aria-label="Ringkasan data ruang dan jadwal">
	{#if data.dbError}
		<div class="alert alert-error" role="alert">{data.dbError}</div>
	{:else}
		<div class="data-grid">
			<div class="panel">
				<div class="panel-head">
					<h2>Daftar Ruang Aktif ({data.ruang.length})</h2>
					<a href="/booking">Pinjam ruang</a>
				</div>

				{#if data.ruang.length === 0}
					<p class="empty-text">Belum ada data ruang aktif di database.</p>
				{:else}
					<div class="table-wrap">
						<table>
							<thead>
								<tr>
									<th>Kode</th>
									<th>Nama Ruang</th>
									<th>Lantai</th>
									<th>Kapasitas</th>
									<th>Fasilitas</th>
								</tr>
							</thead>
							<tbody>
								{#each data.ruang as r}
									<tr>
										<td><strong>{r.kode_ruang}</strong></td>
										<td>{r.nama_ruang}</td>
										<td>Lt. {r.lantai}</td>
										<td>{r.kapasitas} org</td>
										<td>{r.fasilitas.join(', ')}</td>
									</tr>
								{/each}
							</tbody>
						</table>
					</div>
				{/if}
			</div>

			<div class="panel">
				<div class="panel-head">
					<h2>Peminjaman Terbaru ({data.peminjaman.length})</h2>
					<a href="/booking">Kelola CRUD</a>
				</div>

				{#if data.peminjaman.length === 0}
					<p class="empty-text">Belum ada data peminjaman di database.</p>
				{:else}
					<ul class="schedule-list">
						{#each data.peminjaman.slice(0, 5) as p}
							<li class="schedule-item">
								<div class="schedule-top">
									<strong>{p.kode_ruang} - {p.nama_ruang}</strong>
									<span class="status-tag">{labelStatus(p.status)}</span>
								</div>
								<p class="schedule-time">
									{formatWaktu(p.waktu_mulai)} s/d {formatWaktu(p.waktu_selesai)} WIB
								</p>
								<p class="schedule-meta">
									Pemohon: {p.nama_pemohon ?? 'Tidak tercatat'} ({p.jenis})
									{#if p.nama_matkul}
										| {p.nama_matkul} ({p.nama_kelas})
									{/if}
								</p>
							</li>
						{/each}
					</ul>
				{/if}
			</div>
		</div>
	{/if}
</section>

<style>
	.intro {
		margin-top: -56px;
		position: relative;
		z-index: 2;
	}

	.intro-box {
		background-color: var(--color-surface);
		border: 1px solid #e5e7eb;
		border-radius: var(--radius-md);
		padding: 32px 28px;
		box-shadow: 0 4px 14px rgba(15, 23, 42, 0.1);
	}

	.intro-box h1 {
		font-size: clamp(1.5rem, 3vw, 2rem);
		line-height: 1.25;
		margin-bottom: 10px;
	}

	.lead {
		max-width: 62ch;
		color: var(--color-muted);
		margin-bottom: 22px;
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: 12px;
	}

	.data-section {
		padding-top: 28px;
		padding-bottom: 48px;
	}

	.data-grid {
		display: grid;
		grid-template-columns: 1.15fr 1fr;
		gap: 24px;
		align-items: start;
	}

	.panel {
		background-color: #ffffff;
		border: 1px solid #e5e7eb;
		border-radius: var(--radius-md);
		padding: 22px;
		min-width: 0;
	}

	.panel-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		margin-bottom: 16px;
	}

	.panel-head h2 {
		font-size: 1.1rem;
	}

	.panel-head a {
		color: var(--color-primary);
		font-size: 0.88rem;
		font-weight: 500;
		text-decoration: none;
	}

	.panel-head a:hover {
		text-decoration: underline;
	}

	.table-wrap {
		overflow-x: auto;
	}

	table {
		width: 100%;
		border-collapse: collapse;
		font-size: 0.88rem;
	}

	th,
	td {
		text-align: left;
		padding: 10px 8px;
		border-bottom: 1px solid #e5e7eb;
		vertical-align: top;
	}

	th {
		font-weight: 600;
		color: var(--color-muted);
		background-color: var(--color-surface);
	}

	.schedule-list {
		list-style: none;
		display: flex;
		flex-direction: column;
		gap: 12px;
	}

	.schedule-item {
		padding: 12px;
		border: 1px solid #e5e7eb;
		border-radius: var(--radius-sm);
		background-color: var(--color-surface);
	}

	.schedule-top {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		flex-wrap: wrap;
		margin-bottom: 4px;
	}

	.status-tag {
		font-size: 0.78rem;
		font-weight: 600;
		padding: 2px 8px;
		border-radius: var(--radius-sm);
		background-color: var(--color-accent-bg);
		color: var(--color-accent-text);
		text-transform: capitalize;
	}

	.schedule-time {
		font-size: 0.86rem;
		color: var(--color-text);
		margin-bottom: 2px;
	}

	.schedule-meta {
		font-size: 0.84rem;
		color: var(--color-muted);
	}

	.empty-text {
		color: var(--color-muted);
		font-size: 0.9rem;
	}

	@media (max-width: 900px) {
		.data-grid {
			grid-template-columns: 1fr;
		}
	}

	@media (max-width: 640px) {
		.intro {
			margin-top: -36px;
		}

		.intro-box {
			padding: 24px 18px;
		}
	}
</style>
