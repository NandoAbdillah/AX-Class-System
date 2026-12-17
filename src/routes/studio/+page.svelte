<script lang="ts">
	import { onMount } from 'svelte';
	import { enhance } from '$app/forms';
	import { canBookClass } from '#lib/roles.js';
	import ProdiBadge from '#lib/components/ProdiBadge.svelte';
	import FloorDiorama3D, { type TwinRoom } from '#lib/components/lyfeeax/FloorDiorama3D.svelte';
	import ChibiMiniAvatar from '#lib/components/lyfeeax/ChibiMiniAvatar.svelte';
	import AvatarCustomizerModal from '#lib/components/lyfeeax/AvatarCustomizerModal.svelte';
	import QrScannerModal from '#lib/components/lyfeeax/QrScannerModal.svelte';
	import BuildingViewer3D from '#lib/studio/components/campus/BuildingViewer3D.svelte';
	import { campusUi } from '#lib/stores/campusUi.svelte.ts';
	import AxIcon from '#lib/components/AxIcon.svelte';
	import HotspotLayer from '#lib/studio/components/campus/HotspotLayer.svelte';
	import type { HotspotProjection } from '#lib/studio/data/hotspots.ts';
	import type { FloorKey } from '#lib/studio/data/a10FloorPlans.ts';
	import { DEFAULT_AVATAR } from '#lib/studio/stores/studio.svelte.ts';
	import type { AvatarConfig } from '#lib/studio/types.ts';

	let { data, form } = $props();

	type FloorTab = FloorKey | '3d';
	type SideTab = 'room' | 'feed' | 'quest';
	type RoomActionTab = 'qr' | 'booking' | 'sewa' | 'ulasan';

	let activeFloor = $state<FloorTab>('1');
	let accessibilityMode = $state(false);
	let sideTab = $state<SideTab>('room');
	let roomActionTab = $state<RoomActionTab>('qr');
	let selectedRoomId = $state<number | null>(null);
	let drawerOpen = $state(true);
	let avatarModalOpen = $state(false);
	let scannerOpen = $state(false);
	let qrNotice = $state('');
	let localAvatar = $state<Partial<AvatarConfig> | Record<string, unknown> | null>(null);
	let avatarInsideRoom = $state<TwinRoom | null>(null);
	let dioramaRef = $state<ReturnType<typeof FloorDiorama3D> | null>(null);

	// 3D Exterior state (lazy mounted only when activeFloor === '3d')
	let azimuth = $state(0);
	let pins = $state<HotspotProjection[]>([]);

	// Form states
	let qrTokenInput = $state('');
	let statusBubbleInput = $state('Sedang mengikuti perkuliahan di A10');
	let bookDate = $state(new Date().toISOString().slice(0, 10));
	let bookStart = $state('08:00');
	let bookEnd = $state('10:00');
	let bookCount = $state(36);
	let bookNote = $state('');
	let rentEventName = $state('');
	let rentMethod = $state('QRIS');
	let reviewRating = $state(5);
	let reviewAc = $state('baik');
	let reviewProj = $state('baik');
	let reviewComment = $state('');
	let feedCategory = $state('info_ruang');
	let feedRoomId = $state('');
	let feedContent = $state('');
	let submitting = $state(false);

	const rooms = $derived(
		(data.rooms ?? []) as (TwinRoom & {
			bookings: Array<{
				id_peminjaman: number;
				id_pemohon?: number | null;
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
		})[]
	);

	const activeFloorRooms = $derived(
		activeFloor === '3d'
			? []
			: activeFloor === 'auditorium'
				? rooms.filter((r) => r.tipe_ruang === 'auditorium')
				: rooms.filter((r) => String(r.lantai) === activeFloor)
	);

	const selectedRoom = $derived(
		rooms.find((r) => r.id_ruang === selectedRoomId) ?? activeFloorRooms[0] ?? rooms[0] ?? null
	);

	const selectedRoomBookable = $derived(
		Boolean(
			selectedRoom &&
				Number(selectedRoom.lantai) !== 2 &&
				selectedRoom.tipe_ruang !== 'dosen' &&
				selectedRoom.tipe_ruang !== 'fasilitas'
		)
	);

	const effectiveAvatar = $derived(data.user?.avatar_config ?? localAvatar ?? campusUi.avatarConfig ?? DEFAULT_AVATAR);

	let lastStudioActionSeq = 0;
	$effect(() => {
		const pending = campusUi.pendingAction;
		if (!pending || pending.seq === lastStudioActionSeq) return;
		lastStudioActionSeq = pending.seq;
		const act = pending.action;
		if (act.type === 'focus_floor') {
			selectFloor(act.floor);
		} else if (act.type === 'focus_room') {
			const match = rooms.find((r) => r.kode_ruang === act.kode_ruang);
			if (match) focusRoom(match);
		} else if (act.type === 'toggle_a11y') {
			accessibilityMode = act.enabled ?? !accessibilityMode;
		} else if (act.type === 'open_avatar_customizer') {
			avatarModalOpen = true;
		}
	});

	const userCheckedInHere = $derived(
		Boolean(
			data.user && selectedRoom?.occupants?.some((o) => o.id_pengguna === data.user?.id_pengguna)
		)
	);

	const userRoomBookingInfo = $derived.by(() => {
		if (!data.user || !selectedRoom) {
			return { state: 'none' as const, booking: null };
		}
		const ownBookings = (selectedRoom.bookings ?? []).filter(
			(b) =>
				Number(b.id_pemohon) === Number(data.user?.id_pengguna) &&
				b.status !== 'ditolak' &&
				b.status !== 'dibatalkan' &&
				b.status !== 'kedaluwarsa' &&
				b.status !== 'selesai'
		);
		const nowMs = Date.now();
		const activeApproved = ownBookings.find((b) => {
			if (b.status !== 'disetujui' && b.status !== 'dipakai') return false;
			const startMs = new Date(b.waktu_mulai).getTime();
			const endMs = new Date(b.waktu_selesai).getTime();
			return nowMs >= startMs - 30 * 60 * 1000 && nowMs <= endMs + 15 * 60 * 1000;
		});
		if (activeApproved) {
			return { state: 'active_approved' as const, booking: activeApproved };
		}
		const upcomingApproved = ownBookings.find((b) => b.status === 'disetujui' || b.status === 'dipakai');
		if (upcomingApproved) {
			return { state: 'upcoming_approved' as const, booking: upcomingApproved };
		}
		const pending = ownBookings.find(
			(b) => b.status === 'menunggu_dosen' || b.status === 'menunggu_tu'
		);
		if (pending) {
			return { state: 'pending' as const, booking: pending };
		}
		return { state: 'none' as const, booking: null };
	});

	function handleQrScanned(decodedText: string) {
		const raw = String(decodedText ?? '').trim().toUpperCase();
		if (!raw) return;
		qrNotice = '';
		if (raw.startsWith('AXQR|')) {
			const parts = raw.split('|');
			const scannedRoom = String(parts[1] ?? '').trim();
			const token = String(parts[2] ?? '').trim();
			if (selectedRoom && scannedRoom && scannedRoom !== selectedRoom.kode_ruang.toUpperCase()) {
				qrNotice = `QR yang dipindai milik ruang ${scannedRoom}, bukan ${selectedRoom.kode_ruang}.`;
				qrTokenInput = raw;
				return;
			}
			qrTokenInput = raw;
			qrNotice = `QR ${scannedRoom} (${token}) terbaca. Kirim untuk verifikasi.`;
			return;
		}
		qrTokenInput = raw;
		qrNotice = 'Kode QR terbaca. Tekan tombol kirim untuk konfirmasi.';
	}

	const FLOOR_NAV: { id: FloorTab; label: string; sub: string }[] = [
		{ id: '1', label: 'Lantai 1', sub: 'Smart Class & Sekre' },
		{ id: '2', label: 'Lantai 2', sub: 'Ruang Dosen & TU' },
		{ id: '3', label: 'Lantai 3', sub: 'Lab TI & Musholla' },
		{ id: '4', label: 'Lantai 4', sub: 'Kelas & Auditorium' },
		{ id: 'auditorium', label: 'Auditorium', sub: 'Aula Utama A10.04.020' },
		{ id: '3d', label: 'Eksterior 3D', sub: 'Tampak Luar Gedung A10' }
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
				: rooms.filter((r) => String(r.lantai) === floorId);
		return {
			open: list.filter((r) => r.status_ruang === 'kosong').length,
			total: list.length
		};
	}

	function selectFloor(floorId: FloorTab) {
		activeFloor = floorId;
		avatarInsideRoom = null;
		if (floorId === '3d') return;
		const firstOnFloor =
			floorId === 'auditorium'
				? rooms.find((r) => r.tipe_ruang === 'auditorium')
				: rooms.find((r) => String(r.lantai) === floorId);
		if (firstOnFloor) {
			selectedRoomId = firstOnFloor.id_ruang;
			qrTokenInput = '';
			if (firstOnFloor.tipe_ruang === 'auditorium') {
				roomActionTab = 'sewa';
			}
		}
	}

	function focusRoom(room: { id_ruang: number; kode_ruang?: string; lantai: number; tipe_ruang: string }) {
		const nextFloor: FloorTab =
			room.tipe_ruang === 'auditorium' && activeFloor !== '4'
				? 'auditorium'
				: (String(room.lantai) as FloorTab);
		activeFloor = nextFloor;
		selectedRoomId = room.id_ruang;
		sideTab = 'room';
		drawerOpen = true;
		qrTokenInput = '';
		if (room.tipe_ruang === 'auditorium') {
			roomActionTab = 'sewa';
		}
		if (room.kode_ruang) {
			dioramaRef?.focusOnRoomCode(room.kode_ruang, false);
		}
	}

	function focusRoomByCode(idRuang: number | null, lantai: number | null) {
		if (!idRuang) return;
		const target = rooms.find((r) => r.id_ruang === idRuang);
		if (target) focusRoom(target);
		else if (lantai) selectFloor(String(lantai) as FloorTab);
	}

	function handleQuickJump(event: Event) {
		const id = Number((event.currentTarget as HTMLSelectElement).value);
		const target = rooms.find((r) => r.id_ruang === id);
		if (target) focusRoom(target);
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
		if (xp >= 150) return 'Penjaga Gedung A10';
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
	<title>Peta 3D Gedung A10 | LyfeeAX UNESA</title>
	<meta
		name="description"
		content="Peta 3D Gedung A10 Teknik Informatika UNESA per lantai dengan QR check-in, AX Feed, booking kelas, dan sewa ruang."
	/>
</svelte:head>

<div class="spatial-shell">
	{#if data.dbError || form?.error || form?.success}
		<div class="toast-stack" aria-live="polite">
			{#if data.dbError}
				<div class="alert alert-error" role="alert">{data.dbError}</div>
			{/if}
			{#if form?.error}
				<div class="alert alert-error" role="alert">{form.error}</div>
			{/if}
			{#if form?.success}
				<div class="alert alert-success" role="status">{form.success}</div>
			{/if}
		</div>
	{/if}

	<div class="spatial-canvas-wrap" class:has-drawer={drawerOpen}>
		<!-- Full-bleed 3D Campus Viewport -->
		<section class="viewport-stage" aria-label="Peta visual 3D Gedung A10">
			{#if activeFloor === '3d'}
				<div class="glb-stage">
					<BuildingViewer3D
						{azimuth}
						onazimuthchange={(next: number) => (azimuth = next)}
						onhotspots={(next: HotspotProjection[]) => (pins = next)}
					/>
					<HotspotLayer {pins} />
				</div>
			{:else}
				<FloorDiorama3D
					bind:this={dioramaRef}
					{rooms}
					{activeFloor}
					selectedRoomId={selectedRoom?.id_ruang ?? null}
					{accessibilityMode}
					avatarConfig={effectiveAvatar}
					insetRightPx={drawerOpen ? 392 : 0}
					onselectroom={(r) => {
						selectedRoomId = r.id_ruang;
						sideTab = 'room';
						drawerOpen = true;
						qrTokenInput = '';
						if (r.tipe_ruang === 'auditorium') {
							roomActionTab = 'sewa';
						}
					}}
					onfloorchange={(next) => selectFloor(next)}
					onavatarroomchange={(r) => {
						avatarInsideRoom = r;
						if (r) selectedRoomId = r.id_ruang;
					}}
				/>
			{/if}

			<!-- Floating Top-Right Workspace Controls -->
			<div class="top-hud">
				<div class="quick-jump">
					<label for="jump-room" class="sr-only">Lompat ke ruangan</label>
					<select
						id="jump-room"
						class="jump-select"
						value={selectedRoom?.id_ruang ?? ''}
						onchange={handleQuickJump}
					>
						{#each rooms as r (r.id_ruang)}
							<option value={r.id_ruang}>
								Lt.{r.lantai} · {r.kode_ruang} ({r.status_ruang === 'kosong' ? 'Kosong' : 'Dipakai'})
							</option>
						{/each}
					</select>
				</div>

				<div class="panel-switcher" data-tour="studio-panel" role="tablist" aria-label="Buka panel informasi">
					<button
						type="button"
						role="tab"
						class="hud-pill"
						class:is-active={drawerOpen && sideTab === 'room'}
						aria-selected={drawerOpen && sideTab === 'room'}
						onclick={() => {
							sideTab = 'room';
							drawerOpen = true;
						}}
					>
						<AxIcon name="layers" size={14} />
						<span>Detail Ruang</span>
					</button>
					<button
						type="button"
						role="tab"
						class="hud-pill"
						class:is-active={drawerOpen && sideTab === 'feed'}
						aria-selected={drawerOpen && sideTab === 'feed'}
						onclick={() => {
							sideTab = 'feed';
							drawerOpen = true;
						}}
					>
						<AxIcon name="message" size={14} />
						<span>AX Feed ({data.feed.length})</span>
					</button>
					<button
						type="button"
						role="tab"
						class="hud-pill"
						class:is-active={drawerOpen && sideTab === 'quest'}
						aria-selected={drawerOpen && sideTab === 'quest'}
						onclick={() => {
							sideTab = 'quest';
							drawerOpen = true;
						}}
					>
						<AxIcon name="trophy" size={14} />
						<span>Quest &amp; XP</span>
					</button>
					<button
						type="button"
						class="hud-pill"
						aria-expanded={drawerOpen}
						onclick={() => (drawerOpen = !drawerOpen)}
					>
						<AxIcon name="panel-toggle" size={14} />
						<span>{drawerOpen ? 'Sembunyikan Panel' : 'Tampilkan Panel'}</span>
					</button>
				</div>
			</div>

			<!-- Floating Avatar Location Bar -->
			{#if activeFloor !== '3d'}
				<div class="avatar-presence-bar" data-tour="studio-presence" role="status">
					<span class="presence-dot" aria-hidden="true"></span>
					{#if avatarInsideRoom}
						<span>
							Avatar di <strong class="font-mono">{avatarInsideRoom.kode_ruang}</strong> ({avatarInsideRoom.nama_ruang})
						</span>
						<button
							type="button"
							class="btn btn-primary btn-xs"
							onclick={() => {
								focusRoom(avatarInsideRoom!);
								roomActionTab = 'qr';
							}}
						>
							Check-in di Sini
						</button>
					{:else}
						<span>
							{activeFloor === 'auditorium' ? 'Area Auditorium (Lt. 4)' : `Koridor Lantai ${activeFloor}`} ·
							<kbd class="font-mono">WASD</kbd> atau klik ruangan
						</span>
					{/if}
				</div>
			{/if}
		</section>

		<!-- Floating Left Architectural Floor Rail (Top Horizontal Bar on Tablet/Mobile) -->
		<aside class="floor-rail" aria-label="Navigasi lantai Gedung A10">
			<div class="rail-header">
				<h1>Gedung A10</h1>
				<span class="code-tag font-mono">{rooms.filter((r) => r.status_ruang === 'kosong').length}/{rooms.length} Kosong</span>
			</div>

			<div class="floor-list" data-tour="studio-floors" role="tablist" aria-label="Daftar lantai Gedung A10">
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
							<span class="floor-count font-mono" class:has-open={stats.open > 0}>
								{stats.open}/{stats.total}
							</span>
						{:else}
							<span class="floor-count font-mono">3D</span>
						{/if}
					</button>
				{/each}
			</div>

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
					<small>Sorot jalur kursi roda</small>
				</span>
				<span class="a11y-switch__track" aria-hidden="true">
					<span class="a11y-switch__thumb"></span>
				</span>
			</button>

			<div class="profile-strip">
				<ChibiMiniAvatar config={effectiveAvatar} size={46} cropBust />
				<div class="profile-strip__meta">
					<strong>{data.user ? data.user.nama_lengkap : 'Tamu Kampus'}</strong>
					<span class="font-mono">{data.user?.xp ?? 0} XP · {xpTier(data.user?.xp ?? 0)}</span>
				</div>
				<button
					type="button"
					class="btn btn-outline btn-xs"
					data-tour="studio-avatar"
					onclick={() => (avatarModalOpen = true)}
				>
					<AxIcon name="sliders" size={14} />
					<span>Ubah Avatar</span>
				</button>
			</div>
		</aside>

		<!-- Slide-Over Contextual Drawer -->
		{#if drawerOpen}
			<aside class="inspector-drawer" aria-label="Panel detail ruang dan komunitas AX">
				<div class="drawer-head">
					<div class="drawer-tabs" role="tablist" aria-label="Bagian panel kanan">
						<button
							type="button"
							role="tab"
							class:active={sideTab === 'room'}
							aria-selected={sideTab === 'room'}
							onclick={() => (sideTab = 'room')}
						>
							Ruang
						</button>
						<button
							type="button"
							role="tab"
							class:active={sideTab === 'feed'}
							aria-selected={sideTab === 'feed'}
							onclick={() => (sideTab = 'feed')}
						>
							Feed ({data.feed.length})
						</button>
						<button
							type="button"
							role="tab"
							class:active={sideTab === 'quest'}
							aria-selected={sideTab === 'quest'}
							onclick={() => (sideTab = 'quest')}
						>
							XP
						</button>
					</div>
					<button
						type="button"
						class="close-drawer-btn"
						aria-label="Tutup panel samping"
						onclick={() => (drawerOpen = false)}
					>
						Tutup
					</button>
				</div>

				<div class="drawer-scroll">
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
											{selectedRoom.status_ruang === 'kosong' ? 'Tersedia' : 'Sedang Dipakai'}
										</span>
										{#if selectedRoom.ramah_difabel}
											<span class="status-pill status-pill--a11y">Kursi Roda</span>
										{/if}
									</div>
									<h2>{selectedRoom.nama_ruang}</h2>
									<p class="room-detail__spec">
										Lantai {selectedRoom.lantai} · Kapasitas {selectedRoom.kapasitas} kursi
										{#if selectedRoom.jumlah_ulasan > 0}
											· Rating {selectedRoom.avg_rating}/5 ({selectedRoom.jumlah_ulasan} ulasan)
										{/if}
									</p>
									<div class="facility-tags">
										{#each selectedRoom.fasilitas as fas (fas)}
											<span class="fac-chip">{fas}</span>
										{/each}
									</div>
									{#if selectedRoom.keterangan_khusus}
										<p class="room-detail__spec">
											<strong>Keterangan Khusus:</strong> {selectedRoom.keterangan_khusus}
										</p>
									{/if}
								</header>

								<div class="sub-tabs" role="tablist" aria-label="Aksi ruangan">
									<button
										type="button"
										role="tab"
										class:active={roomActionTab === 'qr'}
										aria-selected={roomActionTab === 'qr'}
										onclick={() => (roomActionTab = 'qr')}
									>
										<AxIcon name="qr" size={14} />
										<span>QR Check-in</span>
									</button>
									<button
										type="button"
										role="tab"
										class:active={roomActionTab === 'booking'}
										aria-selected={roomActionTab === 'booking'}
										onclick={() => (roomActionTab = 'booking')}
									>
										<AxIcon name="calendar-check" size={14} />
										<span>Booking</span>
									</button>
									<button
										type="button"
										role="tab"
										class:active={roomActionTab === 'sewa'}
										aria-selected={roomActionTab === 'sewa'}
										onclick={() => (roomActionTab = 'sewa')}
									>
										<AxIcon name="building-key" size={14} />
										<span>Sewa</span>
									</button>
									<button
										type="button"
										role="tab"
										class:active={roomActionTab === 'ulasan'}
										aria-selected={roomActionTab === 'ulasan'}
										onclick={() => (roomActionTab = 'ulasan')}
									>
										<AxIcon name="star" size={14} />
										<span>Ulasan</span>
									</button>
								</div>

								{#if roomActionTab === 'qr'}
									<div class="action-section">
										<h3>Penghuni Aktif ({selectedRoom.occupants.length})</h3>
										{#if selectedRoom.occupants.length === 0}
											<p class="empty-box">
												Belum ada yang check-in di {selectedRoom.kode_ruang}.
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
												<p>Masuk akun kampus untuk melakukan QR Check-in sesuai jadwal yang disetujui.</p>
												<a href="/login" class="btn btn-primary btn-sm">Masuk Akun</a>
											</div>
										{:else if userCheckedInHere}
											<form
												method="POST"
												action="?/checkout"
												class="stack-form"
												use:enhance={() => {
													submitting = true;
													return async ({ result, update }) => {
														await update();
														submitting = false;
														if (result.type === 'success') {
															qrTokenInput = '';
															qrNotice = '';
														}
													};
												}}
											>
												<input type="hidden" name="id_ruang" value={selectedRoom.id_ruang} />
												<div class="field-group">
													<div class="label-row">
														<label for="qr-checkout-input">QR Check-out Kelas (Realtime 30 dtk)</label>
														<button
															type="button"
															class="link-btn"
															onclick={() => {
																qrNotice = '';
																scannerOpen = true;
															}}
														>
															Pindai Kamera QR
														</button>
													</div>
													<input
														id="qr-checkout-input"
														name="kode_qr"
														type="text"
														class="font-mono"
														bind:value={qrTokenInput}
														placeholder="Pindai QR kelas atau ketik 6 kode TU"
														required
													/>
												</div>
												{#if qrNotice}
													<p class="qr-scan-hint">{qrNotice}</p>
												{/if}
												<button type="submit" class="btn btn-primary full-width" disabled={submitting}>
													{submitting ? 'Memverifikasi QR...' : 'Check-out QR Sekarang (+25 XP)'}
												</button>
											</form>
										{:else if userRoomBookingInfo.state === 'active_approved' && userRoomBookingInfo.booking}
											<div class="booking-approved-banner">
												<span class="status-pill status-pill--open">Booking Disetujui</span>
												<p>
													<strong>{userRoomBookingInfo.booking.nama_matkul ?? userRoomBookingInfo.booking.catatan ?? selectedRoom.kode_ruang}</strong>
													· {formatJam(userRoomBookingInfo.booking.waktu_mulai)} - {formatJam(userRoomBookingInfo.booking.waktu_selesai)}
												</p>
											</div>
											<form
												method="POST"
												action="?/checkin"
												class="stack-form"
												use:enhance={() => {
													submitting = true;
													return async ({ result, update }) => {
														await update();
														submitting = false;
														if (result.type === 'success') {
															qrTokenInput = '';
															qrNotice = '';
														}
													};
												}}
											>
												<input type="hidden" name="id_ruang" value={selectedRoom.id_ruang} />
												<div class="field-group">
													<div class="label-row">
														<label for="qr-input">Kode QR Kelas (Realtime 30 dtk)</label>
														<button
															type="button"
															class="link-btn"
															onclick={() => {
																qrNotice = '';
																scannerOpen = true;
															}}
														>
															Pindai Kamera QR
														</button>
													</div>
													<input
														id="qr-input"
														name="kode_qr"
														type="text"
														class="font-mono"
														bind:value={qrTokenInput}
														placeholder="Pindai QR kelas atau ketik 6 kode TU"
														required
													/>
												</div>
												{#if qrNotice}
													<p class="qr-scan-hint">{qrNotice}</p>
												{/if}
												<div class="field-group">
													<label for="bubble-input">Status Aktivitas</label>
													<input
														id="bubble-input"
														name="status_pesan"
														type="text"
														maxlength="90"
														bind:value={statusBubbleInput}
														placeholder="Contoh: Lagi kelas Pemweb / Cari tim"
														required
													/>
												</div>
												<button type="submit" class="btn btn-primary full-width" disabled={submitting}>
													{submitting ? 'Memverifikasi QR...' : 'Check-in QR ke Ruangan (+15 XP)'}
												</button>
											</form>
										{:else if userRoomBookingInfo.state === 'upcoming_approved' && userRoomBookingInfo.booking}
											<div class="login-prompt">
												<p>
													Booking Anda (<strong>{userRoomBookingInfo.booking.nama_matkul ?? userRoomBookingInfo.booking.catatan ?? selectedRoom.kode_ruang}</strong>) sudah disetujui untuk {formatJam(userRoomBookingInfo.booking.waktu_mulai)}. Check-in QR dibuka 30 menit sebelum jadwal dimulai.
												</p>
											</div>
										{:else if userRoomBookingInfo.state === 'pending' && userRoomBookingInfo.booking}
											<div class="login-prompt">
												<p>
													Pengajuan Anda untuk {selectedRoom.kode_ruang} masih berstatus <strong>{userRoomBookingInfo.booking.status.replaceAll('_', ' ')}</strong>. Check-in hanya terbuka setelah disetujui oleh TU atau Dosen.
												</p>
											</div>
										{:else}
											<div class="login-prompt">
												<p>
													Check-in hanya tersedia bagi PJ Kelas atau Penyewa yang sudah memiliki booking/sewa disetujui untuk <strong>{selectedRoom.kode_ruang}</strong>. QR aktif ditampilkan di layar Staff TU.
												</p>
												{#if selectedRoomBookable}
													<button
														type="button"
														class="btn btn-primary btn-sm"
														onclick={() => (roomActionTab = canBookClass(data.user?.peran) ? 'booking' : 'sewa')}
													>
														{canBookClass(data.user?.peran) ? 'Ajukan Booking Ruang Ini' : 'Sewa Ruang Ini'}
													</button>
												{/if}
											</div>
										{/if}

										<div class="schedule-mini">
											<h4>Jadwal Ruang Terdekat</h4>
											{#if selectedRoom.bookings.length === 0}
												<p class="empty-box">Belum ada jadwal pemakaian tercatat dalam waktu dekat.</p>
											{:else}
												<ul>
													{#each selectedRoom.bookings.slice(0, 4) as b (b.id_peminjaman)}
														<li>
															<span class="font-mono">{formatJam(b.waktu_mulai)} - {formatJam(b.waktu_selesai)}</span>
															<strong>{b.nama_matkul ?? b.catatan ?? 'Peminjaman Ruang'}</strong>
															<small>{b.nama_pemohon ?? 'Sivitas'} ({b.status.replaceAll('_', ' ')})</small>
														</li>
													{/each}
												</ul>
											{/if}
										</div>
									</div>
								{:else if roomActionTab === 'booking'}
									<div class="action-section">
										<h3>Booking Kelas Kuliah (Gratis)</h3>
										{#if !selectedRoomBookable}
											<div class="login-prompt">
												<p>
													{#if Number(selectedRoom.lantai) === 2 || selectedRoom.tipe_ruang === 'dosen'}
														Seluruh ruangan di Lantai 2 merupakan ruang dosen dan tidak dapat dibooking.
													{:else}
														Ruang ini merupakan area fasilitas (gudang, sekretariat, biro, atau utilitas) dan tidak dapat dibooking.
													{/if}
												</p>
											</div>
										{:else}
											{#if !data.user}
											<div class="login-prompt">
												<p>Masuk sebagai PJ Kelas untuk mengajukan booking ruang kuliah.</p>
												<a href="/login" class="btn btn-primary btn-sm">Masuk Akun</a>
											</div>
										{:else if !canBookClass(data.user.peran)}
											<div class="login-prompt">
												<p>
													Booking kelas kuliah khusus untuk <strong>PJ Kelas</strong>. Mahasiswa biasa
													hanya dapat menggunakan fitur Sewa Ruang.
												</p>
												<button
													type="button"
													class="btn btn-primary btn-sm"
													onclick={() => (roomActionTab = 'sewa')}
												>
													Buka Tab Sewa Ruang
												</button>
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
													<label for="bk-kelas">
														{data.user?.peran === 'pj' ? 'Mata Kuliah & Kelas Anda' : 'Mata Kuliah (Opsional)'}
													</label>
													<p class="scope-hint">
														<ProdiBadge prodi={data.user?.prodi} size={16} />
														{#if data.user?.kelas_asal}
															<span>· Kelas: <strong>{data.user.kelas_asal}</strong></span>
														{:else}
															<span>· <a href="/profil">Atur kelas di Profil</a></span>
														{/if}
													</p>
													<select id="bk-kelas" name="id_kelas" required={data.user?.peran === 'pj'}>
														{#if data.user?.peran === 'pj'}
															<option value="">Pilih mata kuliah kelas Anda...</option>
														{:else}
															<option value="">Studi mandiri / rapat himpunan</option>
														{/if}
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
													<textarea id="bk-note" name="catatan" rows="2" bind:value={bookNote} placeholder="Contoh: Kelas pengganti Pemweb" required></textarea>
												</div>
												<button type="submit" class="btn btn-primary full-width" disabled={submitting}>
													{submitting ? 'Mengirim...' : `Ajukan ${selectedRoom.kode_ruang}`}
												</button>
											</form>
											{/if}
										{/if}
									</div>
								{:else if roomActionTab === 'sewa'}
									<div class="action-section">
										<h3>Sewa Auditorium &amp; Ruang Kegiatan</h3>
										{#if !selectedRoomBookable}
											<div class="login-prompt">
												<p>
													{#if Number(selectedRoom.lantai) === 2 || selectedRoom.tipe_ruang === 'dosen'}
														Seluruh ruangan di Lantai 2 merupakan ruang dosen dan tidak dapat disewa.
													{:else}
														Ruang ini merupakan area fasilitas (gudang, sekretariat, biro, atau utilitas) dan tidak dapat disewa.
													{/if}
												</p>
											</div>
										{:else}
											<div class="tariff-banner">
												<span>Tarif Sewa</span>
												<strong class="font-mono">
													{formatRupiah(selectedRoom.tarif_sewa > 0 ? selectedRoom.tarif_sewa : 250000)} / sesi
												</strong>
											</div>
											{#if !data.user}
											<div class="login-prompt">
												<p>Masuk akun untuk mengajukan sewa dan menerbitkan tagihan.</p>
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
													<label for="rt-event">Nama Acara / Seminar</label>
													<input id="rt-event" name="nama_acara" type="text" bind:value={rentEventName} placeholder="Contoh: Workshop AI HMJ TI" required />
												</div>
												<div class="field-group">
													<label for="rt-date">Tanggal Kegiatan</label>
													<input id="rt-date" name="tanggal" type="date" bind:value={bookDate} required />
												</div>
												<div class="two-col">
													<div class="field-group">
														<label for="rt-start">Mulai</label>
														<input id="rt-start" name="jam_mulai" type="time" bind:value={bookStart} required />
													</div>
													<div class="field-group">
														<label for="rt-end">Selesai</label>
														<input id="rt-end" name="jam_selesai" type="time" bind:value={bookEnd} required />
													</div>
												</div>
												<div class="field-group">
													<label for="rt-method">Metode Pembayaran</label>
													<select id="rt-method" name="metode_bayar" bind:value={rentMethod}>
														<option value="QRIS">QRIS</option>
														<option value="Virtual Account BNI">Virtual Account BNI</option>
														<option value="Virtual Account Mandiri">Virtual Account Mandiri</option>
													</select>
												</div>
												<button type="submit" class="btn btn-primary full-width" disabled={submitting}>
													{submitting ? 'Memproses...' : 'Buat Tagihan Sewa'}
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
															<p class="font-mono">{formatRupiah(inv.nominal)} · {inv.metode_bayar}</p>
															{#if inv.status_bayar === 'menunggu'}
																<form method="POST" action="?/paySandbox" use:enhance>
																	<input type="hidden" name="kode_invoice" value={inv.kode_invoice} />
																	<button type="submit" class="btn btn-secondary btn-sm full-width">
																		Konfirmasi Pembayaran (+30 XP)
																	</button>
																</form>
															{/if}
														</div>
													{/each}
												</div>
											{/if}
											{/if}
										{/if}
									</div>
								{:else}
									<div class="action-section">
										<h3>Ulasan Fasilitas Ruang</h3>
										<p class="helper-copy">
											Rating 1–2 bintang otomatis diteruskan ke Staff TU.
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
													<label for="rv-rating">Rating Kenyamanan</label>
													<select id="rv-rating" name="rating" bind:value={reviewRating}>
														<option value={5}>5 Bintang (Sangat Baik)</option>
														<option value={4}>4 Bintang (Baik)</option>
														<option value={3}>3 Bintang (Cukup)</option>
														<option value={2}>2 Bintang (Butuh Perbaikan)</option>
														<option value={1}>1 Bintang (Bermasalah)</option>
													</select>
												</div>
												<div class="two-col">
													<div class="field-group">
														<label for="rv-ac">AC</label>
														<select id="rv-ac" name="kondisi_ac" bind:value={reviewAc}>
															<option value="baik">Normal</option>
															<option value="kurang_dingin">Kurang Dingin</option>
															<option value="rusak">Bermasalah</option>
														</select>
													</div>
													<div class="field-group">
														<label for="rv-proj">Proyektor</label>
														<select id="rv-proj" name="kondisi_proyektor" bind:value={reviewProj}>
															<option value="baik">Jernih</option>
															<option value="redup">Redup</option>
															<option value="rusak">Tidak Menyala</option>
														</select>
													</div>
												</div>
												<div class="field-group">
													<label for="rv-comment">Catatan Fasilitas</label>
													<textarea id="rv-comment" name="komentar" rows="2" bind:value={reviewComment} placeholder="Tuliskan kondisi AC, proyektor, atau kursi" required></textarea>
												</div>
												<button type="submit" class="btn btn-primary full-width" disabled={submitting}>
													Kirim Ulasan (+20 XP)
												</button>
											</form>
										{:else}
											<div class="login-prompt">
												<p>Masuk akun untuk memberi rating fasilitas (+20 XP).</p>
												<a href="/login" class="btn btn-primary btn-sm">Masuk Akun</a>
											</div>
										{/if}

										<div class="reviews-list">
											<h4>Riwayat Ulasan ({selectedRoom.reviews.length})</h4>
											{#if selectedRoom.reviews.length === 0}
												<p class="empty-box">Belum ada ulasan untuk {selectedRoom.kode_ruang}.</p>
											{:else}
												{#each selectedRoom.reviews as rv (rv.id_ulasan)}
													<article class="review-item">
														<div class="review-item__head">
															<strong>{rv.nama_lengkap}</strong>
															<span class="code-tag">{rv.rating}/5</span>
														</div>
														<p>{rv.komentar}</p>
														<small class="font-mono">
															AC: {rv.kondisi_ac.replaceAll('_', ' ')} · Proyektor: {rv.kondisi_proyektor.replaceAll('_', ' ')}
														</small>
													</article>
												{/each}
											{/if}
										</div>
									</div>
								{/if}
							</div>
						{/if}
					{:else if sideTab === 'feed'}
						<div class="feed-panel">
							<h2>AX Feed Gedung A10</h2>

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
												<option value="diskusi">Diskusi</option>
												<option value="showcase">Showcase</option>
											</select>
										</div>
										<div class="field-group">
											<label for="fd-room">Tag Ruang</label>
											<select id="fd-room" name="id_ruang" bind:value={feedRoomId}>
												<option value="">Seluruh A10</option>
												{#each rooms as r (r.id_ruang)}
													<option value={r.id_ruang}>{r.kode_ruang}</option>
												{/each}
											</select>
										</div>
									</div>
									<div class="field-group">
										<label for="fd-body">Pesan</label>
										<textarea id="fd-body" name="isi" rows="2" maxlength="400" bind:value={feedContent} placeholder="Contoh: A10.03.03-04 baru selesai praktikum, kursi kosong." required></textarea>
									</div>
									<button type="submit" class="btn btn-primary btn-sm" disabled={submitting}>
										Kirim ke AX Feed (+10 XP)
									</button>
								</form>
							{:else}
								<div class="login-prompt">
									<p>Masuk akun untuk mengirim info ke AX Feed.</p>
									<a href="/login" class="btn btn-primary btn-sm">Masuk Akun</a>
								</div>
							{/if}

							<div class="feed-stream">
								{#if data.feed.length === 0}
									<p class="empty-box">Belum ada kiriman di AX Feed Gedung A10.</p>
								{:else}
									{#each data.feed as post (post.id_post)}
										<article class="feed-item">
											<div class="feed-item__head">
												<ChibiMiniAvatar config={post.avatar_config} size={36} cropBust />
												<div class="feed-item__author">
													<strong>{post.nama_lengkap}</strong>
													<span>{CATEGORY_LABELS[post.kategori] ?? post.kategori} · {formatJam(post.dibuat_pada)}</span>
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
											<small>{person.peran} · {person.prodi}</small>
										</div>
										<span class="code-tag">{person.xp} XP</span>
									</li>
								{/each}
							</ol>

							{#if data.tickets && data.tickets.length > 0}
								<div class="ticket-section">
									<h3>Tiket Perbaikan ({data.tickets.length})</h3>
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
											<small>{tk.pelapor} (AC: {tk.kondisi_ac}, Proyektor: {tk.kondisi_proyektor})</small>
											{#if tk.status_tiket === 'terbuka'}
												<form method="POST" action="?/resolveTicket" use:enhance>
													<input type="hidden" name="id_ulasan" value={tk.id_ulasan} />
													<button type="submit" class="btn btn-outline btn-sm">Tandai Selesai</button>
												</form>
											{/if}
										</div>
									{/each}
								</div>
							{/if}
						</div>
					{/if}
				</div>
			</aside>
		{/if}
	</div>
</div>

<AvatarCustomizerModal
	open={avatarModalOpen}
	initialConfig={effectiveAvatar}
	isLoggedIn={Boolean(data.user)}
	onclose={() => (avatarModalOpen = false)}
	onsaved={(cfg) => {
		localAvatar = cfg;
		campusUi.setAvatar(cfg, true);
	}}
/>

<QrScannerModal
	open={scannerOpen}
	roomCode={selectedRoom?.kode_ruang ?? 'A10'}
	onscan={handleQrScanned}
	onclose={() => (scannerOpen = false)}
/>

<style>
	.spatial-shell {
		position: relative;
		width: 100%;
		padding: 12px 18px 28px;
		max-width: 1640px;
		margin: 0 auto;
	}

	.toast-stack {
		display: flex;
		flex-direction: column;
		gap: 8px;
		margin-bottom: 10px;
	}

	.spatial-canvas-wrap {
		position: relative;
		min-height: min(760px, calc(100dvh - 104px));
		display: block;
	}

	.viewport-stage {
		position: relative;
		width: 100%;
		height: min(760px, calc(100dvh - 104px));
		min-height: 580px;
		--controls-left: 274px;
		--controls-right: 158px;
	}

	.glb-stage {
		position: relative;
		width: 100%;
		height: 100%;
	}

	.floor-rail {
		position: absolute;
		top: 14px;
		left: 14px;
		z-index: 6;
		width: 244px;
		max-height: calc(100% - 28px);
		overflow-y: auto;
		display: flex;
		flex-direction: column;
		gap: 10px;
		padding: 14px;
		border-radius: var(--radius-lg);
		background: color-mix(in srgb, var(--bg-surface) 92%, transparent);
		backdrop-filter: blur(12px);
		border: 1px solid var(--border-subtle);
		box-shadow: var(--shadow-drawer);
	}

	.rail-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
	}

	.rail-header h1 {
		font-size: 1.15rem;
		color: var(--text-primary);
	}

	.floor-list {
		display: flex;
		flex-direction: column;
		gap: 6px;
	}

	.floor-btn {
		width: 100%;
		min-height: 44px;
		padding: 7px 10px;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-sm);
		background: var(--bg-canvas);
		color: var(--text-primary);
		text-align: left;
		transition:
			border-color 140ms ease,
			background-color 140ms ease;
	}

	.floor-btn:hover {
		border-color: var(--border-strong);
	}

	.floor-btn.active {
		background: var(--brand-cobalt-soft);
		border-color: var(--brand-cobalt);
	}

	.floor-btn__main {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}

	.floor-btn__main strong {
		font-size: 0.84rem;
		line-height: 1.25;
	}

	.floor-btn__main small {
		font-size: 0.7rem;
		color: var(--text-muted);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.floor-count {
		padding: 2px 6px;
		border-radius: var(--radius-xs);
		font-size: 0.72rem;
		font-weight: 700;
		background: var(--bg-sunken);
		color: var(--text-secondary);
		flex-shrink: 0;
	}

	.floor-count.has-open {
		background: var(--state-open-bg);
		color: var(--state-open);
	}

	.a11y-switch {
		width: 100%;
		min-height: 44px;
		padding: 8px 10px;
		border-radius: var(--radius-sm);
		border: 1px solid var(--border-subtle);
		background: var(--bg-canvas);
		color: var(--text-primary);
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		text-align: left;
	}

	.a11y-switch.is-on {
		border-color: var(--state-a11y);
		background: var(--state-a11y-bg);
	}

	.a11y-switch__text {
		display: flex;
		flex-direction: column;
	}

	.a11y-switch__text strong {
		font-size: 0.78rem;
	}

	.a11y-switch__text small {
		font-size: 0.69rem;
		color: var(--text-muted);
	}

	.a11y-switch__track {
		width: 34px;
		height: 19px;
		border-radius: 999px;
		background: var(--border-strong);
		padding: 2px;
		display: flex;
		align-items: center;
		flex-shrink: 0;
	}

	.a11y-switch.is-on .a11y-switch__track {
		background: var(--state-a11y);
		justify-content: flex-end;
	}

	.a11y-switch__thumb {
		width: 15px;
		height: 15px;
		border-radius: 50%;
		background: #ffffff;
	}

	.profile-strip {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		gap: 8px;
		align-items: center;
		padding-top: 8px;
		border-top: 1px solid var(--border-subtle);
	}

	.profile-strip__meta {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}

	.profile-strip__meta strong {
		font-size: 0.82rem;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.profile-strip__meta span {
		font-size: 0.7rem;
		color: var(--text-muted);
	}

	.profile-strip .btn-xs {
		grid-column: 1 / -1;
		width: 100%;
	}

	.top-hud {
		position: absolute;
		top: 14px;
		left: 272px;
		right: 14px;
		z-index: 6;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		pointer-events: none;
		transition: right 220ms ease;
	}

	.has-drawer .top-hud {
		right: 406px;
	}

	.quick-jump,
	.panel-switcher {
		pointer-events: auto;
	}

	.jump-select {
		min-height: 38px;
		max-width: 245px;
		padding: 6px 10px;
		border-radius: var(--radius-sm);
		border: 1px solid var(--border-subtle);
		background: color-mix(in srgb, var(--bg-surface) 94%, transparent);
		color: var(--text-primary);
		font-family: var(--font-sans);
		font-size: 0.8rem;
		font-weight: 600;
		box-shadow: var(--shadow-drawer);
	}

	.panel-switcher {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
		padding: 4px;
		border-radius: var(--radius-md);
		background: color-mix(in srgb, var(--bg-surface) 94%, transparent);
		backdrop-filter: blur(12px);
		border: 1px solid var(--border-subtle);
		box-shadow: var(--shadow-drawer);
	}

	.hud-pill {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		min-height: 36px;
		padding: 6px 11px;
		border: 0;
		border-radius: var(--radius-xs);
		background: transparent;
		color: var(--text-secondary);
		font-family: var(--font-sans);
		font-size: 0.78rem;
		font-weight: 600;
	}

	.hud-pill.is-active {
		background: var(--brand-cobalt);
		color: var(--text-on-brand);
	}

	.avatar-presence-bar {
		position: absolute;
		top: 114px;
		left: 274px;
		z-index: 5;
		max-width: min(460px, calc(100% - 290px));
		display: inline-flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
		padding: 6px 12px;
		border-radius: var(--radius-sm);
		background: color-mix(in srgb, var(--bg-surface) 92%, transparent);
		backdrop-filter: blur(10px);
		border: 1px solid var(--border-subtle);
		color: var(--text-secondary);
		font-size: 0.76rem;
		box-shadow: 0 6px 16px rgba(15, 23, 42, 0.12);
	}

	.avatar-presence-bar kbd {
		padding: 1px 5px;
		border-radius: 4px;
		border: 1px solid var(--border-strong);
		background: var(--bg-sunken);
		color: var(--text-primary);
		font-size: 0.7rem;
	}

	.presence-dot {
		width: 8px;
		height: 8px;
		border-radius: 50%;
		background: var(--accent-terracotta);
		flex-shrink: 0;
	}

	.btn-xs {
		min-height: 32px;
		padding: 4px 10px;
		font-size: 0.75rem;
	}

	.inspector-drawer {
		position: absolute;
		top: 14px;
		right: 14px;
		bottom: 14px;
		z-index: 7;
		width: 378px;
		border-radius: var(--radius-lg);
		background: color-mix(in srgb, var(--bg-surface) 96%, transparent);
		backdrop-filter: blur(14px);
		border: 1px solid var(--border-subtle);
		box-shadow: var(--shadow-drawer);
		display: flex;
		flex-direction: column;
		overflow: hidden;
	}

	.drawer-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		padding: 10px 12px;
		border-bottom: 1px solid var(--border-subtle);
		background: var(--bg-sunken);
	}

	.drawer-tabs {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 4px;
		flex: 1;
	}

	.drawer-tabs button {
		min-height: 36px;
		padding: 6px 8px;
		border: 0;
		border-radius: var(--radius-xs);
		background: transparent;
		color: var(--text-secondary);
		font-family: var(--font-sans);
		font-size: 0.78rem;
		font-weight: 600;
	}

	.drawer-tabs button.active {
		background: var(--bg-surface);
		color: var(--text-primary);
	}

	.close-drawer-btn {
		min-height: 36px;
		padding: 6px 10px;
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-xs);
		background: var(--bg-surface);
		color: var(--text-primary);
		font-family: var(--font-sans);
		font-size: 0.76rem;
		font-weight: 600;
	}

	.drawer-scroll {
		flex: 1;
		overflow-y: auto;
		padding: 16px;
	}

	.room-detail__badges {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
		margin-bottom: 8px;
	}

	.room-detail__head h2 {
		font-size: 1.15rem;
		margin-bottom: 4px;
	}

	.room-detail__spec {
		font-size: 0.82rem;
		color: var(--text-muted);
		margin-bottom: 10px;
	}

	.facility-tags {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
		margin-bottom: 14px;
	}

	.fac-chip {
		padding: 3px 8px;
		border-radius: var(--radius-xs);
		background: var(--bg-sunken);
		color: var(--text-secondary);
		font-size: 0.74rem;
		font-weight: 500;
	}

	.sub-tabs {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: 4px;
		padding: 4px;
		border-radius: var(--radius-sm);
		background: var(--bg-sunken);
		margin-bottom: 14px;
	}

	.sub-tabs button {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 5px;
		min-height: 36px;
		padding: 5px 4px;
		border: 0;
		border-radius: var(--radius-xs);
		background: transparent;
		color: var(--text-secondary);
		font-family: var(--font-sans);
		font-size: 0.74rem;
		font-weight: 600;
	}

	.sub-tabs button.active {
		background: var(--bg-surface);
		color: var(--brand-cobalt);
		box-shadow: 0 1px 3px rgba(15, 23, 42, 0.08);
	}

	.action-section {
		display: flex;
		flex-direction: column;
		gap: 12px;
	}

	.action-section h3,
	.feed-panel h2,
	.quest-panel h2 {
		font-size: 1rem;
	}

	.action-section h4,
	.quest-panel h3 {
		font-size: 0.88rem;
		margin-top: 4px;
	}

	.helper-copy {
		font-size: 0.82rem;
		color: var(--text-muted);
	}

	.empty-box {
		padding: 12px;
		border-radius: var(--radius-sm);
		border: 1px dashed var(--border-strong);
		background: var(--bg-sunken);
		color: var(--text-muted);
		font-size: 0.82rem;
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
		border: 1px solid var(--border-subtle);
		background: var(--bg-canvas);
	}

	.occupant-list strong {
		font-size: 0.84rem;
	}

	.occupant-list p {
		font-size: 0.78rem;
		color: var(--text-secondary);
	}

	.login-prompt {
		padding: 12px;
		border-radius: var(--radius-sm);
		background: var(--bg-sunken);
		border: 1px solid var(--border-subtle);
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 8px;
		font-size: 0.83rem;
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

	.field-group label {
		font-size: 0.8rem;
		font-weight: 600;
		color: var(--text-secondary);
	}

	.label-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
	}

	.link-btn {
		display: inline-flex;
		align-items: center;
		min-height: 32px;
		border: 1px solid color-mix(in srgb, var(--brand-cobalt) 40%, transparent);
		border-radius: 999px;
		background: var(--brand-cobalt-soft);
		color: var(--brand-cobalt);
		font-size: 0.78rem;
		font-weight: 700;
		padding: 4px 10px;
		cursor: pointer;
	}

	.booking-approved-banner {
		padding: 10px 12px;
		border-radius: var(--radius-sm);
		background: var(--state-open-bg);
		border: 1px solid color-mix(in srgb, var(--state-open) 35%, transparent);
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 4px;
		font-size: 0.8rem;
		color: var(--text-primary);
	}

	.booking-approved-banner p {
		margin: 0;
	}

	.qr-scan-hint {
		margin: 0;
		font-size: 0.78rem;
		font-weight: 600;
		color: var(--accent-terracotta);
	}

	.field-group input,
	.field-group select,
	.field-group textarea {
		width: 100%;
		min-height: 40px;
		padding: 8px 10px;
		border-radius: var(--radius-sm);
		border: 1px solid var(--border-subtle);
		background: var(--bg-canvas);
		color: var(--text-primary);
		font-family: var(--font-sans);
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

	.tariff-banner {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 10px 12px;
		border-radius: var(--radius-sm);
		background: var(--accent-terracotta-soft);
		color: var(--accent-terracotta);
		font-size: 0.86rem;
		font-weight: 600;
	}

	.schedule-mini ul {
		list-style: none;
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	.schedule-mini li,
	.invoice-card,
	.review-item,
	.feed-item,
	.ticket-card {
		padding: 10px 12px;
		border-radius: var(--radius-sm);
		border: 1px solid var(--border-subtle);
		background: var(--bg-canvas);
		display: flex;
		flex-direction: column;
		gap: 4px;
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

	.feed-stream,
	.quest-rules,
	.leader-list,
	.reviews-list,
	.invoice-list,
	.ticket-section {
		display: flex;
		flex-direction: column;
		gap: 8px;
		margin-top: 10px;
	}

	.feed-item__head {
		display: flex;
		align-items: center;
		gap: 10px;
	}

	.feed-item__author {
		display: flex;
		flex-direction: column;
		min-width: 0;
		flex: 1;
	}

	.feed-item__author span {
		font-size: 0.72rem;
		color: var(--text-muted);
	}

	.quest-rules,
	.leader-list {
		list-style: none;
	}

	.quest-rules li,
	.leader-list li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		padding: 8px 10px;
		border-radius: var(--radius-sm);
		border: 1px solid var(--border-subtle);
		background: var(--bg-canvas);
		font-size: 0.8rem;
	}

	.leader-info {
		display: flex;
		flex-direction: column;
		min-width: 0;
		flex: 1;
	}

	.leader-info small {
		font-size: 0.7rem;
		color: var(--text-muted);
		text-transform: capitalize;
	}

	.sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip: rect(0, 0, 0, 0);
		white-space: nowrap;
	}

	/* State 2: Tablet & small laptop reflow (680px .. 1079px) */
	@media (max-width: 1079px) {
		.spatial-canvas-wrap {
			display: flex;
			flex-direction: column;
			gap: 14px;
			min-height: auto;
		}

		.floor-rail {
			position: static;
			order: -1;
			width: 100%;
			max-height: none;
			backdrop-filter: none;
			box-shadow: none;
		}

		.floor-list {
			display: grid;
			grid-template-columns: repeat(3, minmax(0, 1fr));
			gap: 8px;
		}

		.viewport-stage {
			height: auto;
			min-height: 0;
			display: flex;
			flex-direction: column;
			gap: 10px;
		}

		.viewport-stage :global(.diorama-stage),
		.glb-stage {
			height: 500px;
		}

		.top-hud,
		.has-drawer .top-hud {
			position: static;
		}

		.avatar-presence-bar {
			position: static;
			width: 100%;
			max-width: 100%;
		}

		.inspector-drawer {
			position: static;
			width: 100%;
			max-height: none;
			backdrop-filter: none;
		}
	}

	/* State 3: Mobile phone reflow (< 680px) */
	@media (max-width: 679px) {
		.spatial-shell {
			padding: 10px 12px 32px;
		}

		.floor-rail {
			padding: 8px 10px;
			gap: 8px;
		}

		.floor-list {
			display: flex;
			overflow-x: auto;
			gap: 6px;
			padding-bottom: 2px;
		}

		.floor-btn {
			padding: 6px 10px;
			font-size: 0.74rem;
			white-space: nowrap;
			flex-shrink: 0;
		}

		.panel-switcher {
			padding: 3px;
			gap: 4px;
		}

		.hud-pill {
			min-height: 32px;
			padding: 4px 8px;
			font-size: 0.72rem;
		}

		.avatar-presence-bar {
			padding: 5px 10px;
			font-size: 0.74rem;
		}

		.viewport-stage :global(.diorama-stage),
		.glb-stage {
			height: 420px;
			min-height: 410px;
		}

		.jump-select {
			max-width: 100%;
			width: 100%;
		}

		.two-col,
		.sub-tabs {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}

	.scope-hint {
		margin: 0;
		padding: 6px 9px;
		border-radius: var(--radius-xs);
		border: 1px solid var(--border-subtle);
		background: var(--bg-sunken);
		font-size: 0.76rem;
		color: var(--text-secondary);
	}

	.scope-hint a {
		color: var(--brand-cobalt);
		font-weight: 600;
		text-decoration: underline;
	}
</style>
