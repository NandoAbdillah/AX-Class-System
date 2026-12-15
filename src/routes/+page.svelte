<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import FloorDiorama3D, { type TwinRoom } from '#lib/components/lyfeeax/FloorDiorama3D.svelte';
	import Campus3DExplorer from '#lib/components/lyfeeax/Campus3DExplorer.svelte';
	import ChibiMiniAvatar from '#lib/components/lyfeeax/ChibiMiniAvatar.svelte';
	import AvatarCustomizerModal from '#lib/components/lyfeeax/AvatarCustomizerModal.svelte';
	import { DEFAULT_AVATAR } from '#lib/studio/stores/studio.svelte.ts';
	import type { AvatarConfig } from '#lib/studio/types.ts';
	import type { FloorKey } from '#lib/studio/data/a10FloorPlans.ts';

	let { data } = $props();

	type StageMode = '3d' | 'iso';

	let stageMode = $state<StageMode>('iso');
	let previewFloor = $state<FloorKey>('1');
	let previewA11y = $state(false);
	let avatarModalOpen = $state(false);
	let localAvatar = $state<Partial<AvatarConfig> | Record<string, unknown> | null>(null);
	let avatarInsideRoom = $state<TwinRoom | null>(null);
	let selectedPreviewRoomId = $state<number | null>(null);

	const effectiveAvatar = $derived(data.user?.avatar_config ?? localAvatar ?? DEFAULT_AVATAR);

	onMount(() => {
		try {
			const raw = localStorage.getItem('lyfeeax-avatar');
			if (raw) localAvatar = JSON.parse(raw);
		} catch {}
	});

	const rooms = $derived((data.rooms ?? []) as TwinRoom[]);
	const openCount = $derived(rooms.filter((r) => r.status_ruang === 'kosong').length);
	const activeCheckinCount = $derived(
		rooms.reduce((sum, r) => sum + (r.occupants?.length ?? 0), 0)
	);
	const accessibleRooms = $derived(rooms.filter((r) => r.ramah_difabel));
	const featuredAccessibleRooms = $derived(
		[...accessibleRooms]
			.sort((a, b) => Number(b.tarif_sewa > 0) - Number(a.tarif_sewa > 0) || b.kapasitas - a.kapasitas)
			.slice(0, 5)
	);

	const PREVIEW_FLOORS: { id: FloorKey; label: string }[] = [
		{ id: '1', label: 'Lantai 1' },
		{ id: '2', label: 'Lantai 2' },
		{ id: '3', label: 'Lantai 3' },
		{ id: '4', label: 'Lantai 4' },
		{ id: 'auditorium', label: 'Auditorium' }
	];

	const CATEGORY_LABELS: Record<string, string> = {
		info_ruang: 'Info Ruang',
		diskusi: 'Diskusi',
		showcase: 'Showcase',
		cari_tim: 'Cari Tim'
	};

	function floorOpenCount(floorId: FloorKey): number {
		const subset =
			floorId === 'auditorium'
				? rooms.filter((r) => r.tipe_ruang === 'auditorium')
				: rooms.filter((r) => String(r.lantai) === floorId);
		return subset.filter((r) => r.status_ruang === 'kosong').length;
	}

	function openRoomInTwin(room: TwinRoom) {
		const floorParam = room.tipe_ruang === 'auditorium' ? 'auditorium' : String(room.lantai);
		void goto(`/studio?floor=${encodeURIComponent(floorParam)}&room=${encodeURIComponent(room.kode_ruang)}`);
	}

	function formatWaktu(value: string | Date): string {
		return new Intl.DateTimeFormat('id-ID', {
			day: '2-digit',
			month: 'short',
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
	<title>LyfeeAX | Virtual Campus Twin Gedung A10 UNESA</title>
	<meta
		name="description"
		content="Denah potongan isometric Gedung A10 Teknik Informatika UNESA: pantau kelas kosong realtime, QR check-in avatar, AX Feed, booking ruang bebas bentrok, dan sewa Auditorium."
	/>
</svelte:head>

<div class="home-shell container">
	{#if data.dbError}
		<div class="alert alert-error home-alert" role="alert">{data.dbError}</div>
	{/if}

	<section class="hero-header" aria-labelledby="hero-heading">
		<div class="hero-copy">
			<h1 id="hero-heading">Virtual Gedung A10 Teknik Informatika Unesa</h1>
			<p class="hero-lead">
				Jelajahi Gedung A10 dalam peta 3D interaktif bersama avatar Chibi, pantau ketersediaan kelas
				lantai 1 sampai 4 secara langsung, lakukan check-in QR, atau ajukan kelas pengganti.
			</p>

			<div class="hero-actions">
				<a href="/studio" class="btn btn-primary">Buka Peta A10</a>
				<a href="/booking" class="btn btn-outline">Kelola Jadwal & Sewa</a>
			</div>
		</div>

		<dl class="hero-facts" aria-label="Status langsung Gedung A10">
			<div class="fact-item">
				<dt>Ruang Kosong Saat Ini</dt>
				<dd class="font-mono">{openCount} / {rooms.length}</dd>
			</div>
			<div class="fact-item">
				<dt>Mahasiswa Check-in</dt>
				<dd class="font-mono">{activeCheckinCount}</dd>
			</div>
			<div class="fact-item">
				<dt>Ruang Ramah Kursi Roda</dt>
				<dd class="font-mono">{accessibleRooms.length}</dd>
			</div>
		</dl>
	</section>

	<section class="hero-stage" aria-label="Panggung Interaktif Gedung A10">
		<div class="stage-mode-bar">
			<div class="mode-tabs" role="tablist" aria-label="Mode Peta Beranda">
				<button
					type="button"
					role="tab"
					class="mode-tab"
					class:is-active={stageMode === 'iso'}
					aria-selected={stageMode === 'iso'}
					onclick={() => (stageMode = 'iso')}
				>
					Diorama Lantai 3D
				</button>
				<button
					type="button"
					role="tab"
					class="mode-tab"
					class:is-active={stageMode === '3d'}
					aria-selected={stageMode === '3d'}
					onclick={() => (stageMode = '3d')}
				>
					Eksterior 3D A10
				</button>
			</div>

			{#if stageMode === 'iso'}
				<div class="stage-toolbar">
					<div class="floor-pills" role="tablist" aria-label="Pratinjau lantai Gedung A10">
						{#each PREVIEW_FLOORS as fl (fl.id)}
							<button
								type="button"
								role="tab"
								class="floor-pill"
								class:is-active={previewFloor === fl.id}
								aria-selected={previewFloor === fl.id}
								onclick={() => (previewFloor = fl.id)}
							>
								<span>{fl.label}</span>
								<span class="floor-pill__count font-mono">{floorOpenCount(fl.id)}</span>
							</button>
						{/each}
					</div>

					<button
						type="button"
						role="switch"
						class="a11y-toggle"
						class:is-on={previewA11y}
						aria-checked={previewA11y}
						onclick={() => (previewA11y = !previewA11y)}
					>
						Jalur Inklusi
					</button>

					<button
						type="button"
						class="a11y-toggle"
						onclick={() => (avatarModalOpen = true)}
					>
						Kustomisasi Avatar
					</button>
				</div>
			{:else}
				<p class="stage-mode-note font-mono">
					Eksterior Gedung A10 Teknik Informatika UNESA
				</p>
			{/if}
		</div>

		{#if stageMode === '3d'}
			<Campus3DExplorer
				{rooms}
				initialAvatar={effectiveAvatar}
				isLoggedIn={Boolean(data.user)}
				onselectroom={openRoomInTwin}
			/>
		{:else}
			<div class="diorama-wrap">
				<FloorDiorama3D
					{rooms}
					activeFloor={previewFloor}
					selectedRoomId={selectedPreviewRoomId}
					accessibilityMode={previewA11y}
					avatarConfig={effectiveAvatar}
					compact={false}
					onselectroom={(room) => (selectedPreviewRoomId = room.id_ruang)}
					onavatarroomchange={(room) => (avatarInsideRoom = room)}
					onfloorchange={(next) => (previewFloor = next)}
				/>
			</div>

			<div class="stage-footer">
				<div class="presence-inline" role="status">
					<span class="presence-dot" aria-hidden="true"></span>
					{#if avatarInsideRoom}
						<span>
							Avatar di <strong class="font-mono">{avatarInsideRoom.kode_ruang}</strong> ({avatarInsideRoom.nama_ruang})
						</span>
						<button
							type="button"
							class="btn btn-primary btn-sm"
							onclick={() => openRoomInTwin(avatarInsideRoom!)}
						>
							Buka Ruang
						</button>
					{:else}
						<span>
							Avatar di koridor Lantai {previewFloor === 'auditorium' ? '4' : previewFloor}. Gunakan
							<kbd class="font-mono">WASD</kbd>, tombol arah, atau klik ruangan/koridor untuk berjalan.
						</span>
					{/if}
				</div>
			</div>
		{/if}
	</section>

	<AvatarCustomizerModal
		open={avatarModalOpen}
		initialConfig={effectiveAvatar}
		isLoggedIn={Boolean(data.user)}
		onclose={() => (avatarModalOpen = false)}
		onsaved={(cfg) => {
			localAvatar = cfg;
		}}
	/>

	<section class="quality-band defer-paint" aria-labelledby="rated-heading">
		<div class="rated-column">
			<div class="section-head">
				<div>
					<h2 id="rated-heading">Rekomendasi Ruang Berdasarkan Ulasan Fasilitas</h2>
					<p class="section-sub">
						Peringkat dihitung otomatis dari penilaian kondisi AC, proyektor, dan kenyamanan ruang
						setelah sesi kuliah selesai.
					</p>
				</div>
				<a href="/studio" class="text-link">Beri Ulasan di Peta A10</a>
			</div>

			{#if (data.topRatedRooms ?? []).length === 0}
				<div class="empty-panel">
					<p class="empty-panel__title">Belum ada ulasan fasilitas yang tercatat saat ini.</p>
					<p class="empty-panel__desc">
						Setelah selesai menggunakan kelas atau laboratorium, buka ruang terkait di Peta A10 lalu
						kirim penilaian AC dan proyektor untuk memperoleh +15 XP.
					</p>
					<a href="/studio" class="btn btn-outline btn-sm">Pilih Ruang untuk Diulas</a>
				</div>
			{:else}
				<ol class="rated-list">
					{#each data.topRatedRooms as room (room.id_ruang)}
						<li class="rated-row">
							<div class="rated-row__main">
								<div class="rated-row__title">
									<span class="code-tag">{room.kode_ruang}</span>
									<strong>{room.nama_ruang}</strong>
									<span
										class="status-pill"
										class:status-pill--open={room.status_ruang === 'kosong'}
										class:status-pill--busy={room.status_ruang !== 'kosong'}
									>
										{room.status_ruang === 'kosong' ? 'Kosong' : 'Dipakai'}
									</span>
								</div>
								<p class="rated-row__meta">
									Lantai {room.lantai} · Kapasitas {room.kapasitas} kursi · {room.fasilitas.join(', ')}
								</p>
							</div>
							<div class="rated-row__score">
								<span class="score-num font-mono">{Number(room.avg_rating).toFixed(1)} / 5.0</span>
								<span class="score-count">{room.jumlah_ulasan} ulasan</span>
								<a
									href={`/studio?floor=${room.tipe_ruang === 'auditorium' ? 'auditorium' : room.lantai}&room=${encodeURIComponent(room.kode_ruang)}`}
									class="btn btn-outline btn-sm"
								>
									Buka Ruang
								</a>
							</div>
						</li>
					{/each}
				</ol>
			{/if}
		</div>

		<aside class="a11y-spec" aria-labelledby="a11y-heading">
			<h2 id="a11y-heading">Aksesibilitas & Sewa Auditorium</h2>
			<p class="section-sub">
				Ruang ramah pengguna kursi roda terhubung dengan jalur landai Lantai 1 dan lift utama menuju
				Auditorium Gedung A10.
			</p>

			<ul class="spec-list">
				{#each featuredAccessibleRooms as aRoom (aRoom.id_ruang)}
					<li class="spec-item">
						<div>
							<div class="spec-item__head">
								<span class="code-tag">{aRoom.kode_ruang}</span>
								<span class="status-pill status-pill--a11y">Akses Kursi Roda</span>
							</div>
							<p class="spec-item__name">{aRoom.nama_ruang}</p>
							<p class="spec-item__meta">
								Lantai {aRoom.lantai} · {aRoom.kapasitas} orang
								{#if Number(aRoom.tarif_sewa) > 0}
									· Tarif sewa {formatRupiah(Number(aRoom.tarif_sewa))}/sesi
								{:else}
									· Kelas akademik gratis
								{/if}
							</p>
						</div>
						<a
							href={`/studio?floor=${aRoom.tipe_ruang === 'auditorium' ? 'auditorium' : aRoom.lantai}&room=${encodeURIComponent(aRoom.kode_ruang)}`}
							class="text-link"
						>
							Lihat
						</a>
					</li>
				{/each}
			</ul>
		</aside>
	</section>

	<section class="campus-ledger defer-paint" aria-labelledby="schedule-heading">
		<div class="schedule-column">
			<div class="section-head">
				<div>
					<h2 id="schedule-heading">Agenda & Peminjaman Ruang Terdekat</h2>
					<p class="section-sub">
						Jadwal otomatis dicek agar dua kelas tidak pernah menempati jam yang sama.
					</p>
				</div>
				<a href="/booking" class="text-link">Lihat Semua Jadwal</a>
			</div>

			{#if (data.todayBookings ?? []).length === 0}
				<div class="empty-panel">
					<p class="empty-panel__title">Tidak ada peminjaman ruang aktif dalam 12 jam terakhir.</p>
					<p class="empty-panel__desc">
						Seluruh ruang reguler sedang terbuka untuk pengajuan kelas pengganti atau praktikum
						tambahan.
					</p>
					<a href="/booking" class="btn btn-outline btn-sm">Ajukan Peminjaman Baru</a>
				</div>
			{:else}
				<div class="table-scroll">
					<table class="ledger-table">
						<thead>
							<tr>
								<th>Ruang</th>
								<th>Waktu (WIB)</th>
								<th>Kegiatan / Mata Kuliah</th>
								<th>Pemohon</th>
								<th>Status</th>
							</tr>
						</thead>
						<tbody>
							{#each data.todayBookings.slice(0, 8) as item (item.id_peminjaman)}
								<tr>
									<td>
										<a
											href={`/studio?room=${encodeURIComponent(item.kode_ruang)}`}
											class="code-tag room-link"
										>
											{item.kode_ruang}
										</a>
									</td>
									<td class="font-mono time-cell">
										{formatWaktu(item.waktu_mulai)} - {formatWaktu(item.waktu_selesai)}
									</td>
									<td>
										{#if item.nama_matkul}
											<strong>{item.nama_matkul}</strong> ({item.nama_kelas})
										{:else}
											{item.catatan || item.jenis}
										{/if}
									</td>
									<td>{item.nama_pemohon ?? 'Tidak tercatat'}</td>
									<td>
										<span
											class="status-pill"
											class:status-pill--open={item.status === 'disetujui' || item.status === 'selesai'}
											class:status-pill--busy={item.status !== 'disetujui' && item.status !== 'selesai'}
										>
											{labelStatus(item.status)}
										</span>
									</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			{/if}
		</div>

		<div class="community-column">
			<div class="feed-box" aria-labelledby="feed-heading">
				<div class="section-head">
					<h2 id="feed-heading">AX Feed Gedung A10</h2>
					<a href="/studio" class="text-link">Tulis Kabar</a>
				</div>

				{#if (data.feed ?? []).length === 0}
					<p class="muted-note">
						Belum ada kiriman kabar ruang atau diskusi hari ini. Masuk ke Peta A10 untuk membagikan
						info kelas kosong atau mencari rekan tim lomba.
					</p>
				{:else}
					<ul class="mini-feed">
						{#each data.feed.slice(0, 4) as post (post.id_post)}
							<li class="mini-feed__item">
								<ChibiMiniAvatar config={post.avatar_config} size={38} />
								<div class="mini-feed__body">
									<div class="mini-feed__meta">
										<strong>{post.nama_lengkap}</strong>
										<span class="code-tag">{CATEGORY_LABELS[post.kategori] ?? post.kategori}</span>
										{#if post.kode_ruang}
											<span class="code-tag">{post.kode_ruang}</span>
										{/if}
									</div>
									<p class="mini-feed__text">{post.isi}</p>
								</div>
							</li>
						{/each}
					</ul>
				{/if}
			</div>

			<div class="xp-box" aria-labelledby="xp-heading">
				<div class="section-head">
					<h2 id="xp-heading">Peringkat Kontributor XP</h2>
					<span class="code-tag">AKTIF</span>
				</div>

				{#if (data.leaderboard ?? []).length === 0}
					<p class="muted-note">Belum ada data kontributor terdaftar.</p>
				{:else}
					<ol class="xp-list">
						{#each data.leaderboard.slice(0, 5) as person, idx (person.id_pengguna)}
							<li class="xp-row">
								<span class="xp-rank font-mono">#{idx + 1}</span>
								<ChibiMiniAvatar config={person.avatar_config} size={32} />
								<div class="xp-person">
									<strong>{person.nama_lengkap}</strong>
									<span>{person.peran}</span>
								</div>
								<span class="xp-score font-mono">{person.xp} XP</span>
							</li>
						{/each}
					</ol>
				{/if}
			</div>
		</div>
	</section>
</div>

<style>
	.home-shell {
		padding-top: 28px;
		padding-bottom: 64px;
		display: flex;
		flex-direction: column;
		gap: 48px;
	}

	.home-alert {
		margin-bottom: -20px;
	}

	.hero-header {
		display: grid;
		grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr);
		gap: 24px;
		align-items: end;
	}

	.stage-mode-bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
	}

	.mode-tabs {
		display: inline-flex;
		flex-wrap: wrap;
		gap: 6px;
		padding: 4px;
		background: var(--bg-sunken);
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-sm);
	}

	.mode-tab {
		min-height: 36px;
		padding: 6px 14px;
		border: 0;
		border-radius: calc(var(--radius-sm) - 2px);
		background: transparent;
		color: var(--text-secondary);
		font-family: var(--font-sans);
		font-size: 0.82rem;
		font-weight: 700;
		transition:
			background-color 140ms ease,
			color 140ms ease;
	}

	.mode-tab.is-active {
		background: var(--accent-terracotta);
		color: var(--text-on-brand);
	}

	.stage-mode-note {
		font-size: 0.76rem;
		color: var(--text-muted);
	}

	.hero-copy {
		display: flex;
		flex-direction: column;
		gap: 18px;
	}

	.hero-copy h1 {
		font-size: clamp(1.95rem, 3.4vw, 2.75rem);
		line-height: 1.12;
		color: var(--text-primary);
	}

	.hero-lead {
		max-width: 60ch;
		font-size: 1rem;
		line-height: 1.62;
		color: var(--text-secondary);
	}

	.hero-facts {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 12px;
		padding: 14px 16px;
		background: var(--bg-surface);
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-md);
	}

	.fact-item {
		display: flex;
		flex-direction: column;
		gap: 4px;
	}

	.fact-item dt {
		font-size: 0.76rem;
		color: var(--text-muted);
		font-weight: 600;
	}

	.fact-item dd {
		font-size: 1.25rem;
		font-weight: 700;
		color: var(--text-primary);
	}

	.hero-actions {
		display: flex;
		flex-wrap: wrap;
		gap: 12px;
		padding-top: 4px;
	}

	.hero-stage {
		background: var(--bg-surface);
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-lg);
		padding: 16px;
		display: flex;
		flex-direction: column;
		gap: 12px;
	}

	.stage-toolbar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
	}

	.floor-pills {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
	}

	.floor-pill {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		min-height: 36px;
		padding: 6px 10px;
		border-radius: var(--radius-sm);
		border: 1px solid var(--border-subtle);
		background: var(--bg-sunken);
		color: var(--text-secondary);
		font-family: var(--font-sans);
		font-size: 0.78rem;
		font-weight: 600;
	}

	.floor-pill.is-active {
		background: var(--brand-cobalt);
		border-color: var(--brand-cobalt);
		color: var(--text-on-brand);
	}

	.floor-pill__count {
		padding: 1px 5px;
		border-radius: var(--radius-xs);
		background: rgba(255, 255, 255, 0.18);
		font-size: 0.72rem;
	}

	.floor-pill:not(.is-active) .floor-pill__count {
		background: var(--bg-surface);
		color: var(--text-primary);
	}

	.a11y-toggle {
		min-height: 36px;
		padding: 6px 11px;
		border-radius: var(--radius-sm);
		border: 1px solid var(--border-subtle);
		background: var(--bg-surface);
		color: var(--text-secondary);
		font-family: var(--font-sans);
		font-size: 0.78rem;
		font-weight: 600;
	}

	.a11y-toggle.is-on {
		background: var(--state-a11y-bg);
		border-color: var(--state-a11y);
		color: var(--state-a11y);
	}

	.stage-footer {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
	}

	.presence-inline {
		display: inline-flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
		font-size: 0.82rem;
		color: var(--text-secondary);
	}

	.presence-dot {
		width: 8px;
		height: 8px;
		border-radius: 50%;
		background: var(--state-open);
		flex-shrink: 0;
	}

	.quality-band {
		display: grid;
		grid-template-columns: minmax(0, 1.45fr) minmax(0, 1fr);
		gap: 24px;
		align-items: start;
		padding-top: 28px;
		border-top: 1px solid var(--border-subtle);
	}

	.rated-column,
	.a11y-spec,
	.schedule-column,
	.feed-box,
	.xp-box {
		background: var(--bg-surface);
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-md);
		padding: 22px;
	}

	.section-head {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: 12px;
		margin-bottom: 16px;
	}

	.section-head h2,
	.a11y-spec h2 {
		font-size: 1.18rem;
		color: var(--text-primary);
	}

	.a11y-spec h2 {
		margin-bottom: 6px;
	}

	.section-sub {
		font-size: 0.88rem;
		color: var(--text-muted);
		max-width: 62ch;
		margin-top: 4px;
	}

	.text-link {
		color: var(--brand-cobalt);
		font-size: 0.85rem;
		font-weight: 600;
		text-decoration: none;
		white-space: nowrap;
	}

	.text-link:hover {
		text-decoration: underline;
	}

	.empty-panel {
		padding: 18px;
		border-radius: var(--radius-sm);
		border: 1px dashed var(--border-strong);
		background: var(--bg-sunken);
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 8px;
	}

	.empty-panel__title {
		font-weight: 700;
		font-size: 0.92rem;
		color: var(--text-primary);
	}

	.empty-panel__desc {
		font-size: 0.86rem;
		color: var(--text-secondary);
		max-width: 58ch;
	}

	.rated-list {
		list-style: none;
		display: flex;
		flex-direction: column;
		gap: 12px;
	}

	.rated-row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 14px;
		padding: 14px;
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-sm);
		background: var(--bg-canvas);
	}

	.rated-row__title {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
		margin-bottom: 4px;
	}

	.rated-row__meta {
		font-size: 0.83rem;
		color: var(--text-muted);
	}

	.rated-row__score {
		display: flex;
		align-items: center;
		gap: 10px;
	}

	.score-num {
		font-weight: 700;
		font-size: 0.95rem;
		color: var(--text-primary);
	}

	.score-count {
		font-size: 0.78rem;
		color: var(--text-muted);
	}

	.spec-list {
		list-style: none;
		display: flex;
		flex-direction: column;
		gap: 10px;
		margin-top: 16px;
	}

	.spec-item {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		padding: 12px;
		border-radius: var(--radius-sm);
		border: 1px solid var(--border-subtle);
		background: var(--bg-canvas);
	}

	.spec-item__head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 6px;
		margin-bottom: 4px;
	}

	.spec-item__name {
		font-weight: 600;
		font-size: 0.9rem;
		color: var(--text-primary);
	}

	.spec-item__meta {
		font-size: 0.8rem;
		color: var(--text-muted);
	}

	.campus-ledger {
		display: grid;
		grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr);
		gap: 24px;
		align-items: start;
	}

	.community-column {
		display: flex;
		flex-direction: column;
		gap: 20px;
	}

	.table-scroll {
		overflow-x: auto;
	}

	.ledger-table {
		width: 100%;
		border-collapse: collapse;
		font-size: 0.86rem;
	}

	.ledger-table th,
	.ledger-table td {
		text-align: left;
		padding: 11px 10px;
		border-bottom: 1px solid var(--border-subtle);
		vertical-align: middle;
	}

	.ledger-table th {
		font-size: 0.76rem;
		font-weight: 700;
		text-transform: uppercase;
		letter-spacing: 0.04em;
		color: var(--text-muted);
		background: var(--bg-sunken);
	}

	.room-link {
		text-decoration: none;
	}

	.room-link:hover {
		border-color: var(--brand-cobalt);
		color: var(--brand-cobalt);
	}

	.time-cell {
		font-size: 0.8rem;
		white-space: nowrap;
		color: var(--text-secondary);
	}

	.muted-note {
		font-size: 0.86rem;
		color: var(--text-muted);
		line-height: 1.55;
	}

	.mini-feed,
	.xp-list {
		list-style: none;
		display: flex;
		flex-direction: column;
		gap: 12px;
	}

	.mini-feed__item {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		gap: 10px;
		padding-bottom: 12px;
		border-bottom: 1px solid var(--border-subtle);
	}

	.mini-feed__item:last-child {
		padding-bottom: 0;
		border-bottom: 0;
	}

	.mini-feed__meta {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 6px;
		font-size: 0.82rem;
		margin-bottom: 4px;
	}

	.mini-feed__text {
		font-size: 0.85rem;
		color: var(--text-secondary);
		overflow-wrap: anywhere;
	}

	.xp-row {
		display: grid;
		grid-template-columns: 28px auto minmax(0, 1fr) auto;
		align-items: center;
		gap: 10px;
		padding: 8px 10px;
		border-radius: var(--radius-sm);
		background: var(--bg-canvas);
		border: 1px solid var(--border-subtle);
	}

	.xp-rank {
		font-size: 0.8rem;
		font-weight: 700;
		color: var(--text-muted);
	}

	.xp-person {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}

	.xp-person strong {
		font-size: 0.85rem;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.xp-person span {
		font-size: 0.75rem;
		color: var(--text-muted);
		text-transform: capitalize;
	}

	.xp-score {
		font-size: 0.82rem;
		font-weight: 700;
		color: var(--brand-cobalt);
	}

	@media (max-width: 1080px) {
		.hero-header,
		.quality-band,
		.campus-ledger {
			grid-template-columns: 1fr;
		}
	}

	@media (max-width: 680px) {
		.home-shell {
			padding-top: 18px;
			gap: 28px;
		}

		.hero-facts {
			grid-template-columns: 1fr;
		}
	}
</style>
