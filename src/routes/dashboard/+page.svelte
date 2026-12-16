<script lang="ts">
	import { enhance } from '$app/forms';
	import {
		ALL_ROLES,
		ROLE_LABELS,
		dashboardLabelForRole,
		isFacilityAdminRole,
		isSuperadmin
	} from '#lib/roles.js';

	let { data, form } = $props();

	let userSelectedTab = $state('');
	let bookingFilter = $state('semua');
	let searchBooking = $state('');
	let searchStudent = $state('');
	let searchUser = $state('');
	let roleFilter = $state('semua');
	let floorFilter = $state('semua');

	const superadmin = $derived(isSuperadmin(data.user.peran));
	const facilityAdmin = $derived(isFacilityAdminRole(data.user.peran));
	const panelTitle = $derived(dashboardLabelForRole(data.user.peran));

	const availableTabs = $derived.by(() => {
		if (superadmin) {
			return [
				{ id: 'pengguna', label: 'Semua Pengguna & Role' },
				{ id: 'ruang', label: 'Manajemen Ruang' },
				{ id: 'jadwal', label: 'Persetujuan Jadwal' },
				{ id: 'sewa_tiket', label: 'Sewa & Tiket Fasilitas' },
				{ id: 'mahasiswa_pj', label: 'Penetapan PJ Kelas' }
			];
		}
		if (data.user.peran === 'admin') {
			return [
				{ id: 'jadwal', label: 'Persetujuan Jadwal' },
				{ id: 'sewa_tiket', label: 'Sewa & Tiket Fasilitas' },
				{ id: 'mahasiswa_pj', label: 'Penetapan PJ Kelas' }
			];
		}
		return [
			{ id: 'jadwal', label: 'Jadwal & Persetujuan' },
			{ id: 'mahasiswa_pj', label: 'Kelola PJ Kelas' }
		];
	});

	const activeTab = $derived.by(() => {
		if (userSelectedTab && availableTabs.some((t) => t.id === userSelectedTab)) {
			return userSelectedTab;
		}
		return availableTabs[0]?.id ?? 'jadwal';
	});

	const roleSummary = $derived.by(() => {
		if (superadmin) {
			return 'Kelola akun, konfigurasi ruang, persetujuan jadwal, sewa, dan tiket fasilitas Gedung A10.';
		}
		if (data.user.peran === 'admin') {
			return 'Kelola persetujuan ruang, tagihan sewa, tiket fasilitas, dan penetapan PJ Kelas.';
		}
		return 'Kelola persetujuan booking kelas dan penetapan PJ Kelas.';
	});

	function isPendingBooking(status: string) {
		return status === 'menunggu_dosen' || status === 'menunggu_tu';
	}

	function formatBookingStatus(status: string) {
		const map: Record<string, string> = {
			menunggu_dosen: 'Menunggu ACC Dosen',
			menunggu_tu: 'Menunggu ACC TU',
			disetujui: 'Disetujui',
			dipakai: 'Sedang Dipakai',
			selesai: 'Selesai',
			ditolak: 'Ditolak',
			dibatalkan: 'Dibatalkan'
		};
		return map[status] ?? status.replaceAll('_', ' ');
	}

	const pendingBookingsCount = $derived(
		data.peminjaman.filter((p) => isPendingBooking(p.status)).length
	);
	const approvedBookingsCount = $derived(
		data.peminjaman.filter((p) => p.status === 'disetujui' || p.status === 'dipakai').length
	);
	const pendingInvoicesCount = $derived(
		data.invoices.filter((i) => i.status_bayar === 'menunggu').length
	);
	const paidRevenue = $derived(
		data.invoices
			.filter((i) => i.status_bayar === 'lunas')
			.reduce((sum, item) => sum + Number(item.nominal ?? 0), 0)
	);
	const openTicketsCount = $derived(
		data.tickets.filter((t) => t.status_tiket === 'terbuka').length
	);
	const pjCount = $derived(
		data.studentAccounts.filter((s) => s.peran === 'pj').length
	);

	const filteredBookings = $derived.by(() => {
		const q = searchBooking.trim().toLowerCase();
		return data.peminjaman.filter((item) => {
			if (bookingFilter === 'menunggu') {
				if (!isPendingBooking(item.status)) return false;
			} else if (bookingFilter !== 'semua' && item.status !== bookingFilter) {
				return false;
			}
			if (!q) return true;
			return (
				item.kode_ruang.toLowerCase().includes(q) ||
				item.nama_ruang.toLowerCase().includes(q) ||
				(item.nama_pemohon ?? '').toLowerCase().includes(q) ||
				(item.catatan ?? '').toLowerCase().includes(q)
			);
		});
	});

	const filteredStudents = $derived.by(() => {
		const q = searchStudent.trim().toLowerCase();
		if (!q) return data.studentAccounts;
		return data.studentAccounts.filter(
			(s) =>
				s.nama_lengkap.toLowerCase().includes(q) ||
				s.email.toLowerCase().includes(q) ||
				(s.prodi ?? '').toLowerCase().includes(q)
		);
	});

	const filteredUsers = $derived.by(() => {
		const q = searchUser.trim().toLowerCase();
		return data.allUsers.filter((u) => {
			if (roleFilter !== 'semua' && u.peran !== roleFilter) return false;
			if (!q) return true;
			return (
				u.nama_lengkap.toLowerCase().includes(q) ||
				u.email.toLowerCase().includes(q) ||
				(u.prodi ?? '').toLowerCase().includes(q)
			);
		});
	});

	const filteredRooms = $derived.by(() => {
		if (floorFilter === 'semua') return data.allRooms;
		return data.allRooms.filter((r) => String(r.lantai) === floorFilter);
	});

	function formatWaktu(isoString: string) {
		try {
			return new Date(isoString).toLocaleString('id-ID', {
				dateStyle: 'medium',
				timeStyle: 'short'
			});
		} catch {
			return isoString;
		}
	}

	function formatRupiah(nominal: number) {
		return `Rp ${Number(nominal ?? 0).toLocaleString('id-ID')}`;
	}
</script>

<svelte:head>
	<title>{panelTitle} | LyfeeAX UNESA</title>
</svelte:head>

<div class="dash-page">
	<header class="dash-hero">
		<div class="hero-copy">
			<span class="role-badge font-mono">{ROLE_LABELS[data.user.peran] ?? data.user.peran}</span>
			<h1>{panelTitle}</h1>
			<p class="hero-sub">{roleSummary}</p>
		</div>

		<div class="hero-actions">
			<a href="/studio" class="btn btn-outline">Buka Peta 3D</a>
			<a href="/booking" class="btn btn-primary">Jadwal &amp; Sewa</a>
		</div>
	</header>

	{#if form?.success}
		<div class="alert alert-success" role="status">{form.success}</div>
	{:else if form?.error}
		<div class="alert alert-error" role="alert">{form.error}</div>
	{/if}

	<section class="kpi-grid" aria-label="Ringkasan Operasional">
		<article class="kpi-card">
			<span class="kpi-label">Menunggu Persetujuan</span>
			<strong class="kpi-val">{pendingBookingsCount}</strong>
			<span class="kpi-meta">{approvedBookingsCount} jadwal aktif disetujui</span>
		</article>

		<article class="kpi-card">
			<span class="kpi-label">PJ Kelas Aktif</span>
			<strong class="kpi-val">{pjCount}</strong>
			<span class="kpi-meta">dari {data.studentAccounts.length} akun mahasiswa</span>
		</article>

		{#if facilityAdmin}
			<article class="kpi-card">
				<span class="kpi-label">Tagihan Sewa</span>
				<strong class="kpi-val">{pendingInvoicesCount} pending</strong>
				<span class="kpi-meta">Lunas: {formatRupiah(paidRevenue)}</span>
			</article>

			<article class="kpi-card">
				<span class="kpi-label">Tiket Fasilitas Terbuka</span>
				<strong class="kpi-val">{openTicketsCount}</strong>
				<span class="kpi-meta">dari {data.tickets.length} laporan masuk</span>
			</article>
		{/if}

		{#if superadmin}
			<article class="kpi-card kpi-card--accent">
				<span class="kpi-label">Total Akun &amp; Ruang</span>
				<strong class="kpi-val">{data.allUsers.length} Akun</strong>
				<span class="kpi-meta">
					{data.allRooms.filter((r) => r.aktif).length} dari {data.allRooms.length} ruang aktif
				</span>
			</article>
		{/if}
	</section>

	<nav class="dash-tabs" aria-label="Menu Pengelolaan">
		{#each availableTabs as tab (tab.id)}
			<button
				type="button"
				class="tab-btn"
				class:tab-btn--active={activeTab === tab.id}
				onclick={() => (userSelectedTab = tab.id)}
			>
				{tab.label}
			</button>
		{/each}
	</nav>

	{#if activeTab === 'pengguna' && superadmin}
		<section class="panel-card" aria-labelledby="users-heading">
			<div class="panel-head">
				<div>
					<h2 id="users-heading">Manajemen Seluruh Akun &amp; Role ({filteredUsers.length})</h2>
				</div>
				<div class="toolbar">
					<input
						type="search"
						placeholder="Cari nama, email, prodi..."
						bind:value={searchUser}
						aria-label="Cari pengguna"
					/>
					<select bind:value={roleFilter} aria-label="Filter role pengguna">
						<option value="semua">Semua Role ({data.allUsers.length})</option>
						{#each ALL_ROLES as role}
							<option value={role}>{ROLE_LABELS[role]}</option>
						{/each}
					</select>
				</div>
			</div>

			<div class="table-scroll">
				<table class="data-table">
					<thead>
						<tr>
							<th>Nama &amp; Identitas</th>
							<th>Email</th>
							<th>Prodi</th>
							<th>Role Saat Ini</th>
							<th>Ubah Role</th>
						</tr>
					</thead>
					<tbody>
						{#each filteredUsers as u (u.id_pengguna)}
							<tr>
								<td>
									<strong>{u.nama_lengkap}</strong>
									<div class="sub-mono font-mono">{u.xp} XP</div>
								</td>
								<td class="font-mono">{u.email}</td>
								<td>{u.prodi || '-'}</td>
								<td>
									<span class="pill pill--{u.peran}">{ROLE_LABELS[u.peran] ?? u.peran}</span>
								</td>
								<td>
									<form method="POST" action="?/setAnyUserRole" class="inline-form" use:enhance>
										<input type="hidden" name="id_pengguna" value={u.id_pengguna} />
										<select name="peran_baru" value={u.peran} aria-label={`Peran untuk ${u.nama_lengkap}`}>
											{#each ALL_ROLES as role}
												<option value={role} disabled={u.id_pengguna === data.user.id_pengguna && role !== 'superadmin'}>
													{ROLE_LABELS[role]}
												</option>
											{/each}
										</select>
										<button type="submit" class="btn btn-outline btn-sm">Simpan</button>
									</form>
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		</section>
	{:else if activeTab === 'ruang' && superadmin}
		<section class="panel-card" aria-labelledby="rooms-heading">
			<div class="panel-head">
				<div>
					<h2 id="rooms-heading">Konfigurasi Ruang Gedung A10 ({filteredRooms.length})</h2>
				</div>
				<div class="toolbar">
					<select bind:value={floorFilter} aria-label="Filter lantai">
						<option value="semua">Semua Lantai</option>
						<option value="1">Lantai 1</option>
						<option value="2">Lantai 2</option>
						<option value="3">Lantai 3</option>
						<option value="4">Lantai 4</option>
					</select>
				</div>
			</div>

			<div class="room-grid">
				{#each filteredRooms as room (room.id_ruang)}
					<form method="POST" action="?/updateRoomConfig" class="room-config-card" use:enhance>
						<input type="hidden" name="id_ruang" value={room.id_ruang} />
						<div class="room-top">
							<span class="code-tag font-mono">{room.kode_ruang}</span>
							<span class="pill">{room.tipe_ruang} · Lt {room.lantai}</span>
						</div>
						<h3>{room.nama_ruang}</h3>

						<div class="room-fields">
							<label>
								<span>Kapasitas</span>
								<input type="number" name="kapasitas" min="1" max="1000" value={room.kapasitas} required />
							</label>
							<label>
								<span>Tarif Sewa (Rp)</span>
								<input type="number" name="tarif_sewa" min="0" step="25000" value={room.tarif_sewa} required />
							</label>
						</div>

						<div class="room-footer">
							<label class="check-row">
								<input type="checkbox" name="aktif" checked={room.aktif} />
								<span>Ruang Aktif</span>
							</label>
							<button type="submit" class="btn btn-primary btn-sm">Simpan</button>
						</div>
					</form>
				{/each}
			</div>
		</section>
	{:else if activeTab === 'jadwal'}
		<section class="panel-card" aria-labelledby="bookings-heading">
			<div class="panel-head">
				<div>
					<h2 id="bookings-heading">Antrean Peminjaman &amp; Jadwal ({filteredBookings.length})</h2>
				</div>
				<div class="toolbar">
					<input
						type="search"
						placeholder="Cari ruang, pemohon, keperluan..."
						bind:value={searchBooking}
						aria-label="Cari jadwal"
					/>
					<select bind:value={bookingFilter} aria-label="Filter status jadwal">
						<option value="semua">Semua Status</option>
						<option value="menunggu">Semua Menunggu ACC</option>
						<option value="menunggu_dosen">Menunggu ACC Dosen</option>
						{#if facilityAdmin}
							<option value="menunggu_tu">Menunggu ACC TU</option>
						{/if}
						<option value="disetujui">Disetujui</option>
						<option value="selesai">Selesai</option>
						<option value="ditolak">Ditolak</option>
						<option value="dibatalkan">Dibatalkan</option>
					</select>
				</div>
			</div>

			{#if filteredBookings.length === 0}
				<p class="empty-note">Tidak ada jadwal peminjaman yang cocok dengan filter ini.</p>
			{:else}
				<div class="card-stack">
					{#each filteredBookings as item (item.id_peminjaman)}
						<article class="item-card">
							<div class="item-main">
								<div class="item-badges">
									<span class="code-tag font-mono">{item.kode_ruang}</span>
									<span class="pill">{item.jenis}</span>
									<span class="pill pill--{item.status}">{formatBookingStatus(item.status)}</span>
								</div>
								<h3>{item.nama_ruang}</h3>
								<p class="item-meta">
									<strong>{item.nama_pemohon}</strong> ({ROLE_LABELS[item.peran_pemohon] ?? item.peran_pemohon})
									{#if item.nama_matkul}
										· {item.nama_matkul} ({item.nama_kelas})
									{/if}
								</p>
								<p class="item-time font-mono">
									{formatWaktu(item.waktu_mulai)} s.d. {formatWaktu(item.waktu_selesai)}
								</p>
								{#if item.catatan}
									<p class="item-note">{item.catatan}</p>
								{/if}
							</div>

							<div class="item-actions">
								{#if isPendingBooking(item.status)}
									<form method="POST" action="?/updateStatus" use:enhance>
										<input type="hidden" name="id_peminjaman" value={item.id_peminjaman} />
										<input type="hidden" name="status" value="disetujui" />
										<button type="submit" class="btn btn-primary btn-sm">ACC / Setujui</button>
									</form>
									<form method="POST" action="?/updateStatus" use:enhance>
										<input type="hidden" name="id_peminjaman" value={item.id_peminjaman} />
										<input type="hidden" name="status" value="ditolak" />
										<button type="submit" class="btn btn-danger btn-sm">Tolak</button>
									</form>
								{/if}
								{#if item.status === 'disetujui' || item.status === 'dipakai'}
									<form method="POST" action="?/updateStatus" use:enhance>
										<input type="hidden" name="id_peminjaman" value={item.id_peminjaman} />
										<input type="hidden" name="status" value="selesai" />
										<button type="submit" class="btn btn-outline btn-sm">Tandai Selesai</button>
									</form>
									<form method="POST" action="?/updateStatus" use:enhance>
										<input type="hidden" name="id_peminjaman" value={item.id_peminjaman} />
										<input type="hidden" name="status" value="dibatalkan" />
										<button type="submit" class="btn btn-danger btn-sm">Batalkan</button>
									</form>
								{/if}
								<form method="POST" action="?/deleteBooking" use:enhance>
									<input type="hidden" name="id_peminjaman" value={item.id_peminjaman} />
									<button type="submit" class="btn btn-ghost btn-sm">Hapus</button>
								</form>
							</div>
						</article>
					{/each}
				</div>
			{/if}
		</section>
	{:else if activeTab === 'mahasiswa_pj'}
		<section class="panel-card" aria-labelledby="pj-heading">
			<div class="panel-head">
				<div>
					<h2 id="pj-heading">Penetapan PJ Kelas ({filteredStudents.length})</h2>
					<p class="panel-desc">
						Hanya PJ Kelas yang dapat mengajukan booking kelas kuliah.
					</p>
				</div>
				<div class="toolbar">
					<input
						type="search"
						placeholder="Cari nama, email, atau prodi mahasiswa..."
						bind:value={searchStudent}
						aria-label="Cari mahasiswa"
					/>
				</div>
			</div>

			{#if filteredStudents.length === 0}
				<p class="empty-note">Belum ada akun mahasiswa atau PJ Kelas yang sesuai pencarian.</p>
			{:else}
				<div class="card-stack">
					{#each filteredStudents as s (s.id_pengguna)}
						<article class="item-card">
							<div class="item-main">
								<div class="item-badges">
									<span class="pill pill--{s.peran}">{ROLE_LABELS[s.peran] ?? s.peran}</span>
									<span class="sub-mono font-mono">{s.prodi || 'UNESA'}</span>
								</div>
								<h3>{s.nama_lengkap}</h3>
								<p class="item-meta font-mono">{s.email}</p>
							</div>
							<div class="item-actions">
								<form method="POST" action="?/setStudentRole" use:enhance>
									<input type="hidden" name="id_pengguna" value={s.id_pengguna} />
									<input
										type="hidden"
										name="peran_baru"
										value={s.peran === 'pj' ? 'mahasiswa' : 'pj'}
									/>
									<button
										type="submit"
										class={s.peran === 'pj' ? 'btn btn-outline btn-sm' : 'btn btn-primary btn-sm'}
									>
										{s.peran === 'pj' ? 'Turunkan ke Mahasiswa' : 'Angkat jadi PJ Kelas'}
									</button>
								</form>
							</div>
						</article>
					{/each}
				</div>
			{/if}
		</section>
	{:else if activeTab === 'sewa_tiket' && facilityAdmin}
		<div class="split-grid">
			<section class="panel-card" aria-labelledby="invoices-heading">
				<div class="panel-head">
					<div>
						<h2 id="invoices-heading">Tagihan Sewa Ruang ({data.invoices.length})</h2>
					</div>
				</div>

				{#if data.invoices.length === 0}
					<p class="empty-note">Belum ada transaksi sewa ruang.</p>
				{:else}
					<div class="card-stack">
						{#each data.invoices as inv (inv.id_transaksi)}
							<article class="item-card">
								<div class="item-main">
									<div class="item-badges">
										<span class="code-tag font-mono">{inv.kode_invoice}</span>
										<span class="pill pill--{inv.status_bayar}">{inv.status_bayar}</span>
									</div>
									<h3>{inv.nama_acara}</h3>
									<p class="item-meta">
										{inv.kode_ruang} · {inv.nama_penyewa} · <strong>{formatRupiah(inv.nominal)}</strong>
									</p>
								</div>
								<div class="item-actions">
									{#if inv.status_bayar === 'menunggu'}
										<form method="POST" action="?/confirmPayment" use:enhance>
											<input type="hidden" name="kode_invoice" value={inv.kode_invoice} />
											<button type="submit" class="btn btn-primary btn-sm">Konfirmasi Lunas</button>
										</form>
									{/if}
								</div>
							</article>
						{/each}
					</div>
				{/if}
			</section>

			<section class="panel-card" aria-labelledby="tickets-heading">
				<div class="panel-head">
					<div>
						<h2 id="tickets-heading">Tiket Perbaikan Fasilitas ({data.tickets.length})</h2>
					</div>
				</div>

				{#if data.tickets.length === 0}
					<p class="empty-note">Tidak ada tiket perbaikan fasilitas saat ini.</p>
				{:else}
					<div class="card-stack">
						{#each data.tickets as t (t.id_ulasan)}
							<article class="item-card">
								<div class="item-main">
									<div class="item-badges">
										<span class="code-tag font-mono">{t.kode_ruang}</span>
										<span class="pill pill--{t.status_tiket}">{t.status_tiket}</span>
									</div>
									<h3>{t.nama_ruang}</h3>
									<p class="item-meta">
										Pelapor: <strong>{t.pelapor ?? t.nama_lengkap}</strong> · AC: {t.kondisi_ac} · Proyektor: {t.kondisi_proyektor}
									</p>
									<p class="item-note">{t.komentar}</p>
								</div>
								<div class="item-actions">
									{#if t.status_tiket === 'terbuka'}
										<form method="POST" action="?/resolveTicket" use:enhance>
											<input type="hidden" name="id_ulasan" value={t.id_ulasan} />
											<button type="submit" class="btn btn-primary btn-sm">Tandai Selesai</button>
										</form>
									{/if}
								</div>
							</article>
						{/each}
					</div>
				{/if}
			</section>
		</div>
	{/if}
</div>

<style>
	.dash-page {
		width: min(1240px, 100%);
		margin: 0 auto;
		padding: 1.75rem 1.25rem 6.5rem;
		display: flex;
		flex-direction: column;
		gap: 1.25rem;
		min-width: 0;
		max-width: 100%;
	}

	.dash-hero {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		align-items: flex-start;
		gap: 1rem;
		padding: 1.4rem 1.5rem;
		background: var(--bg-surface);
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-lg);
	}

	.hero-copy {
		flex: 1 1 420px;
		min-width: 0;
	}

	.role-badge {
		display: inline-flex;
		align-items: center;
		padding: 0.25rem 0.65rem;
		border-radius: 999px;
		font-size: 0.78rem;
		font-weight: 700;
		background: var(--brand-cobalt-soft);
		color: var(--brand-cobalt);
		margin-bottom: 0.55rem;
	}

	.dash-hero h1 {
		margin: 0;
		font-family: var(--font-display);
		font-size: clamp(1.5rem, 2.5vw, 2.05rem);
		color: var(--text-primary);
	}

	.hero-sub {
		margin: 0.45rem 0 0;
		color: var(--text-muted);
		font-size: 0.95rem;
		max-width: 68ch;
	}

	.hero-actions {
		display: flex;
		flex-wrap: wrap;
		gap: 0.65rem;
	}

	.kpi-grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
		gap: 0.9rem;
	}

	.kpi-card {
		background: var(--bg-surface);
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-md);
		padding: 1rem 1.15rem;
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
		min-width: 0;
		max-width: 100%;
	}

	.kpi-card--accent {
		background: var(--brand-cobalt-soft);
		border-color: var(--brand-cobalt);
	}

	.kpi-label {
		font-size: 0.82rem;
		color: var(--text-muted);
		font-weight: 600;
	}

	.kpi-val {
		font-family: var(--font-display);
		font-size: 1.55rem;
		color: var(--text-primary);
	}

	.kpi-meta {
		font-size: 0.8rem;
		color: var(--text-secondary);
	}

	.dash-tabs {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
	}

	.tab-btn {
		min-height: 44px;
		padding: 0.55rem 1rem;
		border-radius: var(--radius-sm);
		border: 1px solid var(--border-subtle);
		background: var(--bg-surface);
		color: var(--text-secondary);
		font-weight: 600;
		font-size: 0.9rem;
		cursor: pointer;
		transition: background 140ms ease, color 140ms ease, border-color 140ms ease;
	}

	.tab-btn:hover {
		border-color: var(--border-strong);
		color: var(--text-primary);
	}

	.tab-btn--active {
		background: var(--brand-cobalt);
		border-color: var(--brand-cobalt);
		color: var(--text-on-brand);
	}

	.panel-card {
		background: var(--bg-surface);
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-lg);
		padding: 1.25rem;
		display: flex;
		flex-direction: column;
		gap: 1rem;
		min-width: 0;
		max-width: 100%;
	}

	.panel-head {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		align-items: flex-end;
		gap: 0.9rem;
	}

	.panel-head h2 {
		margin: 0;
		font-family: var(--font-display);
		font-size: 1.2rem;
		color: var(--text-primary);
	}

	.panel-desc {
		margin: 0.3rem 0 0;
		color: var(--text-muted);
		font-size: 0.88rem;
	}

	.toolbar {
		display: flex;
		flex-wrap: wrap;
		gap: 0.55rem;
	}

	.toolbar input,
	.toolbar select,
	.inline-form select,
	.room-fields input {
		min-height: 44px;
		padding: 0.5rem 0.75rem;
		border-radius: var(--radius-sm);
		border: 1px solid var(--border-subtle);
		background: var(--bg-elevated);
		color: var(--text-primary);
		font-size: 0.9rem;
		max-width: 100%;
	}

	.table-scroll {
		width: 100%;
		overflow-x: auto;
	}

	.data-table {
		width: 100%;
		border-collapse: collapse;
		font-size: 0.9rem;
	}

	.data-table th,
	.data-table td {
		text-align: left;
		padding: 0.75rem 0.65rem;
		border-bottom: 1px solid var(--border-subtle);
		vertical-align: middle;
	}

	.data-table th {
		font-size: 0.8rem;
		text-transform: uppercase;
		letter-spacing: 0.04em;
		color: var(--text-muted);
	}

	.inline-form {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.45rem;
	}

	.card-stack {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
	}

	.split-grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
		gap: 1rem;
		min-width: 0;
	}

	.item-card {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		align-items: center;
		gap: 0.9rem;
		padding: 0.95rem 1.05rem;
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-md);
		background: var(--bg-elevated);
		min-width: 0;
		max-width: 100%;
	}

	.item-main {
		flex: 1 1 260px;
		min-width: 0;
	}

	.item-main h3 {
		margin: 0.35rem 0 0.2rem;
		font-size: 1rem;
		color: var(--text-primary);
	}

	.item-badges {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.4rem;
	}

	.item-meta,
	.item-time,
	.item-note,
	.sub-mono {
		margin: 0.15rem 0 0;
		font-size: 0.84rem;
		color: var(--text-muted);
		overflow-wrap: anywhere;
	}

	.item-note {
		color: var(--text-secondary);
	}

	.item-actions {
		display: flex;
		flex-wrap: wrap;
		gap: 0.45rem;
	}

	.room-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
		gap: 0.85rem;
	}

	.room-config-card {
		border: 1px solid var(--border-subtle);
		background: var(--bg-elevated);
		border-radius: var(--radius-md);
		padding: 1rem;
		display: flex;
		flex-direction: column;
		gap: 0.65rem;
		min-width: 0;
		max-width: 100%;
	}

	.room-config-card h3 {
		margin: 0;
		font-size: 0.98rem;
		color: var(--text-primary);
	}

	.room-top,
	.room-footer {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 0.5rem;
	}

	.room-fields {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 0.55rem;
	}

	.room-fields label {
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
		font-size: 0.78rem;
		color: var(--text-muted);
		min-width: 0;
	}

	.check-row {
		display: inline-flex;
		align-items: center;
		gap: 0.45rem;
		font-size: 0.86rem;
		color: var(--text-primary);
		min-height: 44px;
	}

	.code-tag,
	.pill {
		display: inline-flex;
		align-items: center;
		padding: 0.18rem 0.55rem;
		border-radius: 999px;
		font-size: 0.76rem;
		font-weight: 600;
		background: var(--bg-sunken);
		color: var(--text-secondary);
	}

	.pill--disetujui,
	.pill--dipakai,
	.pill--lunas,
	.pill--selesai,
	.pill--pj {
		background: var(--state-open-bg);
		color: var(--state-open);
	}

	.pill--menunggu,
	.pill--menunggu_dosen,
	.pill--menunggu_tu,
	.pill--terbuka,
	.pill--dosen,
	.pill--admin {
		background: var(--state-busy-bg);
		color: var(--state-busy);
	}

	.pill--ditolak,
	.pill--dibatalkan,
	.pill--superadmin {
		background: var(--state-danger-bg);
		color: var(--state-danger);
	}

	.btn {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-height: 44px;
		padding: 0.5rem 0.95rem;
		border-radius: var(--radius-sm);
		font-weight: 600;
		font-size: 0.88rem;
		text-decoration: none;
		cursor: pointer;
		border: 1px solid transparent;
	}

	.btn-sm {
		padding: 0.45rem 0.8rem;
		font-size: 0.84rem;
	}

	.btn-primary {
		background: var(--brand-cobalt);
		color: var(--text-on-brand);
	}

	.btn-outline {
		background: var(--bg-surface);
		color: var(--text-primary);
		border-color: var(--border-strong);
	}

	.btn-danger {
		background: var(--state-danger-bg);
		color: var(--state-danger);
		border-color: var(--state-danger);
	}

	.btn-ghost {
		background: transparent;
		color: var(--text-muted);
	}

	.alert {
		padding: 0.85rem 1rem;
		border-radius: var(--radius-sm);
		font-size: 0.92rem;
		font-weight: 500;
	}

	.alert-success {
		background: var(--state-open-bg);
		color: var(--state-open);
		border: 1px solid var(--state-open);
	}

	.alert-error {
		background: var(--state-danger-bg);
		color: var(--state-danger);
		border: 1px solid var(--state-danger);
	}

	.empty-note {
		margin: 0;
		padding: 1rem;
		background: var(--bg-elevated);
		border-radius: var(--radius-sm);
		color: var(--text-muted);
	}

	@media (max-width: 680px) {
		.dash-page {
			padding: 1.1rem 0.85rem 7.25rem;
		}
		.room-fields {
			grid-template-columns: 1fr;
		}
	}
</style>
