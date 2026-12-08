<script lang="ts">
	import { onMount } from 'svelte';
	import { enhance } from '$app/forms';
	import IsometricCampusTwin, {
		type TwinRoom
	} from '#lib/components/lyfeeax/IsometricCampusTwin.svelte';
	import ChibiMiniAvatar from '#lib/components/lyfeeax/ChibiMiniAvatar.svelte';
	import AvatarCustomizerModal from '#lib/components/lyfeeax/AvatarCustomizerModal.svelte';
	import AxAssistantDrawer from '#lib/components/lyfeeax/AxAssistantDrawer.svelte';
	import BuildingViewer3D from '#lib/studio/components/campus/BuildingViewer3D.svelte';
	import HotspotLayer from '#lib/studio/components/campus/HotspotLayer.svelte';
	import type { HotspotProjection } from '#lib/studio/data/hotspots.ts';
	import { DEFAULT_AVATAR } from '#lib/studio/stores/studio.svelte.ts';
	import type { AvatarConfig } from '#lib/studio/types.ts';

	let { data, form } = $props();

	type FloorTab = '1' | '2' | '3' | '4' | 'auditorium' | '3d';
	type SideTab = 'room' | 'feed' | 'quest';
	type RoomActionTab = 'qr' | 'booking' | 'sewa' | 'ulasan';

	let activeFloor = $state<FloorTab>('1');
	let accessibilityMode = $state(false);
	let sideTab = $state<SideTab>('room');
	let roomActionTab = $state<RoomActionTab>('qr');
	let selectedRoomId = $state<number | null>(null);
	let avatarModalOpen = $state(false);
	let localAvatar = $state<Partial<AvatarConfig> | Record<string, unknown> | null>(null);

	// 3D Exterior state (lazy mounted only when activeFloor === '3d')
	let azimuth = $state(0);
	let pins = $state<HotspotProjection[]>([]);

	// Form states
	let qrTokenInput = $state('');
	let statusBubbleInput = $state('Sedang kelas Pemrograman Platform');
	let bookDate = $state(new Date().toISOString().slice(0, 10));
	let bookStart = $state('08:00');
	let bookEnd = $state('10:00');
	let bookCount = $state(36);
	let bookNote = $state('');
	let rentEventName = $state('');
	let rentMethod = $state('QRIS Sandbox');
	let reviewRating = $state(5);
	let reviewAc = $state('baik');
	let reviewProj = $state('baik');
	let reviewComment = $state('');
	let feedCategory = $state('info_ruang');
	let feedRoomId = $state('');
	let feedContent = $state('');
	let submitting = $state(false);

	const rooms = $derived((data.rooms ?? []) as (TwinRoom & {
		kunci_qr: string;
		bookings: Array<{
			id_peminjaman: number;
			status: string;
			jenis: string;
			waktu_mulai: string;
			waktu_selesai: string;
			nama_pemohon: string | null;
			nama_matkul: string | null;
			catatan: string | null;
		}>;
		reviews: Array<{
			id_ulasan: number;
			rating: number;
			kondisi_ac: string;
			kondisi_proyektor: string;
			komentar: string;
			nama_lengkap: string;
			dibuat_pada: string;
		}>;
	})[]);

	const selectedRoom = $derived(
		rooms.find((r) => r.id_ruang === selectedRoomId) ??
			(activeFloor === 'auditorium'
				? rooms.find((r) => r.tipe_ruang === 'auditorium')
				: rooms.find((r) => String(r.lantai) === activeFloor && r.tipe_ruang !== 'auditorium')) ??
			rooms[0] ??
			null
	);

	const effectiveAvatar = $derived(data.user?.avatar_config ?? localAvatar ?? DEFAULT_AVATAR);

	const userCheckedInHere = $derived(
		Boolean(
			data.user &&
				selectedRoom?.occupants?.some((o) => o.id_pengguna === data.user?.id_pengguna)
		)
	);

	const FLOOR_NAV: { id: FloorTab; label: string; sub: string }[] = [
		{ id: '1', label: 'Lantai 1', sub: 'Kelas & Jalur Inklusi' },
		{ id: '2', label: 'Lantai 2', sub: 'Lab RPL & Basis Data' },
		{ id: '3', label: 'Lantai 3', sub: 'Jaringan & Game Dev' },
		{ id: '4', label: 'Lantai 4', sub: 'Kelas Reguler Atas' },
		{ id: 'auditorium', label: 'Auditorium', sub: ' Panggung & Seminar' },
		{ id: '3d', label: 'Eksterior 3D', sub: 'Model Gedung A10.glb' }
	];

	const CATEGORY_LABELS: Record<string, string> = {
		info_ruang: 'Info Ruang',
		diskusi: 'Diskusi',
		showcase: 'Showcase',
		cari_tim: 'Cari Tim'
	};

	function floorStats(floorId: FloorTab): { open: number; total: number } {
		const list =
			floorId === 'auditorium'
				? rooms.filter((r) => r.tipe_ruang === 'auditorium')
				: rooms.filter((r) => String(r.lantai) === floorId && r.tipe_ruang !== 'auditorium');
		return {
			open: list.filter((r) => r.status_ruang === 'kosong').length,
			total: list.length
		};
	}

	function selectFloor(floorId: FloorTab) {
		activeFloor = floorId;
		if (floorId === '3d') return;
		const firstOnFloor =
			floorId === 'auditorium'
				? rooms.find((r) => r.tipe_ruang === 'auditorium')
				: rooms.find((r) => String(r.lantai) === floorId && r.tipe_ruang !== 'auditorium');
		if (firstOnFloor) {
			selectedRoomId = firstOnFloor.id_ruang;
			qrTokenInput = '';
			if (firstOnFloor.tipe_ruang === 'auditorium') {
				roomActionTab = 'sewa';
			}
		}
	}

	function focusRoom(room: { id_ruang: number; lantai: number; tipe_ruang: string }) {
		activeFloor = room.tipe_ruang === 'auditorium' ? 'auditorium' : (String(room.lantai) as FloorTab);
		selectedRoomId = room.id_ruang;
		sideTab = 'room';
		qrTokenInput = '';
		if (room.tipe_ruang === 'auditorium') {
			roomActionTab = 'sewa';
		}
	}

	function focusRoomByCode(idRuang: number | null, lantai: number | null) {
		if (!idRuang) return;
		const target = rooms.find((r) => r.id_ruang === idRuang);
		if (target) focusRoom(target);
		else if (lantai) selectFloor(String(lantai) as FloorTab);
	}

	function formatRupiah(amount: number): string {
		return new Intl.NumberFormat('id-ID', {
			style: 'currency',
			currency: 'IDR',
			maximumFractionDigits: 0
		}).format(amount);
	}

	function formatJam(value: string | Date): string {
		return new Intl.DateTimeFormat('id-ID', {
			day: '2-digit',
			month: 'short',
			hour: '2-digit',
			minute: '2-digit',
			timeZone: 'Asia/Jakarta'
		}).format(new Date(value));
	}

	function xpTier(xp: number): string {
		if (xp >= 150) return 'Penjaga Gedung A10 (Prioritas Booking)';
		if (xp >= 60) return 'Kontributor Aktif AX';
		return 'Warga Baru Gedung A10';
	}

	onMount(() => {
		try {
			const saved = localStorage.getItem('lyfeeax-avatar');
			if (saved) localAvatar = JSON.parse(saved);
		} catch {}

		const params = new URLSearchParams(window.location.search);
		const qFloor = params.get('floor') as FloorTab | null;
		const qRoom = params.get('room');
		if (qRoom) {
			const match = rooms.find(
				(r) => r.kode_ruang.toLowerCase() === qRoom.toLowerCase() || String(r.id_ruang) === qRoom
			);
			if (match) {
				focusRoom(match);
				return;
			}
		}
		if (qFloor && ['1', '2', '3', '4', 'auditorium', '3d'].includes(qFloor)) {
			selectFloor(qFloor);
		} else if (rooms.length > 0 && selectedRoomId === null) {
			selectedRoomId = rooms[0].id_ruang;
		}
	});
</script>

<svelte:head>
	<title>Virtual Twin Gedung A10 | LyfeeAX UNESA</title>
	<meta
		name="description"
		content="Peta potongan isometric 2.5D Gedung A10 Teknik Informatika UNESA: cek ruang kosong realtime, QR check-in avatar, AX Feed, booking anti-bentrok, dan sewa Auditorium."
	/>
</svelte:head>

<div class="twin-shell container">
	{#if data.dbError}
		<div class="alert alert-error" role="alert">{data.dbError}</div>
	{/if}

	{#if form?.error}
		<div class="alert alert-error" role="alert">{form.error}</div>
	{/if}

	{#if form?.success}
		<div class="alert alert-success" role="status">{form.success}</div>
	{/if}

	<div class="twin-layout">
		<!-- LEFT ARCHITECTURAL RAIL: Floors + Live Counter + Accessibility + Avatar Profile -->
		<aside class="floor-rail" aria-label="Navigasi lantai Gedung A10">
			<div class="rail-card">
				<div class="rail-card__head">
					<h1 class="rail-title">Gedung A10</h1>
					<p class="rail-sub">Pilih lantai untuk melihat ruang kosong dan penghuni aktif.</p>
				</div>

				<div class="floor-list" role="tablist" aria-label="Daftar lantai Gedung A10">
					{#each FLOOR_NAV as item (item.id)}
						{@const stats = item.id !== '3d' ? floorStats(item.id) : null}
						<button
							type="button"
							role="tab"
							class="floor-btn"
							class:active={activeFloor === item.id}
							aria-selected={activeFloor === item.id}
							onclick={() => selectFloor(item.id)}
						>
							<span class="floor-btn__main">
								<strong>{item.label}</strong>
								<small>{item.sub}</small>
							</span>
							{#if stats}
								<span
									class="floor-count font-mono"
									class:has-open={stats.open > 0}
									title={`${stats.open} dari ${stats.total} ruang kosong`}
								>
									{stats.open}/{stats.total}
								</span>
							{:else}
								<span class="floor-count font-mono">GLB</span>
							{/if}
						</button>
					{/each}
				</div>

				<div class="a11y-box">
					<button
						type="button"
						role="switch"
						class="a11y-switch"
						class:is-on={accessibilityMode}
						aria-checked={accessibilityMode}
						onclick={() => {
							accessibilityMode = !accessibilityMode;
							if (accessibilityMode && activeFloor !== '1' && activeFloor !== 'auditorium') {
								selectFloor('1');
							}
						}}
					>
						<span class="a11y-switch__text">
							<strong>Mode Aksesibilitas</strong>
							<small>Sorot ruang &amp; jalur ramah kursi roda</small>
						</span>
						<span class="a11y-switch__track" aria-hidden="true">
							<span class="a11y-switch__thumb"></span>
						</span>
					</button>
				</div>
			</div>

			<div class="profile-card">
				<div class="profile-card__row">
					<ChibiMiniAvatar config={effectiveAvatar} size={52} cropBust />
					<div class="profile-card__info">
						<strong>{data.user ? data.user.nama_lengkap : 'Tamu Kampus'}</strong>
						<span class="font-mono profile-xp">{data.user?.xp ?? 0} XP</span>
						<small>{xpTier(data.user?.xp ?? 0)}</small>
					</div>
				</div>
				<button
					type="button"
					class="btn btn-outline btn-sm profile-btn"
					onclick={() => (avatarModalOpen = true)}
				>
					Kustomisasi Avatar
				</button>
			</div>
		</aside>

		<!-- CENTER STAGE: 2.5D Isometric Cutaway OR 3D Exterior A10.glb -->
		<section class="stage-column" aria-label="Peta visual Gedung A10">
			{#if activeFloor === '3d'}
				<div class="glb-card">
					<div class="glb-card__head">
						<div>
							<span class="code-tag">MODEL 3D . A10.GLB</span>
							<h2>Fasad &amp; Orientasi Gedung A10</h2>
						</div>
						<button type="button" class="btn btn-outline btn-sm" onclick={() => selectFloor('1')}>
							Kembali ke Denah Isometric
						</button>
					</div>
					<div class="glb-viewport">
						<BuildingViewer3D
							{azimuth}
							onazimuthchange={(next) => (azimuth = next)}
							onhotspots={(next) => (pins = next)}
						/>
						<HotspotLayer {pins} />
					</div>
					<p class="glb-caption">
						Geser untuk memutar bangunan 3D atau klik titik oranye pada fasad untuk membaca struktur Gedung A10.
					</p>
				</div>
			{:else}
				<IsometricCampusTwin
					{rooms}
					{activeFloor}
					selectedRoomId={selectedRoom?.id_ruang ?? null}
					{accessibilityMode}
					onselectroom={(r) => focusRoom(r)}
				/>

				<div class="room-strip" aria-label="Daftar ruang pada lantai terpilih">
					{#each rooms.filter((r) =>
						activeFloor === 'auditorium'
							? r.tipe_ruang === 'auditorium'
							: String(r.lantai) === activeFloor && r.tipe_ruang !== 'auditorium'
					) as r (r.id_ruang)}
						<button
							type="button"
							class="strip-card"
							class:is-selected={selectedRoom?.id_ruang === r.id_ruang}
							onclick={() => focusRoom(r)}
						>
							<div class="strip-card__top">
								<span class="code-tag">{r.kode_ruang}</span>
								<span
									class="status-pill"
									class:status-pill--open={r.status_ruang === 'kosong'}
									class:status-pill--busy={r.status_ruang === 'dipakai'}
								>
									{r.status_ruang === 'kosong' ? 'Kosong' : 'Dipakai'}
								</span>
							</div>
							<strong class="strip-card__name">{r.nama_ruang}</strong>
							<div class="strip-card__meta font-mono">
								<span>{r.kapasitas} kursi</span>
								<span>{r.occupants.length} check-in</span>
								{#if r.tarif_sewa > 0}
									<span>{formatRupiah(r.tarif_sewa)}</span>
								{:else}
									<span>Kuliah Gratis</span>
								{/if}
							</div>
						</button>
					{/each}
				</div>
			{/if}
		</section>

		<!-- RIGHT WORKSPACE PANEL: Room Detail / AX Feed / Quest & XP -->
		<aside class="context-panel" aria-label="Panel detail ruang dan komunitas AX">
			<div class="panel-tabs" role="tablist" aria-label="Mode panel kanan">
				<button
					type="button"
					role="tab"
					class="panel-tab"
					class:active={sideTab === 'room'}
					aria-selected={sideTab === 'room'}
					onclick={() => (sideTab = 'room')}
				>
					Detail Ruang
				</button>
				<button
					type="button"
					role="tab"
					class="panel-tab"
					class:active={sideTab === 'feed'}
					aria-selected={sideTab === 'feed'}
					onclick={() => (sideTab = 'feed')}
				>
					AX Feed ({data.feed.length})
				</button>
				<button
					type="button"
					role="tab"
					class="panel-tab"
					class:active={sideTab === 'quest'}
					aria-selected={sideTab === 'quest'}
					onclick={() => (sideTab = 'quest')}
				>
					Quest &amp; XP
				</button>
			</div>

			{#if sideTab === 'room'}
				{#if selectedRoom}
					<div class="room-detail">
						<header class="room-detail__head">
							<div class="room-detail__badges">
								<span class="code-tag">{selectedRoom.kode_ruang}</span>
								<span
									class="status-pill"
									class:status-pill--open={selectedRoom.status_ruang === 'kosong'}
									class:status-pill--busy={selectedRoom.status_ruang === 'dipakai'}
								>
									{selectedRoom.status_ruang === 'kosong' ? 'Tersedia Sekarang' : 'Sedang Dipakai'}
								</span>
								{#if selectedRoom.ramah_difabel}
									<span class="status-pill status-pill--a11y">Ramah Kursi Roda</span>
								{/if}
							</div>
							<h2>{selectedRoom.nama_ruang}</h2>
							<p class="room-detail__spec">
								Lantai {selectedRoom.lantai} . Kapasitas {selectedRoom.kapasitas} kursi
								{#if selectedRoom.jumlah_ulasan > 0}
									. Rating {selectedRoom.avg_rating}/5 ({selectedRoom.jumlah_ulasan} ulasan)
								{/if}
							</p>
							<div class="facility-tags">
								{#each selectedRoom.fasilitas as fas (fas)}
									<span class="fac-chip">{fas}</span>
								{/each}
							</div>
						</header>

						<div class="sub-tabs" role="tablist" aria-label="Aksi ruangan">
							<button
								type="button"
								role="tab"
								class:active={roomActionTab === 'qr'}
								aria-selected={roomActionTab === 'qr'}
								onclick={() => (roomActionTab = 'qr')}
							>
								QR Check-in
							</button>
							<button
								type="button"
								role="tab"
								class:active={roomActionTab === 'booking'}
								aria-selected={roomActionTab === 'booking'}
								onclick={() => (roomActionTab = 'booking')}
							>
								Booking Kelas
							</button>
							<button
								type="button"
								role="tab"
								class:active={roomActionTab === 'sewa'}
								aria-selected={roomActionTab === 'sewa'}
								onclick={() => (roomActionTab = 'sewa')}
							>
								Sewa Ruang
							</button>
							<button
								type="button"
								role="tab"
								class:active={roomActionTab === 'ulasan'}
								aria-selected={roomActionTab === 'ulasan'}
								onclick={() => (roomActionTab = 'ulasan')}
							>
								Ulasan
							</button>
						</div>

						{#if roomActionTab === 'qr'}
							<div class="action-section">
								<h3>Penghuni Aktif ({selectedRoom.occupants.length})</h3>
								{#if selectedRoom.occupants.length === 0}
									<p class="empty-box">
										Belum ada mahasiswa yang check-in QR di {selectedRoom.kode_ruang}. Pindai QR di bawah agar avatar Anda muncul di ruangan ini.
									</p>
								{:else}
									<ul class="occupant-list">
										{#each selectedRoom.occupants as occ (occ.id_kehadiran)}
											<li>
												<ChibiMiniAvatar config={occ.avatar_config} size={38} cropBust />
												<div>
													<strong>{occ.nama_lengkap}</strong>
													<p>{occ.status_pesan}</p>
												</div>
											</li>
										{/each}
									</ul>
								{/if}

								{#if !data.user}
									<div class="login-prompt">
										<p>Masuk akun mahasiswa atau dosen untuk melakukan QR Check-in (+15 XP).</p>
										<a href="/login" class="btn btn-primary btn-sm">Masuk Akun</a>
									</div>
								{:else if userCheckedInHere}
									<form
										method="POST"
										action="?/checkout"
										use:enhance={() => {
											submitting = true;
											return async ({ update }) => {
												await update();
												submitting = false;
											};
										}}
									>
										<input type="hidden" name="id_ruang" value={selectedRoom.id_ruang} />
										<button type="submit" class="btn btn-primary full-width" disabled={submitting}>
											{submitting ? 'Memproses...' : 'Check-out QR Sekarang (+25 XP)'}
										</button>
									</form>
								{:else}
									<form
										method="POST"
										action="?/checkin"
										class="stack-form"
										use:enhance={() => {
											submitting = true;
											return async ({ update }) => {
												await update();
												submitting = false;
											};
										}}
									>
										<input type="hidden" name="id_ruang" value={selectedRoom.id_ruang} />
										<div class="field-group">
											<div class="label-row">
												<label for="qr-input">Token QR Pintu Ruang</label>
												<button
													type="button"
													class="link-btn"
													onclick={() => (qrTokenInput = selectedRoom.kunci_qr)}
												>
													Pindai QR Ruang
												</button>
											</div>
											<input
												id="qr-input"
												name="kode_qr"
												type="text"
												class="font-mono"
												bind:value={qrTokenInput}
												placeholder={`Klik Pindai QR (${selectedRoom.kunci_qr})`}
												required
											/>
										</div>
										<div class="field-group">
											<label for="bubble-input">Gelembung Status Avatar</label>
											<input
												id="bubble-input"
												name="status_pesan"
												type="text"
												maxlength="90"
												bind:value={statusBubbleInput}
												placeholder="Contoh: Lagi kelas Pemweb / Cari tim lomba"
												required
											/>
										</div>
										<button type="submit" class="btn btn-primary full-width" disabled={submitting}>
											{submitting ? 'Memverifikasi QR...' : 'Check-in QR ke Ruangan (+15 XP)'}
										</button>
									</form>
								{/if}

								<div class="schedule-mini">
									<h4>Jadwal Hari Ini &amp; Mendatang</h4>
									{#if selectedRoom.bookings.length === 0}
										<p class="empty-box">Tidak ada jadwal kuliah tercatat dalam waktu dekat.</p>
									{:else}
										<ul>
											{#each selectedRoom.bookings.slice(0, 4) as b (b.id_peminjaman)}
												<li>
													<span class="font-mono">{formatJam(b.waktu_mulai)} - {formatJam(b.waktu_selesai)}</span>
													<strong>{b.nama_matkul ?? b.catatan ?? 'Peminjaman Ruang'}</strong>
													<small>Pemohon: {b.nama_pemohon ?? 'Sivitas'} ({b.status.replaceAll('_', ' ')})</small>
												</li>
											{/each}
										</ul>
									{/if}
								</div>
							</div>
						{:else if roomActionTab === 'booking'}
							<div class="action-section">
								<h3>Booking Kelas Kuliah (Gratis)</h3>
								<p class="helper-copy">
									Dilindungi constraint PostgreSQL <code class="font-mono">cegah_bentrok_ruang</code> agar jadwal tidak pernah tumpang tindih.
								</p>
								{#if !data.user}
									<div class="login-prompt">
										<p>Masuk akun PJ Kelas, Mahasiswa, atau Dosen untuk meminjam ruang.</p>
										<a href="/login" class="btn btn-primary btn-sm">Masuk Akun</a>
									</div>
								{:else}
									<form
										method="POST"
										action="?/bookClass"
										class="stack-form"
										use:enhance={() => {
											submitting = true;
											return async ({ result, update }) => {
												await update();
												submitting = false;
												if (result.type === 'success') bookNote = '';
											};
										}}
									>
										<input type="hidden" name="id_ruang" value={selectedRoom.id_ruang} />
										<div class="field-group">
											<label for="bk-kelas">Mata Kuliah (Opsional)</label>
											<select id="bk-kelas" name="id_kelas">
												<option value="">Kegiatan studi mandiri / diskusi kelas</option>
												{#each data.kelas as k (k.id_kelas)}
													<option value={k.id_kelas}>
														{k.kode_matkul} - {k.nama_matkul} ({k.nama_kelas})
													</option>
												{/each}
											</select>
										</div>
										<div class="field-group">
											<label for="bk-jenis">Jenis Peminjaman</label>
											<select id="bk-jenis" name="jenis">
												<option value="tambahan">Kelas Pengganti / Tambahan</option>
												<option value="reguler">Kuliah Reguler</option>
												<option value="pindah">Pindah Ruangan</option>
											</select>
										</div>
										<div class="field-group">
											<label for="bk-date">Tanggal</label>
											<input id="bk-date" name="tanggal" type="date" bind:value={bookDate} required />
										</div>
										<div class="two-col">
											<div class="field-group">
												<label for="bk-start">Mulai</label>
												<input id="bk-start" name="jam_mulai" type="time" bind:value={bookStart} required />
											</div>
											<div class="field-group">
												<label for="bk-end">Selesai</label>
												<input id="bk-end" name="jam_selesai" type="time" bind:value={bookEnd} required />
											</div>
										</div>
										<div class="field-group">
											<label for="bk-count">Estimasi Peserta</label>
											<input id="bk-count" name="jumlah_mahasiswa" type="number" min="1" max={selectedRoom.kapasitas} bind:value={bookCount} required />
										</div>
										<div class="field-group">
											<label for="bk-note">Keperluan Perkuliahan</label>
											<textarea id="bk-note" name="catatan" rows="2" bind:value={bookNote} placeholder="Contoh: Kelas pengganti Pemrograman Berbasis Platform TI-G" required></textarea>
										</div>
										<button type="submit" class="btn btn-primary full-width" disabled={submitting}>
											{submitting ? 'Memeriksa Bentrok...' : `Booking ${selectedRoom.kode_ruang}`}
										</button>
									</form>
								{/if}
							</div>
						{:else if roomActionTab === 'sewa'}
							<div class="action-section">
								<h3>Sewa Auditorium &amp; Ruang Kegiatan</h3>
								<div class="tariff-banner">
									<span>Tarif Sewa Kegiatan</span>
									<strong class="font-mono">
										{formatRupiah(selectedRoom.tarif_sewa > 0 ? selectedRoom.tarif_sewa : 250000)} / sesi
									</strong>
								</div>
								{#if !data.user}
									<div class="login-prompt">
										<p>Masuk akun untuk membuat invoice Payment Gateway Sandbox.</p>
										<a href="/login" class="btn btn-primary btn-sm">Masuk Akun</a>
									</div>
								{:else}
									<form
										method="POST"
										action="?/rentRoom"
										class="stack-form"
										use:enhance={() => {
											submitting = true;
											return async ({ result, update }) => {
												await update();
												submitting = false;
												if (result.type === 'success') rentEventName = '';
											};
										}}
									>
										<input type="hidden" name="id_ruang" value={selectedRoom.id_ruang} />
										<div class="field-group">
											<label for="rt-event">Nama Acara / Seminar / Workshop</label>
											<input
												id="rt-event"
												name="nama_acara"
												type="text"
												bind:value={rentEventName}
												placeholder="Contoh: Seminar Nasional AI HMJ Teknik Informatika"
												required
											/>
										</div>
										<div class="field-group">
											<label for="rt-date">Tanggal Kegiatan</label>
											<input id="rt-date" name="tanggal" type="date" bind:value={bookDate} required />
										</div>
										<div class="two-col">
											<div class="field-group">
												<label for="rt-start">Jam Mulai</label>
												<input id="rt-start" name="jam_mulai" type="time" bind:value={bookStart} required />
											</div>
											<div class="field-group">
												<label for="rt-end">Jam Selesai</label>
												<input id="rt-end" name="jam_selesai" type="time" bind:value={bookEnd} required />
											</div>
										</div>
										<div class="field-group">
											<label for="rt-method">Metode Payment Gateway Sandbox</label>
											<select id="rt-method" name="metode_bayar" bind:value={rentMethod}>
												<option value="QRIS Sandbox">QRIS Sandbox (Midtrans/Xendit Sim)</option>
												<option value="Virtual Account BNI">Virtual Account BNI Sandbox</option>
												<option value="Virtual Account Mandiri">Virtual Account Mandiri Sandbox</option>
											</select>
										</div>
										<button type="submit" class="btn btn-primary full-width" disabled={submitting}>
											{submitting ? 'Membuat Invoice...' : 'Buat Invoice Sewa Ruang'}
										</button>
									</form>

									{#if data.invoices.length > 0}
										<div class="invoice-list">
											<h4>Invoice Sewa Anda</h4>
											{#each data.invoices as inv (inv.id_transaksi)}
												<div class="invoice-card">
													<div class="invoice-card__top">
														<span class="code-tag">{inv.kode_invoice}</span>
														<span
															class="status-pill"
															class:status-pill--open={inv.status_bayar === 'lunas'}
															class:status-pill--busy={inv.status_bayar !== 'lunas'}
														>
															{inv.status_bayar.toUpperCase()}
														</span>
													</div>
													<strong>{inv.nama_acara} ({inv.kode_ruang})</strong>
													<p class="font-mono">{formatRupiah(inv.nominal)} . {inv.metode_bayar}</p>
													{#if inv.status_bayar === 'menunggu'}
														<form method="POST" action="?/paySandbox" use:enhance>
															<input type="hidden" name="kode_invoice" value={inv.kode_invoice} />
															<button type="submit" class="btn btn-secondary btn-sm full-width">
																Simulasikan Pembayaran Lunas (+30 XP)
															</button>
														</form>
													{/if}
												</div>
											{/each}
										</div>
									{/if}
								{/if}
							</div>
						{:else}
							<div class="action-section">
								<h3>Ulasan Fasilitas Ruang</h3>
								<p class="helper-copy">
									Rating 1 atau 2 bintang otomatis menerbitkan tiket perbaikan ke Pengelola Gedung A10.
								</p>
								{#if data.user}
									<form
										method="POST"
										action="?/reviewRoom"
										class="stack-form"
										use:enhance={() => {
											submitting = true;
											return async ({ result, update }) => {
												await update();
												submitting = false;
												if (result.type === 'success') reviewComment = '';
											};
										}}
									>
										<input type="hidden" name="id_ruang" value={selectedRoom.id_ruang} />
										<div class="field-group">
											<label for="rv-rating">Rating Kenyamanan (1 sampai 5)</label>
											<select id="rv-rating" name="rating" bind:value={reviewRating}>
												<option value={5}>5 Bintang (Sangat Baik)</option>
												<option value={4}>4 Bintang (Baik)</option>
												<option value={3}>3 Bintang (Cukup)</option>
												<option value={2}>2 Bintang (Butuh Perbaikan)</option>
												<option value={1}>1 Bintang (Rusak / Bermasalah)</option>
											</select>
										</div>
										<div class="two-col">
											<div class="field-group">
												<label for="rv-ac">Kondisi AC</label>
												<select id="rv-ac" name="kondisi_ac" bind:value={reviewAc}>
													<option value="baik">Dingin &amp; Normal</option>
													<option value="kurang_dingin">Kurang Dingin</option>
													<option value="rusak">Mati / Bocor</option>
												</select>
											</div>
											<div class="field-group">
												<label for="rv-proj">Proyektor / Layar</label>
												<select id="rv-proj" name="kondisi_proyektor" bind:value={reviewProj}>
													<option value="baik">Jernih &amp; Normal</option>
													<option value="redup">Redup / Kabel Longgar</option>
													<option value="rusak">Tidak Menyala</option>
												</select>
											</div>
										</div>
										<div class="field-group">
											<label for="rv-comment">Catatan Fasilitas</label>
											<textarea
												id="rv-comment"
												name="komentar"
												rows="2"
												bind:value={reviewComment}
												placeholder="Tuliskan kondisi aktual AC, proyektor, kursi, atau sound system"
												required
											></textarea>
										</div>
										<button type="submit" class="btn btn-primary full-width" disabled={submitting}>
											Kirim Ulasan Fasilitas (+20 XP)
										</button>
									</form>
								{:else}
									<div class="login-prompt">
										<p>Masuk akun untuk memberi rating fasilitas ruang (+20 XP).</p>
										<a href="/login" class="btn btn-primary btn-sm">Masuk Akun</a>
									</div>
								{/if}

								<div class="reviews-list">
									<h4>Riwayat Ulasan ({selectedRoom.reviews.length})</h4>
									{#if selectedRoom.reviews.length === 0}
										<p class="empty-box">
											Belum ada ulasan untuk {selectedRoom.kode_ruang}. Jadilah penghuni pertama yang mengulas fasilitas ruangan ini.
										</p>
									{:else}
										{#each selectedRoom.reviews as rv (rv.id_ulasan)}
											<article class="review-item">
												<div class="review-item__head">
													<strong>{rv.nama_lengkap}</strong>
													<span class="code-tag">{rv.rating}/5</span>
												</div>
												<p>{rv.komentar}</p>
												<small class="font-mono">
													AC: {rv.kondisi_ac.replaceAll('_', ' ')} . Proyektor: {rv.kondisi_proyektor.replaceAll('_', ' ')}
												</small>
											</article>
										{/each}
									{/if}
								</div>
							</div>
						{/if}
					</div>
				{:else}
					<p class="empty-box">Pilih salah satu ruangan pada denah isometric untuk membuka detail.</p>
				{/if}
			{:else if sideTab === 'feed'}
				<div class="feed-panel">
					<h2>AX Feed Gedung A10</h2>
					<p class="helper-copy">
						Kabar ruang kosong, diskusi kuliah, cari tim lomba, dan showcase proyek mahasiswa A10.
					</p>

					{#if data.user}
						<form
							method="POST"
							action="?/postFeed"
							class="stack-form feed-form"
							use:enhance={() => {
								submitting = true;
								return async ({ result, update }) => {
									await update();
									submitting = false;
									if (result.type === 'success') feedContent = '';
								};
							}}
						>
							<div class="two-col">
								<div class="field-group">
									<label for="fd-cat">Kategori</label>
									<select id="fd-cat" name="kategori" bind:value={feedCategory}>
										<option value="info_ruang">Info Ruang</option>
										<option value="cari_tim">Cari Tim Lomba</option>
										<option value="diskusi">Diskusi Kuliah</option>
										<option value="showcase">Project Showcase</option>
									</select>
								</div>
								<div class="field-group">
									<label for="fd-room">Tag Ruang (Opsional)</label>
									<select id="fd-room" name="id_ruang" bind:value={feedRoomId}>
										<option value="">Seluruh Gedung A10</option>
										{#each rooms as r (r.id_ruang)}
											<option value={r.id_ruang}>{r.kode_ruang}</option>
										{/each}
									</select>
								</div>
							</div>
							<div class="field-group">
								<label for="fd-body">Pesan ke Penghuni A10</label>
								<textarea
									id="fd-body"
									name="isi"
									rows="2"
									maxlength="400"
									bind:value={feedContent}
									placeholder="Contoh: A10-201 baru selesai praktikum, kursi kosong dan AC dingin."
									required
								></textarea>
							</div>
							<button type="submit" class="btn btn-primary btn-sm" disabled={submitting}>
								Kirim ke AX Feed (+10 XP)
							</button>
						</form>
					{:else}
						<div class="login-prompt">
							<p>Masuk akun untuk memposting info ruang atau mencari tim lomba di AX Feed.</p>
							<a href="/login" class="btn btn-primary btn-sm">Masuk Akun</a>
						</div>
					{/if}

					<div class="feed-stream">
						{#if data.feed.length === 0}
							<p class="empty-box">
								Belum ada kiriman di AX Feed Gedung A10. Bagikan kabar ruang kosong atau diskusi pertama Anda di atas.
							</p>
						{:else}
							{#each data.feed as post (post.id_post)}
								<article class="feed-item">
									<div class="feed-item__head">
										<ChibiMiniAvatar config={post.avatar_config} size={38} cropBust />
										<div class="feed-item__author">
											<strong>{post.nama_lengkap}</strong>
											<span>{CATEGORY_LABELS[post.kategori] ?? post.kategori} . {formatJam(post.dibuat_pada)}</span>
										</div>
										{#if post.kode_ruang}
											<button
												type="button"
												class="code-tag room-jump"
												onclick={() => focusRoomByCode(post.id_ruang, post.lantai)}
											>
												{post.kode_ruang}
											</button>
										{/if}
									</div>
									<p class="feed-item__body">{post.isi}</p>
								</article>
							{/each}
						{/if}
					</div>
				</div>
			{:else}
				<div class="quest-panel">
					<h2>Quest, XP &amp; Leaderboard</h2>
					<ul class="quest-rules">
						<li><span>Check-in QR di ruang aktif</span><strong class="font-mono">+15 XP</strong></li>
						<li><span>Check-out QR tepat waktu</span><strong class="font-mono">+25 XP</strong></li>
						<li><span>Ulas kondisi AC &amp; proyektor</span><strong class="font-mono">+20 XP</strong></li>
						<li><span>Berbagi info di AX Feed</span><strong class="font-mono">+10 XP</strong></li>
						<li><span>Pelunasan sewa kegiatan</span><strong class="font-mono">+30 XP</strong></li>
					</ul>

					<h3>Peringkat Kontributor LyfeeAX</h3>
					<ol class="leader-list">
						{#each data.leaderboard as person, i (person.id_pengguna)}
							<li>
								<span class="leader-rank font-mono">#{i + 1}</span>
								<ChibiMiniAvatar config={person.avatar_config} size={34} cropBust />
								<div class="leader-info">
									<strong>{person.nama_lengkap}</strong>
									<small>{person.peran} . {person.prodi}</small>
								</div>
								<span class="code-tag">{person.xp} XP</span>
							</li>
						{/each}
					</ol>

					{#if data.tickets && data.tickets.length > 0}
						<div class="ticket-section">
							<h3>Tiket Perbaikan Pengelola ({data.tickets.length})</h3>
							{#each data.tickets as tk (tk.id_ulasan)}
								<div class="ticket-card">
									<div class="ticket-card__top">
										<span class="code-tag">{tk.kode_ruang}</span>
										<span
											class="status-pill"
											class:status-pill--busy={tk.status_tiket === 'terbuka'}
											class:status-pill--open={tk.status_tiket === 'selesai'}
										>
											{tk.status_tiket}
										</span>
									</div>
									<p>{tk.komentar}</p>
									<small>Pelapor: {tk.pelapor} (AC: {tk.kondisi_ac}, Proyektor: {tk.kondisi_proyektor})</small>
									{#if tk.status_tiket === 'terbuka'}
										<form method="POST" action="?/resolveTicket" use:enhance>
											<input type="hidden" name="id_ulasan" value={tk.id_ulasan} />
											<button type="submit" class="btn btn-outline btn-sm">Tandai Selesai Diperbaiki</button>
										</form>
									{/if}
								</div>
							{/each}
						</div>
					{/if}
				</div>
			{/if}
		</aside>
	</div>
</div>

<AvatarCustomizerModal
	open={avatarModalOpen}
	initialConfig={effectiveAvatar}
	isLoggedIn={Boolean(data.user)}
	onclose={() => (avatarModalOpen = false)}
	onsaved={(cfg) => {
		localAvatar = cfg;
	}}
/>

<AxAssistantDrawer onpickroom={(r) => focusRoom(r)} />

<style>
	.twin-shell {
		padding-top: 20px;
		padding-bottom: 56px;
		display: flex;
		flex-direction: column;
		gap: 14px;
	}

	.twin-layout {
		display: grid;
		grid-template-columns: 248px minmax(0, 1fr) 368px;
		gap: 18px;
		align-items: start;
	}

	.floor-rail {
		display: flex;
		flex-direction: column;
		gap: 14px;
		position: sticky;
		top: 84px;
	}

	.rail-card,
	.profile-card,
	.context-panel,
	.glb-card {
		background-color: var(--bg-surface);
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-lg);
		padding: 16px;
	}

	.rail-title {
		font-size: 1.3rem;
	}

	.rail-sub {
		font-size: 0.8rem;
		color: var(--text-muted);
		margin-top: 3px;
	}

	.floor-list {
		display: flex;
		flex-direction: column;
		gap: 6px;
		margin-top: 14px;
	}

	.floor-btn {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
		width: 100%;
		min-height: 50px;
		padding: 8px 12px;
		border-radius: var(--radius-sm);
		border: 1px solid var(--border-subtle);
		background-color: var(--bg-surface);
		color: var(--text-primary);
		font-family: inherit;
		text-align: left;
		transition: border-color 140ms ease, background-color 140ms ease;
	}

	.floor-btn:hover {
		background-color: var(--bg-sunken);
	}

	.floor-btn.active {
		background-color: var(--brand-cobalt-soft);
		border-color: var(--brand-cobalt);
	}

	.floor-btn__main {
		display: flex;
		flex-direction: column;
	}

	.floor-btn__main strong {
		font-size: 0.88rem;
	}

	.floor-btn__main small {
		font-size: 0.72rem;
		color: var(--text-muted);
	}

	.floor-count {
		padding: 3px 8px;
		border-radius: var(--radius-xs);
		font-size: 0.74rem;
		font-weight: 600;
		background-color: var(--bg-sunken);
		color: var(--text-muted);
	}

	.floor-count.has-open {
		background-color: var(--state-open-bg);
		color: var(--state-open);
	}

	.a11y-box {
		margin-top: 14px;
		padding-top: 14px;
		border-top: 1px solid var(--border-subtle);
	}

	.a11y-switch {
		width: 100%;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
		padding: 10px;
		border-radius: var(--radius-sm);
		border: 1px solid var(--border-subtle);
		background-color: var(--bg-sunken);
		color: var(--text-primary);
		font-family: inherit;
		text-align: left;
	}

	.a11y-switch.is-on {
		border-color: var(--state-a11y);
		background-color: var(--state-a11y-bg);
	}

	.a11y-switch__text {
		display: flex;
		flex-direction: column;
	}

	.a11y-switch__text strong {
		font-size: 0.82rem;
	}

	.a11y-switch__text small {
		font-size: 0.7rem;
		color: var(--text-muted);
	}

	.a11y-switch__track {
		position: relative;
		width: 38px;
		height: 22px;
		border-radius: 999px;
		background-color: var(--border-strong);
		flex-shrink: 0;
	}

	.a11y-switch.is-on .a11y-switch__track {
		background-color: var(--state-a11y);
	}

	.a11y-switch__thumb {
		position: absolute;
		top: 3px;
		left: 3px;
		width: 16px;
		height: 16px;
		border-radius: 50%;
		background: #ffffff;
		transition: transform 140ms ease;
	}

	.a11y-switch.is-on .a11y-switch__thumb {
		transform: translateX(16px);
	}

	.profile-card {
		display: flex;
		flex-direction: column;
		gap: 12px;
	}

	.profile-card__row {
		display: flex;
		align-items: center;
		gap: 12px;
	}

	.profile-card__info {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}

	.profile-card__info strong {
		font-size: 0.9rem;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.profile-xp {
		font-size: 0.76rem;
		color: var(--accent-terracotta);
		font-weight: 600;
	}

	.profile-card__info small {
		font-size: 0.7rem;
		color: var(--text-muted);
	}

	.profile-btn {
		width: 100%;
	}

	.stage-column {
		display: flex;
		flex-direction: column;
		gap: 14px;
		min-width: 0;
	}

	.room-strip {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
		gap: 12px;
	}

	.strip-card {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 6px;
		padding: 14px;
		border-radius: var(--radius-md);
		border: 1px solid var(--border-subtle);
		background-color: var(--bg-surface);
		color: var(--text-primary);
		font-family: inherit;
		text-align: left;
		transition: border-color 140ms ease, transform 140ms ease;
	}

	.strip-card:hover {
		transform: translateY(-2px);
		border-color: var(--brand-cobalt);
	}

	.strip-card.is-selected {
		border-color: var(--accent-terracotta);
		border-width: 2px;
	}

	.strip-card__top {
		width: 100%;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
	}

	.strip-card__name {
		font-size: 0.92rem;
	}

	.strip-card__meta {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		font-size: 0.74rem;
		color: var(--text-muted);
	}

	.glb-card {
		display: flex;
		flex-direction: column;
		gap: 12px;
	}

	.glb-card__head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		flex-wrap: wrap;
		gap: 10px;
	}

	.glb-card__head h2 {
		font-size: 1.2rem;
		margin-top: 4px;
	}

	.glb-viewport {
		position: relative;
		min-height: 440px;
		border-radius: var(--radius-md);
		background-color: var(--bg-sunken);
		border: 1px solid var(--border-subtle);
		overflow: hidden;
		display: grid;
	}

	.glb-caption {
		font-size: 0.82rem;
		color: var(--text-muted);
	}

	.context-panel {
		display: flex;
		flex-direction: column;
		gap: 14px;
	}

	.panel-tabs {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 6px;
		padding: 4px;
		border-radius: var(--radius-sm);
		background-color: var(--bg-sunken);
	}

	.panel-tab {
		min-height: 40px;
		padding: 6px 8px;
		border: 0;
		border-radius: 6px;
		background: transparent;
		color: var(--text-secondary);
		font-family: inherit;
		font-size: 0.8rem;
		font-weight: 600;
	}

	.panel-tab.active {
		background-color: var(--bg-surface);
		color: var(--text-primary);
		box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
	}

	.room-detail,
	.feed-panel,
	.quest-panel {
		display: flex;
		flex-direction: column;
		gap: 14px;
	}

	.room-detail__badges {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
		margin-bottom: 8px;
	}

	.room-detail__head h2,
	.feed-panel h2,
	.quest-panel h2 {
		font-size: 1.2rem;
	}

	.room-detail__spec {
		font-size: 0.82rem;
		color: var(--text-muted);
		margin-top: 4px;
	}

	.facility-tags {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
		margin-top: 10px;
	}

	.fac-chip {
		padding: 3px 8px;
		border-radius: var(--radius-xs);
		background-color: var(--bg-sunken);
		color: var(--text-secondary);
		font-size: 0.74rem;
		font-weight: 500;
	}

	.sub-tabs {
		display: grid;
		grid-template-columns: repeat(4, 1fr);
		gap: 4px;
		border-bottom: 1px solid var(--border-subtle);
		padding-bottom: 8px;
	}

	.sub-tabs button {
		min-height: 36px;
		padding: 5px 6px;
		border: 1px solid transparent;
		border-radius: var(--radius-xs);
		background: transparent;
		color: var(--text-muted);
		font-family: inherit;
		font-size: 0.76rem;
		font-weight: 600;
	}

	.sub-tabs button.active {
		background-color: var(--brand-cobalt-soft);
		color: var(--brand-cobalt);
		border-color: var(--brand-cobalt);
	}

	.action-section {
		display: flex;
		flex-direction: column;
		gap: 12px;
	}

	.action-section h3,
	.quest-panel h3 {
		font-size: 0.98rem;
	}

	.action-section h4 {
		font-size: 0.86rem;
		color: var(--text-secondary);
	}

	.helper-copy {
		font-size: 0.82rem;
		color: var(--text-muted);
	}

	.empty-box {
		padding: 12px;
		border-radius: var(--radius-sm);
		background-color: var(--bg-sunken);
		color: var(--text-muted);
		font-size: 0.82rem;
	}

	.login-prompt {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 8px;
		padding: 12px;
		border-radius: var(--radius-sm);
		background-color: var(--brand-cobalt-soft);
		font-size: 0.84rem;
	}

	.occupant-list {
		list-style: none;
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	.occupant-list li {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 8px 10px;
		border-radius: var(--radius-sm);
		background-color: var(--bg-sunken);
	}

	.occupant-list strong {
		font-size: 0.84rem;
		display: block;
	}

	.occupant-list p {
		font-size: 0.78rem;
		color: var(--text-secondary);
	}

	.stack-form {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}

	.field-group {
		display: flex;
		flex-direction: column;
		gap: 4px;
	}

	.label-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
	}

	.field-group label {
		font-size: 0.8rem;
		font-weight: 600;
		color: var(--text-secondary);
	}

	.link-btn {
		border: 0;
		background: transparent;
		color: var(--brand-cobalt);
		font-family: inherit;
		font-size: 0.76rem;
		font-weight: 700;
		text-decoration: underline;
	}

	.field-group input,
	.field-group select,
	.field-group textarea {
		width: 100%;
		min-height: 40px;
		padding: 8px 11px;
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-sm);
		background-color: var(--bg-surface);
		color: var(--text-primary);
		font-family: inherit;
		font-size: 0.85rem;
	}

	.two-col {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 8px;
	}

	.full-width {
		width: 100%;
	}

	.schedule-mini ul {
		list-style: none;
		display: flex;
		flex-direction: column;
		gap: 8px;
		margin-top: 6px;
	}

	.schedule-mini li {
		display: flex;
		flex-direction: column;
		gap: 2px;
		padding: 9px 11px;
		border-radius: var(--radius-sm);
		background-color: var(--bg-sunken);
		font-size: 0.8rem;
	}

	.schedule-mini li span {
		font-size: 0.72rem;
		color: var(--brand-cobalt);
		font-weight: 600;
	}

	.schedule-mini li small {
		color: var(--text-muted);
	}

	.tariff-banner {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 10px 12px;
		border-radius: var(--radius-sm);
		background-color: var(--accent-terracotta-soft);
		color: var(--accent-terracotta);
		font-size: 0.84rem;
	}

	.invoice-list,
	.reviews-list,
	.ticket-section {
		display: flex;
		flex-direction: column;
		gap: 8px;
		margin-top: 6px;
	}

	.invoice-card,
	.review-item,
	.ticket-card {
		display: flex;
		flex-direction: column;
		gap: 6px;
		padding: 10px 12px;
		border-radius: var(--radius-sm);
		border: 1px solid var(--border-subtle);
		background-color: var(--bg-sunken);
		font-size: 0.82rem;
	}

	.invoice-card__top,
	.review-item__head,
	.ticket-card__top {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
	}

	.feed-form {
		padding-bottom: 12px;
		border-bottom: 1px solid var(--border-subtle);
	}

	.feed-stream {
		display: flex;
		flex-direction: column;
		gap: 10px;
		max-height: 440px;
		overflow-y: auto;
	}

	.feed-item {
		padding: 11px 12px;
		border-radius: var(--radius-md);
		border: 1px solid var(--border-subtle);
		background-color: var(--bg-sunken);
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	.feed-item__head {
		display: flex;
		align-items: center;
		gap: 9px;
	}

	.feed-item__author {
		display: flex;
		flex-direction: column;
		flex: 1;
		min-width: 0;
	}

	.feed-item__author strong {
		font-size: 0.84rem;
	}

	.feed-item__author span {
		font-size: 0.72rem;
		color: var(--text-muted);
	}

	.room-jump:hover {
		border-color: var(--accent-terracotta);
		color: var(--accent-terracotta);
	}

	.feed-item__body {
		font-size: 0.85rem;
		line-height: 1.45;
	}

	.quest-rules {
		list-style: none;
		display: flex;
		flex-direction: column;
		gap: 6px;
	}

	.quest-rules li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 8px 10px;
		border-radius: var(--radius-sm);
		background-color: var(--bg-sunken);
		font-size: 0.82rem;
	}

	.quest-rules strong {
		color: var(--accent-terracotta);
	}

	.leader-list {
		list-style: none;
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	.leader-list li {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 8px 10px;
		border-radius: var(--radius-sm);
		border: 1px solid var(--border-subtle);
		background-color: var(--bg-sunken);
	}

	.leader-rank {
		font-size: 0.82rem;
		font-weight: 700;
		color: var(--brand-cobalt);
		width: 24px;
	}

	.leader-info {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
	}

	.leader-info strong {
		font-size: 0.84rem;
	}

	.leader-info small {
		font-size: 0.72rem;
		color: var(--text-muted);
	}

	@media (max-width: 1120px) {
		.twin-layout {
			grid-template-columns: 220px minmax(0, 1fr);
		}

		.context-panel {
			grid-column: 1 / -1;
		}
	}

	@media (max-width: 760px) {
		.twin-layout {
			grid-template-columns: 1fr;
		}

		.floor-rail {
			position: static;
		}

		.floor-list {
			display: grid;
			grid-template-columns: repeat(2, 1fr);
		}
	}
</style>
