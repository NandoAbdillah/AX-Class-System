<script lang="ts">
	import { enhance } from '$app/forms';
	import AxIcon, { type AxIconName } from '#lib/components/AxIcon.svelte';
	import TuQrConsole from '#lib/components/lyfeeax/TuQrConsole.svelte';
	import ProdiBadge from '#lib/components/ProdiBadge.svelte';
	import { OFFICIAL_PRODI, PRODI_SHORT } from '#lib/prodi.js';
	import { JTIF_LOGO, PRODI_LOGOS } from '#lib/prodiLogos.js';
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
	let roomSearch = $state('');
	let roomTypeFilter = $state('semua');
	let krsAngkatanFilter = $state('semua');
	let krsHariFilter = $state('semua');
	let krsSearch = $state('');

	let krsEditId = $state<number | null>(null);
	let krsKode = $state('');
	let krsNamaMatkul = $state('');
	let krsNamaKelas = $state('');
	let krsAngkatan = $state('2025');
	let krsSemester = $state('2026/2027-Ganjil');
	let krsProdi = $state('S1 Teknik Informatika');
	let krsSks = $state('3');
	let krsRuangId = $state('');
	let krsHari = $state('1');
	let krsJamMulai = $state('08:00');
	let krsJamSelesai = $state('10:30');
	let krsDosenId = $state('');
	let krsAktif = $state(true);

	const superadmin = $derived(isSuperadmin(data.user.peran));
	const facilityAdmin = $derived(isFacilityAdminRole(data.user.peran));
	const isDosen = $derived(data.user.peran === 'dosen');
	const panelTitle = $derived(dashboardLabelForRole(data.user.peran));

	let dosenProdiAjar = $state<string[]>([...OFFICIAL_PRODI]);
	let dosenMatkulMode = $state<'semua' | 'pilih'>('semua');
	let dosenMatkulAjar = $state<string[]>([]);

	$effect(() => {
		if (!data.dosenScope) return;
		dosenProdiAjar =
			data.dosenScope.prodiAjar.length > 0 ? [...data.dosenScope.prodiAjar] : [...OFFICIAL_PRODI];
		dosenMatkulMode = data.dosenScope.matkulAjar.length === 0 ? 'semua' : 'pilih';
		dosenMatkulAjar = [...data.dosenScope.matkulAjar];
	});

	const filteredDosenMatkul = $derived(
		(data.matkulOptions ?? []).filter((m: { prodi: string; kode_matkul: string; nama_matkul: string }) =>
			dosenProdiAjar.includes(m.prodi)
		)
	);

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

	const availableTabs = $derived.by<Array<{ id: string; label: string; icon: AxIconName }>>(() => {
		if (superadmin) {
			return [
				{ id: 'pengguna', label: 'Semua Pengguna & Role', icon: 'users' },
				{ id: 'ruang', label: 'Manajemen Ruang', icon: 'layers' },
				{ id: 'krs', label: 'Jadwal Universal (KRS)', icon: 'graduation' },
				{ id: 'jadwal', label: 'Persetujuan Jadwal', icon: 'clipboard-check' },
				{ id: 'qr_kelas', label: 'QR Kelas Realtime', icon: 'qr' },
				{ id: 'sewa_tiket', label: 'Sewa & Tiket Fasilitas', icon: 'receipt' },
				{ id: 'mahasiswa_pj', label: 'Penetapan PJ Kelas', icon: 'spark-check' }
			];
		}
		if (data.user.peran === 'admin') {
			return [
				{ id: 'jadwal', label: 'Persetujuan Jadwal', icon: 'clipboard-check' },
				{ id: 'qr_kelas', label: 'QR Kelas Realtime', icon: 'qr' },
				{ id: 'sewa_tiket', label: 'Sewa & Tiket Fasilitas', icon: 'receipt' },
				{ id: 'mahasiswa_pj', label: 'Penetapan PJ Kelas', icon: 'spark-check' }
			];
		}
		return [
			{ id: 'jadwal', label: 'Jadwal & Persetujuan', icon: 'clipboard-check' },
			{ id: 'mahasiswa_pj', label: 'Kelola PJ Kelas', icon: 'spark-check' }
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
		const q = roomSearch.trim().toLowerCase();
		return data.allRooms.filter((r) => {
			if (floorFilter !== 'semua' && String(r.lantai) !== floorFilter) return false;
			if (roomTypeFilter !== 'semua' && r.tipe_ruang !== roomTypeFilter) return false;
			if (!q) return true;
			const fasText = (r.fasilitas ?? []).join(' ').toLowerCase();
			return (
				r.kode_ruang.toLowerCase().includes(q) ||
				r.nama_ruang.toLowerCase().includes(q) ||
				fasText.includes(q) ||
				(r.keterangan_khusus ?? '').toLowerCase().includes(q)
			);
		});
	});

	const filteredKrsSchedules = $derived.by(() => {
		const q = krsSearch.trim().toLowerCase();
		return (data.universalSchedules ?? []).filter((item) => {
			if (krsAngkatanFilter !== 'semua' && String(item.angkatan) !== krsAngkatanFilter) {
				return false;
			}
			if (krsHariFilter !== 'semua' && String(item.hari_jadwal) !== krsHariFilter) {
				return false;
			}
			if (!q) return true;
			return (
				item.kode_matkul.toLowerCase().includes(q) ||
				item.nama_matkul.toLowerCase().includes(q) ||
				item.nama_kelas.toLowerCase().includes(q) ||
				(item.kode_ruang ?? '').toLowerCase().includes(q) ||
				(item.nama_dosen ?? '').toLowerCase().includes(q) ||
				item.prodi.toLowerCase().includes(q)
			);
		});
	});

	const krsDosenOptions = $derived(
		data.allUsers.filter((u) => u.peran === 'dosen' || u.peran === 'superadmin')
	);

	const krsRoomOptions = $derived(
		data.allRooms.filter(
			(r) => r.aktif && r.tipe_ruang !== 'dosen' && r.tipe_ruang !== 'fasilitas'
		)
	);

	const HARI_LABELS: Record<number, string> = {
		1: 'Senin',
		2: 'Selasa',
		3: 'Rabu',
		4: 'Kamis',
		5: 'Jumat',
		6: 'Sabtu'
	};

	function formatHari(hari: number | null) {
		if (!hari) return '-';
		return HARI_LABELS[hari] ?? `Hari ${hari}`;
	}

	function startEditKrs(row: Record<string, any>) {
		krsEditId = Number(row.id_kelas);
		krsKode = String(row.kode_matkul ?? '');
		krsNamaMatkul = String(row.nama_matkul ?? '');
		krsNamaKelas = String(row.nama_kelas ?? '');
		krsAngkatan = String(row.angkatan ?? '2025');
		krsSemester = String(row.semester ?? '2026/2027-Ganjil');
		const rawProdi = String(row.prodi ?? '').trim();
		const normalizedProdi = rawProdi.startsWith('S1 ') ? rawProdi : `S1 ${rawProdi}`;
		krsProdi = [
			'S1 Sistem Informasi',
			'S1 Teknik Informatika',
			'S1 Pendidikan Teknologi Informasi'
		].includes(normalizedProdi)
			? normalizedProdi
			: 'S1 Teknik Informatika';
		krsSks = String(row.sks ?? '3');
		krsRuangId = row.id_ruang_tetap ? String(row.id_ruang_tetap) : '';
		krsHari = row.hari_jadwal ? String(row.hari_jadwal) : '1';
		krsJamMulai = String(row.jam_mulai ?? '08:00');
		krsJamSelesai = String(row.jam_selesai ?? '10:30');
		krsDosenId = row.id_dosen ? String(row.id_dosen) : '';
		krsAktif = Boolean(row.aktif);
	}

	function resetKrsForm() {
		krsEditId = null;
		krsKode = '';
		krsNamaMatkul = '';
		krsNamaKelas = '';
		krsSks = '3';
		krsRuangId = '';
		krsDosenId = '';
		krsAktif = true;
	}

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

	<section class="kpi-grid" data-tour="dash-kpi" aria-label="Ringkasan Operasional">
		<article class="kpi-card">
			<span class="kpi-label">
				<AxIcon name="clock" size={14} />
				<span>Menunggu Persetujuan</span>
			</span>
			<strong class="kpi-val">{pendingBookingsCount}</strong>
			<span class="kpi-meta">{approvedBookingsCount} jadwal aktif disetujui</span>
		</article>

		<article class="kpi-card">
			<span class="kpi-label">
				<AxIcon name="users" size={14} />
				<span>PJ Kelas Aktif</span>
			</span>
			<strong class="kpi-val">{pjCount}</strong>
			<span class="kpi-meta">dari {data.studentAccounts.length} akun mahasiswa</span>
		</article>

		{#if facilityAdmin}
			<article class="kpi-card">
				<span class="kpi-label">
					<AxIcon name="receipt" size={14} />
					<span>Tagihan Sewa</span>
				</span>
				<strong class="kpi-val">{pendingInvoicesCount} pending</strong>
				<span class="kpi-meta">Lunas: {formatRupiah(paidRevenue)}</span>
			</article>

			<article class="kpi-card">
				<span class="kpi-label">
					<AxIcon name="wrench" size={14} />
					<span>Tiket Fasilitas Terbuka</span>
				</span>
				<strong class="kpi-val">{openTicketsCount}</strong>
				<span class="kpi-meta">dari {data.tickets.length} laporan masuk</span>
			</article>
		{/if}

		{#if superadmin}
			<article class="kpi-card kpi-card--accent">
				<span class="kpi-label">
					<AxIcon name="layers" size={14} />
					<span>Total Akun &amp; Ruang</span>
				</span>
				<strong class="kpi-val">{data.allUsers.length} Akun</strong>
				<span class="kpi-meta">
					{data.allRooms.filter((r) => r.aktif).length} dari {data.allRooms.length} ruang aktif
				</span>
			</article>
		{/if}
	</section>

	<nav class="dash-tabs" data-tour="dash-tabs" aria-label="Menu Pengelolaan">
		{#each availableTabs as tab (tab.id)}
			<button
				type="button"
				class="tab-btn"
				class:tab-btn--active={activeTab === tab.id}
				onclick={() => (userSelectedTab = tab.id)}
			>
				<AxIcon name={tab.icon} size={16} />
				<span>{tab.label}</span>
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
							<th>Nama &amp; Status</th>
							<th>Email</th>
							<th>Prodi</th>
							<th>Role Saat Ini</th>
							<th>Ubah Role</th>
							<th>Tindakan Akun</th>
						</tr>
					</thead>
					<tbody>
						{#each filteredUsers as u (u.id_pengguna)}
							{@const isSelfOrSuper =
								u.id_pengguna === data.user.id_pengguna || u.peran === 'superadmin'}
							<tr class:row-banned={u.is_banned}>
								<td>
									<div class="user-name-line">
										<strong>{u.nama_lengkap}</strong>
										{#if u.is_banned}
											<span class="pill pill--dibatalkan">Banned</span>
										{/if}
									</div>
									<div class="sub-mono font-mono">{u.xp} XP</div>
									{#if u.is_banned && u.alasan_banned}
										<div class="ban-reason">{u.alasan_banned}</div>
									{/if}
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
								<td>
									{#if isSelfOrSuper}
										<span class="sub-mono">Terlindungi</span>
									{:else}
										<div class="user-ops">
											<form method="POST" action="?/toggleBanUser" class="inline-form" use:enhance>
												<input type="hidden" name="id_pengguna" value={u.id_pengguna} />
												<input type="hidden" name="is_banned" value={u.is_banned ? 'false' : 'true'} />
												{#if !u.is_banned}
													<input
														type="text"
														name="alasan_banned"
														class="reason-input"
														placeholder="Alasan ban (opsional)"
														maxlength="180"
														aria-label={`Alasan blokir ${u.nama_lengkap}`}
													/>
												{/if}
												<button
													type="submit"
													class={u.is_banned ? 'btn btn-outline btn-sm' : 'btn btn-danger btn-sm'}
												>
													{u.is_banned ? 'Buka Ban' : 'Ban'}
												</button>
											</form>
											<form method="POST" action="?/deleteUser" use:enhance>
												<input type="hidden" name="id_pengguna" value={u.id_pengguna} />
												<button
													type="submit"
													class="btn btn-danger btn-sm"
													onclick={(e) => {
														if (!confirm(`Hapus permanen akun ${u.nama_lengkap}?`)) {
															e.preventDefault();
														}
													}}
												>
													Hapus
												</button>
											</form>
										</div>
									{/if}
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
					<h2 id="rooms-heading">Manajemen Ruang &amp; Fasilitas Gedung A10 ({filteredRooms.length})</h2>
				</div>
				<div class="toolbar">
					<input
						type="search"
						placeholder="Cari kode, nama, fasilitas, catatan..."
						bind:value={roomSearch}
						aria-label="Cari ruangan"
					/>
					<select bind:value={floorFilter} aria-label="Filter lantai">
						<option value="semua">Semua Lantai</option>
						<option value="1">Lantai 1</option>
						<option value="2">Lantai 2</option>
						<option value="3">Lantai 3</option>
						<option value="4">Lantai 4</option>
					</select>
					<select bind:value={roomTypeFilter} aria-label="Filter tipe ruang">
						<option value="semua">Semua Tipe</option>
						<option value="kelas">Kelas</option>
						<option value="lab">Lab</option>
						<option value="auditorium">Auditorium</option>
						<option value="dosen">Ruang Dosen</option>
						<option value="fasilitas">Fasilitas / Kantor</option>
					</select>
				</div>
			</div>

			<div class="room-grid">
				{#each filteredRooms as room (room.id_ruang)}
					<article class="room-config-card">
						<div class="room-top">
							<span class="code-tag font-mono">{room.kode_ruang}</span>
							<div class="item-badges">
								<span class="pill">{room.tipe_ruang} · Lt {room.lantai}</span>
								<span class="pill" class:pill--disetujui={room.aktif} class:pill--dibatalkan={!room.aktif}>
									{room.aktif ? 'Aktif' : 'Nonaktif'}
								</span>
							</div>
						</div>

						<h3>{room.nama_ruang}</h3>

						<p class="item-meta">
							Kapasitas <strong>{room.kapasitas} kursi</strong> · Tarif <strong>{formatRupiah(room.tarif_sewa)}</strong>
							{#if room.ramah_difabel}
								· Ramah Kursi Roda
							{/if}
						</p>

						<div class="fac-chip-list" aria-label={`Fasilitas ${room.kode_ruang}`}>
							{#if (room.fasilitas ?? []).length === 0}
								<span class="sub-mono">Belum ada data fasilitas tercatat.</span>
							{:else}
								{#each room.fasilitas as fas (fas)}
									<span class="fac-chip">{fas}</span>
								{/each}
							{/if}
						</div>

						{#if room.keterangan_khusus}
							<div class="room-note-box">
								<strong>Keterangan Khusus:</strong>
								<span>{room.keterangan_khusus}</span>
							</div>
						{/if}

						<details class="room-edit-details">
							<summary class="edit-summary">Edit Detail, Fasilitas &amp; Keterangan</summary>
							<form method="POST" action="?/updateRoomConfig" class="room-edit-form" use:enhance>
								<input type="hidden" name="id_ruang" value={room.id_ruang} />

								<label>
									<span>Nama Ruang</span>
									<input type="text" name="nama_ruang" value={room.nama_ruang} maxlength="100" required />
								</label>

								<div class="room-fields">
									<label>
										<span>Lantai</span>
										<select name="lantai" value={String(room.lantai)}>
											<option value="1">Lantai 1</option>
											<option value="2">Lantai 2</option>
											<option value="3">Lantai 3</option>
											<option value="4">Lantai 4</option>
										</select>
									</label>
									<label>
										<span>Tipe Ruang</span>
										<select name="tipe_ruang" value={room.tipe_ruang}>
											<option value="kelas">Kelas</option>
											<option value="lab">Lab</option>
											<option value="auditorium">Auditorium</option>
											<option value="dosen">Ruang Dosen</option>
											<option value="fasilitas">Fasilitas / Kantor</option>
										</select>
									</label>
								</div>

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

								<label>
									<span>Fasilitas (pisahkan dengan koma)</span>
									<input
										type="text"
										name="fasilitas"
										value={(room.fasilitas ?? []).join(', ')}
										placeholder="Proyektor, AC, Whiteboard"
									/>
								</label>

								<label>
									<span>Keterangan Khusus</span>
									<textarea
										name="keterangan_khusus"
										rows="2"
										maxlength="300"
										placeholder="Contoh: Khusus praktikum jaringan, kunci diambil di TU"
									>{room.keterangan_khusus ?? ''}</textarea>
								</label>

								<div class="room-checks">
									<label class="check-row">
										<input type="checkbox" name="ramah_difabel" checked={room.ramah_difabel} />
										<span>Ramah Difabel</span>
									</label>
									<label class="check-row">
										<input type="checkbox" name="aktif" checked={room.aktif} />
										<span>Ruang Aktif</span>
									</label>
								</div>

								<button type="submit" class="btn btn-primary btn-sm">Simpan Perubahan Ruang</button>
							</form>
						</details>
					</article>
				{/each}
			</div>
		</section>
	{:else if activeTab === 'krs' && superadmin}
		<div class="krs-layout">
			<section class="panel-card" aria-labelledby="krs-form-heading">
				<div class="panel-head">
					<h2 id="krs-form-heading">
						{krsEditId ? 'Edit Jadwal Universal (KRS)' : 'Input Jadwal Universal (KRS)'}
					</h2>
					{#if krsEditId}
						<button type="button" class="btn btn-outline btn-sm" onclick={resetKrsForm}>
							Batal Edit
						</button>
					{/if}
				</div>

				<form
					method="POST"
					action="?/saveUniversalSchedule"
					class="krs-form"
					use:enhance={() => {
						return async ({ result, update }) => {
							await update();
							if (result.type === 'success') {
								resetKrsForm();
							}
						};
					}}
				>
					{#if krsEditId}
						<input type="hidden" name="id_kelas" value={krsEditId} />
					{/if}

					<div class="krs-grid-fields">
						<label>
							<span>Angkatan Mahasiswa</span>
							<select name="angkatan" bind:value={krsAngkatan} required>
								<option value="2023">Angkatan 2023</option>
								<option value="2024">Angkatan 2024</option>
								<option value="2025">Angkatan 2025</option>
								<option value="2026">Angkatan 2026</option>
							</select>
						</label>

						<label>
							<span>Semester Akademik</span>
							<input
								type="text"
								name="semester"
								bind:value={krsSemester}
								placeholder="2026/2027-Ganjil"
								required
							/>
						</label>

						<label>
							<span>Program Studi</span>
							<select name="prodi" bind:value={krsProdi} required>
								<option value="S1 Sistem Informasi">S1 Sistem Informasi</option>
								<option value="S1 Teknik Informatika">S1 Teknik Informatika</option>
								<option value="S1 Pendidikan Teknologi Informasi">S1 Pendidikan Teknologi Informasi</option>
							</select>
						</label>

						<label>
							<span>Kode Mata Kuliah</span>
							<input
								type="text"
								name="kode_matkul"
								bind:value={krsKode}
								placeholder="Contoh: IF204"
								maxlength="24"
								required
							/>
						</label>

						<label>
							<span>Nama Mata Kuliah</span>
							<input
								type="text"
								name="nama_matkul"
								bind:value={krsNamaMatkul}
								placeholder="Contoh: Pemrograman Berbasis Platform"
								maxlength="120"
								required
							/>
						</label>

						<label>
							<span>Nama Kelas</span>
							<input
								type="text"
								name="nama_kelas"
								bind:value={krsNamaKelas}
								placeholder="Contoh: TI 2024 A"
								maxlength="60"
								required
							/>
						</label>

						<label>
							<span>SKS</span>
							<input type="number" name="sks" min="1" max="6" bind:value={krsSks} required />
						</label>

						<label>
							<span>Hari Kuliah</span>
							<select name="hari_jadwal" bind:value={krsHari} required>
								<option value="1">Senin</option>
								<option value="2">Selasa</option>
								<option value="3">Rabu</option>
								<option value="4">Kamis</option>
								<option value="5">Jumat</option>
								<option value="6">Sabtu</option>
							</select>
						</label>

						<label>
							<span>Jam Mulai</span>
							<input type="time" name="jam_mulai" bind:value={krsJamMulai} required />
						</label>

						<label>
							<span>Jam Selesai</span>
							<input type="time" name="jam_selesai" bind:value={krsJamSelesai} required />
						</label>

						<label>
							<span>Ruang Tetap</span>
							<select name="id_ruang_tetap" bind:value={krsRuangId}>
								<option value="">Belum ditetapkan</option>
								{#each krsRoomOptions as r (r.id_ruang)}
									<option value={String(r.id_ruang)}>
										{r.kode_ruang} · {r.nama_ruang} ({r.kapasitas} kursi)
									</option>
								{/each}
							</select>
						</label>

						<label>
							<span>Dosen Pengampu</span>
							<select name="id_dosen" bind:value={krsDosenId}>
								<option value="">Belum ditetapkan</option>
								{#each krsDosenOptions as d (d.id_pengguna)}
									<option value={String(d.id_pengguna)}>{d.nama_lengkap}</option>
								{/each}
							</select>
						</label>
					</div>

					<div class="room-footer">
						<label class="check-row">
							<input type="checkbox" name="aktif" bind:checked={krsAktif} />
							<span>Jadwal Aktif di KRS Semester Ini</span>
						</label>
						<button type="submit" class="btn btn-primary">
							{krsEditId ? 'Simpan Perubahan Jadwal' : 'Tetapkan Jadwal KRS'}
						</button>
					</div>
				</form>
			</section>

			<section class="panel-card" aria-labelledby="krs-list-heading">
				<div class="panel-head">
					<div>
						<h2 id="krs-list-heading">Daftar Jadwal Universal Universitas ({filteredKrsSchedules.length})</h2>
					</div>
					<div class="toolbar">
						<input
							type="search"
							placeholder="Cari matkul, kelas, ruang, dosen..."
							bind:value={krsSearch}
							aria-label="Cari jadwal KRS"
						/>
						<select bind:value={krsHariFilter} aria-label="Filter hari kuliah">
							<option value="semua">Semua Hari</option>
							<option value="1">Senin</option>
							<option value="2">Selasa</option>
							<option value="3">Rabu</option>
							<option value="4">Kamis</option>
							<option value="5">Jumat</option>
							<option value="6">Sabtu</option>
						</select>
					</div>
				</div>

				<div class="cohort-pills" role="group" aria-label="Filter angkatan mahasiswa">
					{#each [
						{ id: 'semua', label: `Semua (${(data.universalSchedules ?? []).length})` },
						{ id: '2023', label: `Angkatan 2023 (${(data.universalSchedules ?? []).filter((s) => String(s.angkatan) === '2023').length})` },
						{ id: '2024', label: `Angkatan 2024 (${(data.universalSchedules ?? []).filter((s) => String(s.angkatan) === '2024').length})` },
						{ id: '2025', label: `Angkatan 2025 (${(data.universalSchedules ?? []).filter((s) => String(s.angkatan) === '2025').length})` },
						{ id: '2026', label: `Angkatan 2026 (${(data.universalSchedules ?? []).filter((s) => String(s.angkatan) === '2026').length})` }
					] as cohort (cohort.id)}
						<button
							type="button"
							class="tab-btn"
							class:tab-btn--active={krsAngkatanFilter === cohort.id}
							onclick={() => (krsAngkatanFilter = cohort.id)}
						>
							{cohort.label}
						</button>
					{/each}
				</div>

				{#if filteredKrsSchedules.length === 0}
					<p class="empty-note">Belum ada jadwal KRS yang sesuai filter angkatan ini.</p>
				{:else}
					<div class="table-scroll">
						<table class="data-table">
							<thead>
								<tr>
									<th>Angkatan</th>
									<th>Mata Kuliah</th>
									<th>Kelas &amp; Prodi</th>
									<th>Hari &amp; Jam</th>
									<th>Ruang</th>
									<th>Dosen Pengampu</th>
									<th>Aksi</th>
								</tr>
							</thead>
							<tbody>
								{#each filteredKrsSchedules as item (item.id_kelas)}
									<tr>
										<td>
											<span class="pill pill--pj">{item.angkatan}</span>
										</td>
										<td>
											<div class="user-name-line">
												<span class="code-tag font-mono">{item.kode_matkul}</span>
												<strong>{item.nama_matkul}</strong>
											</div>
											<div class="sub-mono font-mono">{item.sks} SKS · {item.semester}</div>
										</td>
										<td>
											<strong>{item.nama_kelas}</strong>
											<div class="sub-mono">{item.prodi}</div>
										</td>
										<td class="font-mono">
											<div>{formatHari(item.hari_jadwal)}</div>
											<div class="sub-mono">{item.jam_mulai ?? '-'} - {item.jam_selesai ?? '-'}</div>
										</td>
										<td>
											{#if item.kode_ruang}
												<span class="code-tag font-mono">{item.kode_ruang}</span>
											{:else}
												<span class="sub-mono">Belum diatur</span>
											{/if}
										</td>
										<td>{item.nama_dosen || 'Belum diatur'}</td>
										<td>
											<div class="user-ops">
												<button
													type="button"
													class="btn btn-outline btn-sm"
													onclick={() => startEditKrs(item)}
												>
													Edit
												</button>
												<form method="POST" action="?/deleteUniversalSchedule" use:enhance>
													<input type="hidden" name="id_kelas" value={item.id_kelas} />
													<button type="submit" class="btn btn-danger btn-sm">Hapus</button>
												</form>
											</div>
										</td>
									</tr>
								{/each}
							</tbody>
						</table>
					</div>
				{/if}
			</section>
		</div>
	{:else if activeTab === 'jadwal'}
		{#if isDosen}
			<section class="panel-card dosen-scope-card" aria-labelledby="dosen-scope-heading">
				<div class="panel-head">
					<div>
						<h2 id="dosen-scope-heading" class="heading-with-crest">
							<img src={JTIF_LOGO} alt="Logo JTIF" width="22" height="21" loading="lazy" decoding="async" data-a11y-keep="true" />
							<span>Cakupan Prodi &amp; Mata Kuliah yang Dipantau</span>
						</h2>
						<p class="panel-desc">
							Dosen dapat mengajar hingga 3 prodi sekaligus. Daftar booking di bawah disaring sesuai prodi dan mata kuliah terpilih (mode testing: seluruh prodi &amp; matkul aktif).
						</p>
					</div>
				</div>

				<form method="POST" action="?/updateDosenScope" class="dosen-scope-form" use:enhance>
					<div class="scope-prodi-grid">
						{#each OFFICIAL_PRODI as item (item)}
							<label class="scope-check-pill">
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

					<div class="scope-mode-bar">
						<label class="scope-radio">
							<input type="radio" name="mode_matkul" value="semua" bind:group={dosenMatkulMode} />
							<span>Pantau Semua Matkul di Prodi Terpilih (Default Testing)</span>
						</label>
						<label class="scope-radio">
							<input type="radio" name="mode_matkul" value="pilih" bind:group={dosenMatkulMode} />
							<span>Pilih Matkul Tertentu</span>
						</label>
					</div>

					{#if dosenMatkulMode === 'pilih'}
						<div class="scope-matkul-grid">
							{#each filteredDosenMatkul as mk (`${mk.prodi}-${mk.kode_matkul}`)}
								<label class="scope-check-pill">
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
										<strong class="font-mono">{mk.kode_matkul}</strong> · {mk.nama_matkul} ({PRODI_SHORT[mk.prodi] ?? mk.prodi})
									</span>
								</label>
							{/each}
						</div>
					{/if}

					<div class="scope-actions">
						<button type="submit" class="btn btn-primary btn-sm">Simpan Cakupan</button>
					</div>
				</form>
			</section>
		{/if}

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
									{#if item.prodi_kelas || item.prodi_pemohon}
										<span class="pill">
											<ProdiBadge prodi={item.prodi_kelas || item.prodi_pemohon} size={15} short compact />
										</span>
									{/if}
								</div>
								<h3>{item.nama_ruang}</h3>
								<p class="item-meta">
									<strong>{item.nama_pemohon}</strong> ({ROLE_LABELS[item.peran_pemohon] ?? item.peran_pemohon})
									{#if item.nama_matkul}
										· [{item.kode_matkul}] {item.nama_matkul} ({item.nama_kelas})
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
									<span class="sub-mono font-mono">
										<ProdiBadge prodi={s.prodi || 'UNESA'} size={15} compact />
									</span>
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
	{:else if activeTab === 'qr_kelas' && facilityAdmin}
		<TuQrConsole />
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
		display: inline-flex;
		align-items: center;
		gap: 6px;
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
		display: inline-flex;
		align-items: center;
		gap: 7px;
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

	.room-fields label,
	.room-edit-form label,
	.krs-grid-fields label {
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
		font-size: 0.78rem;
		color: var(--text-muted);
		min-width: 0;
	}

	.room-edit-form input,
	.room-edit-form select,
	.room-edit-form textarea,
	.krs-grid-fields input,
	.krs-grid-fields select,
	.reason-input {
		min-height: 44px;
		padding: 0.48rem 0.7rem;
		border-radius: var(--radius-sm);
		border: 1px solid var(--border-subtle);
		background: var(--bg-surface);
		color: var(--text-primary);
		font-size: 0.88rem;
		max-width: 100%;
	}

	.room-edit-form textarea {
		min-height: 68px;
		resize: vertical;
	}

	.row-banned {
		background: color-mix(in srgb, var(--state-danger-bg) 42%, transparent);
	}

	.user-name-line {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.4rem;
	}

	.ban-reason {
		margin-top: 0.2rem;
		font-size: 0.78rem;
		color: var(--state-danger);
	}

	.user-ops {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.45rem;
	}

	.reason-input {
		width: 170px;
	}

	.fac-chip-list {
		display: flex;
		flex-wrap: wrap;
		gap: 0.35rem;
	}

	.fac-chip {
		display: inline-flex;
		align-items: center;
		padding: 0.16rem 0.5rem;
		border-radius: var(--radius-xs);
		background: var(--bg-surface);
		border: 1px solid var(--border-subtle);
		font-size: 0.75rem;
		color: var(--text-secondary);
	}

	.room-note-box {
		padding: 0.55rem 0.7rem;
		border-radius: var(--radius-sm);
		background: var(--state-busy-bg);
		color: var(--state-busy);
		font-size: 0.8rem;
		display: flex;
		flex-direction: column;
		gap: 0.15rem;
	}

	.room-edit-details {
		border-top: 1px solid var(--border-subtle);
		padding-top: 0.55rem;
	}

	.edit-summary {
		min-height: 44px;
		display: flex;
		align-items: center;
		cursor: pointer;
		font-weight: 600;
		font-size: 0.84rem;
		color: var(--brand-cobalt);
	}

	.room-edit-form {
		display: flex;
		flex-direction: column;
		gap: 0.65rem;
		padding-top: 0.55rem;
	}

	.room-checks {
		display: flex;
		flex-wrap: wrap;
		gap: 0.85rem;
	}

	.krs-layout {
		display: flex;
		flex-direction: column;
		gap: 1.1rem;
		min-width: 0;
		max-width: 100%;
	}

	.krs-form {
		display: flex;
		flex-direction: column;
		gap: 0.9rem;
	}

	.krs-grid-fields {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
		gap: 0.75rem;
	}

	.cohort-pills {
		display: flex;
		flex-wrap: wrap;
		gap: 0.45rem;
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

	.dosen-scope-card {
		margin-bottom: 1rem;
	}

	.dosen-scope-form {
		display: flex;
		flex-direction: column;
		gap: 0.85rem;
	}

	.scope-prodi-grid,
	.scope-matkul-grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
		gap: 0.55rem;
	}

	.scope-mode-bar {
		display: flex;
		flex-wrap: wrap;
		gap: 1rem;
		align-items: center;
	}

	.scope-check-pill,
	.scope-radio {
		display: inline-flex;
		align-items: center;
		gap: 0.55rem;
		min-height: 44px;
		padding: 0.45rem 0.75rem;
		border-radius: var(--radius-sm);
		border: 1px solid var(--border-subtle);
		background: var(--bg-elevated);
		color: var(--text-primary);
		font-size: 0.84rem;
		cursor: pointer;
	}

	.scope-check-pill input,
	.scope-radio input {
		width: 18px;
		height: 18px;
		accent-color: var(--brand-cobalt);
		flex-shrink: 0;
	}

	.heading-with-crest {
		display: inline-flex;
		align-items: center;
		gap: 8px;
	}

	.heading-with-crest img,
	.scope-check-pill img {
		width: 20px;
		height: 20px;
		object-fit: contain;
		flex-shrink: 0;
	}

	.scope-actions {
		display: flex;
		justify-content: flex-end;
	}

	.scope-actions .btn {
		min-height: 44px;
	}
</style>
