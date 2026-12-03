<script>
	const langkah = [
		{
			judul: 'Isi formulir booking ruang',
			detail: 'Pilih ruang kelas, tanggal, jam pakai, serta keperluan kegiatan di halaman Booking.'
		},
		{
			judul: 'Cek daftar pengajuan',
			detail: 'Pastikan jadwal tidak bentrok dengan pengajuan lain dan batalkan jika rencana berubah.'
		}
	];
</script>

<svelte:head>
	<title>Beranda | AX Class System UNESA</title>
</svelte:head>

<section class="intro container">
	<div class="intro-box">
		<h1>Sistem Peminjaman Ruang Kelas AX</h1>
		<p class="lead">
			Portal sederhana untuk mengajukan dan mencatat peminjaman ruang kelas di lingkungan kampus UNESA.
		</p>
		<div class="actions">
			<a href="/booking" class="btn btn-primary">Ajukan Booking Ruang</a>
			<a href="/register" class="btn btn-outline">Buat Akun Baru</a>
		</div>
	</div>
</section>

<section class="info-grid container" aria-label="Panduan dan akses halaman">
	<div class="panel">
		<h2>Cara Mengajukan Ruang</h2>
		<ol class="step-list">
			{#each langkah as item}
				<li>
					<strong>{item.judul}</strong>
					<p>{item.detail}</p>
				</li>
			{/each}
		</ol>
	</div>

	<div class="panel">
		<h2>Halaman Tersedia</h2>
		<ul class="page-list">
			<li>
				<a href="/booking">Booking Ruang</a>
				<span>Formulir pengajuan dan daftar peminjaman ruang kelas.</span>
			</li>
			<li>
				<a href="/login">Masuk Akun</a>
				<span>Halaman masuk untuk mahasiswa atau dosen terdaftar.</span>
			</li>
			<li>
				<a href="/register">Daftar Akun</a>
				<span>Pendaftaran akun baru pengguna sistem ruang kelas.</span>
			</li>
		</ul>
	</div>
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
		max-width: 60ch;
		color: var(--color-muted);
		margin-bottom: 22px;
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: 12px;
	}

	.info-grid {
		display: grid;
		grid-template-columns: 1.2fr 1fr;
		gap: 24px;
		padding-top: 32px;
		padding-bottom: 48px;
	}

	.panel {
		background-color: #ffffff;
		border: 1px solid #e5e7eb;
		border-radius: var(--radius-md);
		padding: 24px;
	}

	.panel h2 {
		font-size: 1.15rem;
		margin-bottom: 16px;
	}

	.step-list {
		padding-left: 20px;
		display: flex;
		flex-direction: column;
		gap: 14px;
	}

	.step-list strong {
		display: block;
		font-weight: 600;
		margin-bottom: 2px;
	}

	.step-list p {
		color: var(--color-muted);
		font-size: 0.92rem;
	}

	.page-list {
		list-style: none;
		display: flex;
		flex-direction: column;
		gap: 14px;
	}

	.page-list li {
		display: flex;
		flex-direction: column;
		gap: 2px;
		padding-bottom: 12px;
		border-bottom: 1px solid #f1f5f9;
	}

	.page-list li:last-child {
		padding-bottom: 0;
		border-bottom: none;
	}

	.page-list a {
		color: var(--color-primary);
		font-weight: 600;
		text-decoration: none;
		width: fit-content;
	}

	.page-list a:hover {
		text-decoration: underline;
	}

	.page-list span {
		font-size: 0.88rem;
		color: var(--color-muted);
	}

	@media (max-width: 760px) {
		.intro {
			margin-top: -36px;
		}

		.intro-box {
			padding: 24px 18px;
		}

		.info-grid {
			grid-template-columns: 1fr;
			padding-top: 24px;
			padding-bottom: 36px;
		}
	}
</style>
