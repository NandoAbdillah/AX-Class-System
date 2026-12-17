<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import QRCode from 'qrcode';
	import AxIcon from '#lib/components/AxIcon.svelte';

	interface ActiveBookingInfo {
		id_peminjaman: number;
		status: string;
		waktu_mulai: string;
		waktu_selesai: string;
		nama_pemohon: string | null;
		nama_matkul: string | null;
		nama_kelas: string | null;
		catatan: string | null;
	}

	interface RoomQrItem {
		id_ruang: number;
		kode_ruang: string;
		nama_ruang: string;
		lantai: number;
		kapasitas: number;
		tipe_ruang: string;
		occupants_count: number;
		active_booking: ActiveBookingInfo | null;
		token: string;
		qrPayload: string;
		slot: number;
		nextRotationAt: number;
		remainingSeconds: number;
	}

	let rooms = $state<RoomQrItem[]>([]);
	let qrImages = $state<Record<number, string>>({});
	let rotationSeconds = $state(30);
	let nextRotationAt = $state(Date.now() + 30_000);
	let countdown = $state(30);
	let loading = $state(true);
	let rotatingRoomId = $state<number | 'all' | null>(null);
	let floorFilter = $state('semua');
	let searchQuery = $state('');
	let statusMsg = $state('');
	let errorMsg = $state('');
	let kioskRoomId = $state<number | null>(null);
	let kioskQrDataUrl = $state('');
	let copiedRoomId = $state<number | null>(null);

	let destroyed = false;
	let refreshTimer: ReturnType<typeof setTimeout> | null = null;
	let tickTimer: ReturnType<typeof setInterval> | null = null;
	let clientOffsetMs = 0;

	const filteredRooms = $derived.by(() => {
		const q = searchQuery.trim().toLowerCase();
		return rooms.filter((r) => {
			if (floorFilter === 'auditorium') {
				if (r.tipe_ruang !== 'auditorium') return false;
			} else if (floorFilter !== 'semua' && String(r.lantai) !== floorFilter) {
				return false;
			}
			if (!q) return true;
			return (
				r.kode_ruang.toLowerCase().includes(q) ||
				r.nama_ruang.toLowerCase().includes(q) ||
				r.token.toLowerCase().includes(q) ||
				(r.active_booking?.nama_matkul ?? '').toLowerCase().includes(q) ||
				(r.active_booking?.nama_pemohon ?? '').toLowerCase().includes(q)
			);
		});
	});

	const kioskRoom = $derived(rooms.find((r) => r.id_ruang === kioskRoomId) ?? null);
	const countdownPct = $derived(
		Math.max(0, Math.min(100, (countdown / Math.max(1, rotationSeconds)) * 100))
	);

	function formatJam(value: string) {
		return new Intl.DateTimeFormat('id-ID', {
			hour: '2-digit',
			minute: '2-digit',
			timeZone: 'Asia/Jakarta'
		}).format(new Date(value));
	}

	async function renderQrMatrix(items: RoomQrItem[]) {
		const entries = await Promise.all(
			items.map(async (item) => {
				try {
					const dataUrl = await QRCode.toDataURL(item.qrPayload, {
						width: 220,
						margin: 2,
						errorCorrectionLevel: 'M',
						color: {
							dark: '#0b1120',
							light: '#ffffff'
						}
					});
					return [item.id_ruang, dataUrl] as const;
				} catch {
					return [item.id_ruang, ''] as const;
				}
			})
		);
		if (!destroyed) {
			qrImages = Object.fromEntries(entries);
		}
	}

	async function renderKioskQr(room: RoomQrItem | null) {
		if (!room) {
			kioskQrDataUrl = '';
			return;
		}
		try {
			kioskQrDataUrl = await QRCode.toDataURL(room.qrPayload, {
				width: 360,
				margin: 2,
				errorCorrectionLevel: 'M',
				color: {
					dark: '#0b1120',
					light: '#ffffff'
				}
			});
		} catch {
			kioskQrDataUrl = '';
		}
	}

	function scheduleNextRefresh() {
		if (refreshTimer) clearTimeout(refreshTimer);
		const nowServerMs = Date.now() + clientOffsetMs;
		const delay = Math.max(800, nextRotationAt - nowServerMs + 180);
		refreshTimer = setTimeout(() => {
			if (!destroyed) void fetchQrList(true);
		}, delay);
	}

	function updateCountdown() {
		const nowServerMs = Date.now() + clientOffsetMs;
		const rem = Math.max(0, Math.ceil((nextRotationAt - nowServerMs) / 1000));
		countdown = rem;
	}

	async function fetchQrList(silent = false) {
		if (!silent) loading = true;
		errorMsg = '';
		try {
			const res = await fetch('/api/tu/qr', { cache: 'no-store' });
			const payload = await res.json();
			if (!res.ok) {
				throw new Error(payload?.error || 'Gagal memuat QR ruangan.');
			}
			if (destroyed) return;
			clientOffsetMs = Number(payload.serverTime ?? Date.now()) - Date.now();
			rotationSeconds = Number(payload.rotationSeconds ?? 30);
			nextRotationAt = Number(payload.nextRotationAt ?? Date.now() + 30_000);
			rooms = Array.isArray(payload.rooms) ? payload.rooms : [];
			updateCountdown();
			scheduleNextRefresh();
			await renderQrMatrix(rooms);
			if (kioskRoomId !== null) {
				const found = rooms.find((r) => r.id_ruang === kioskRoomId) ?? null;
				await renderKioskQr(found);
			}
		} catch (err) {
			if (!destroyed) {
				errorMsg = err instanceof Error ? err.message : 'Gagal memuat daftar QR kelas realtime.';
			}
		} finally {
			if (!destroyed) loading = false;
		}
	}

	async function handleRotate(idRuang: number | 'all') {
		if (rotatingRoomId !== null) return;
		rotatingRoomId = idRuang;
		statusMsg = '';
		errorMsg = '';
		try {
			const res = await fetch('/api/tu/qr/rotate', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify(idRuang === 'all' ? { all: true } : { id_ruang: idRuang })
			});
			const payload = await res.json();
			if (!res.ok) {
				throw new Error(payload?.error || 'Gagal memutar kunci QR ruangan.');
			}
			if (destroyed) return;
			clientOffsetMs = Number(payload.serverTime ?? Date.now()) - Date.now();
			rotationSeconds = Number(payload.rotationSeconds ?? 30);
			nextRotationAt = Number(payload.nextRotationAt ?? Date.now() + 30_000);

			if (idRuang === 'all') {
				rooms = Array.isArray(payload.rooms) ? payload.rooms : [];
				statusMsg = `Seluruh QR (${payload.rotatedCount ?? rooms.length} ruangan) baru saja diputar.`;
			} else {
				const updatedOne = payload.rooms?.[0] as RoomQrItem | undefined;
				if (updatedOne) {
					rooms = rooms.map((r) => (r.id_ruang === updatedOne.id_ruang ? updatedOne : r));
					statusMsg = `QR ruang ${updatedOne.kode_ruang} berhasil diperbarui ke ${updatedOne.token}.`;
				}
			}
			updateCountdown();
			scheduleNextRefresh();
			await renderQrMatrix(rooms);
			if (kioskRoomId !== null) {
				const found = rooms.find((r) => r.id_ruang === kioskRoomId) ?? null;
				await renderKioskQr(found);
			}
		} catch (err) {
			if (!destroyed) {
				errorMsg = err instanceof Error ? err.message : 'Gagal memperbarui QR ruangan.';
			}
		} finally {
			if (!destroyed) rotatingRoomId = null;
		}
	}

	async function copyRoomCode(room: RoomQrItem) {
		try {
			await navigator.clipboard.writeText(room.token);
			copiedRoomId = room.id_ruang;
			statusMsg = `Kode QR ${room.kode_ruang} (${room.token}) disalin.`;
			setTimeout(() => {
				if (copiedRoomId === room.id_ruang) copiedRoomId = null;
			}, 1800);
		} catch {
			statusMsg = `Kode aktif ${room.kode_ruang}: ${room.token}`;
		}
	}

	function openKiosk(room: RoomQrItem) {
		kioskRoomId = room.id_ruang;
		void renderKioskQr(room);
	}

	function closeKiosk() {
		kioskRoomId = null;
		kioskQrDataUrl = '';
	}

	function handleWindowKey(e: KeyboardEvent) {
		if (e.key === 'Escape' && kioskRoomId !== null) {
			closeKiosk();
		}
	}

	onMount(() => {
		destroyed = false;
		void fetchQrList();
		tickTimer = setInterval(updateCountdown, 1000);

		const onVisible = () => {
			if (document.visibilityState === 'visible') {
				void fetchQrList(true);
			}
		};
		document.addEventListener('visibilitychange', onVisible);
		return () => {
			document.removeEventListener('visibilitychange', onVisible);
		};
	});

	onDestroy(() => {
		destroyed = true;
		if (refreshTimer) clearTimeout(refreshTimer);
		if (tickTimer) clearInterval(tickTimer);
	});
</script>

<svelte:window onkeydown={handleWindowKey} />

<section class="panel-card qr-console" aria-labelledby="tu-qr-heading">
	<div class="qr-console__head">
		<div class="qr-console__intro">
			<h2 id="tu-qr-heading">QR Kelas Realtime Gedung A10 ({filteredRooms.length} ruang)</h2>
			<p class="qr-console__sub">
				Setiap ruangan memiliki QR unik yang otomatis berganti setiap {rotationSeconds} detik untuk check-in dan check-out PJ/Mahasiswa yang telah disetujui.
			</p>
		</div>

		<div class="qr-console__controls">
			<div class="rotation-pill" aria-live="off">
				<span class="rotation-dot" aria-hidden="true"></span>
				<span class="font-mono">Rotasi otomatis: {countdown} dtk</span>
			</div>
			<button
				type="button"
				class="btn btn-outline btn-sm"
				disabled={loading}
				onclick={() => fetchQrList()}
			>
				{loading ? 'Memuat...' : 'Segarkan'}
			</button>
			<button
				type="button"
				class="btn btn-primary btn-sm"
				disabled={rotatingRoomId !== null}
				onclick={() => handleRotate('all')}
			>
				<AxIcon name="reset" size={14} />
				<span>{rotatingRoomId === 'all' ? 'Memutar...' : 'Putar Semua QR'}</span>
			</button>
		</div>
	</div>

	<div class="rotation-track" aria-hidden="true">
		<div class="rotation-fill" style:width={`${countdownPct}%`}></div>
	</div>

	<div class="qr-filters">
		<div class="floor-pills" role="group" aria-label="Filter lantai QR ruang">
			{#each [
				{ id: 'semua', label: 'Semua' },
				{ id: '1', label: 'Lantai 1' },
				{ id: '2', label: 'Lantai 2' },
				{ id: '3', label: 'Lantai 3' },
				{ id: '4', label: 'Lantai 4' },
				{ id: 'auditorium', label: 'Auditorium' }
			] as fl (fl.id)}
				<button
					type="button"
					class="pill-btn"
					class:is-active={floorFilter === fl.id}
					onclick={() => (floorFilter = fl.id)}
				>
					{fl.label}
				</button>
			{/each}
		</div>

		<input
			type="search"
			class="qr-search"
			placeholder="Cari ruang, matkul, atau pemohon..."
			bind:value={searchQuery}
			aria-label="Cari ruangan QR"
		/>
	</div>

	{#if statusMsg}
		<div class="alert alert-success" role="status">{statusMsg}</div>
	{/if}
	{#if errorMsg}
		<div class="alert alert-error" role="alert">{errorMsg}</div>
	{/if}

	{#if loading && rooms.length === 0}
		<p class="empty-msg">Menghasilkan QR dinamis untuk seluruh ruangan Gedung A10...</p>
	{:else if filteredRooms.length === 0}
		<p class="empty-msg">Tidak ada ruangan yang cocok dengan filter saat ini.</p>
	{:else}
		<div class="qr-grid">
			{#each filteredRooms as room (room.id_ruang)}
				<article class="qr-card" class:is-active-session={Boolean(room.active_booking)}>
					<div class="qr-card__top">
						<div class="qr-card__badges">
							<span class="code-tag">{room.kode_ruang}</span>
							<span class="floor-tag">Lt {room.lantai}</span>
						</div>
						<span class="occ-pill" class:is-busy={room.occupants_count > 0}>
							{room.occupants_count} aktif
						</span>
					</div>

					<h3 class="qr-card__name">{room.nama_ruang}</h3>

					<div class="qr-plate">
						{#if qrImages[room.id_ruang]}
							<img
								src={qrImages[room.id_ruang]}
								alt={`QR check-in dan check-out ${room.kode_ruang}`}
								width="164"
								height="164"
							/>
						{:else}
							<div class="qr-plate__loading font-mono">QR</div>
						{/if}
					</div>

					<div class="token-row">
						<span class="token-label">Kode Aktif</span>
						<strong class="token-code font-mono">{room.token}</strong>
					</div>

					<div class="booking-strip">
						{#if room.active_booking}
							<span class="booking-pill" class:is-in-use={room.active_booking.status === 'dipakai'}>
								{room.active_booking.status === 'dipakai' ? 'Sedang Dipakai' : 'Disetujui TU/Dosen'}
							</span>
							<p class="booking-meta">
								<strong>{room.active_booking.nama_matkul ?? room.active_booking.catatan ?? 'Booking'}</strong>
								<span>
									{room.active_booking.nama_pemohon ?? 'PJ'} · {formatJam(room.active_booking.waktu_mulai)}-{formatJam(room.active_booking.waktu_selesai)}
								</span>
							</p>
						{:else}
							<p class="booking-empty">Belum ada booking disetujui dalam 4 jam ke depan.</p>
						{/if}
					</div>

					<div class="qr-card__actions">
						<button
							type="button"
							class="btn btn-outline btn-xs"
							onclick={() => copyRoomCode(room)}
						>
							{copiedRoomId === room.id_ruang ? 'Tersalin' : 'Salin Kode'}
						</button>
						<button
							type="button"
							class="btn btn-outline btn-xs"
							disabled={rotatingRoomId !== null}
							onclick={() => handleRotate(room.id_ruang)}
						>
							{rotatingRoomId === room.id_ruang ? '...' : 'Putar QR'}
						</button>
						<button
							type="button"
							class="btn btn-primary btn-xs"
							onclick={() => openKiosk(room)}
						>
							Layar Kelas
						</button>
					</div>
				</article>
			{/each}
		</div>
	{/if}
</section>

{#if kioskRoom}
	<div class="kiosk-backdrop" role="presentation" onclick={closeKiosk}>
		<div
			class="kiosk-modal"
			role="dialog"
			aria-modal="true"
			aria-labelledby="kiosk-room-title"
			tabindex="-1"
			onclick={(e) => e.stopPropagation()}
			onkeydown={(e) => e.key === 'Escape' && closeKiosk()}
		>
			<header class="kiosk-head">
				<div>
					<span class="code-tag">{kioskRoom.kode_ruang} · Lantai {kioskRoom.lantai}</span>
					<h2 id="kiosk-room-title">{kioskRoom.nama_ruang}</h2>
				</div>
				<button type="button" class="btn btn-outline btn-sm" onclick={closeKiosk}>
					Tutup
				</button>
			</header>

			<div class="kiosk-qr-box">
				{#if kioskQrDataUrl}
					<img
						src={kioskQrDataUrl}
						alt={`QR Kiosk Layar Kelas ${kioskRoom.kode_ruang}`}
						width="280"
						height="280"
					/>
				{/if}
			</div>

			<div class="kiosk-token-panel">
				<span class="kiosk-token-label">Kode Manual Ruang (Berlaku {countdown} dtk)</span>
				<strong class="kiosk-token-value font-mono">{kioskRoom.token}</strong>
				<div class="rotation-track" aria-hidden="true">
					<div class="rotation-fill" style:width={`${countdownPct}%`}></div>
				</div>
			</div>

			{#if kioskRoom.active_booking}
				<div class="kiosk-booking-box">
					<span class="booking-pill" class:is-in-use={kioskRoom.active_booking.status === 'dipakai'}>
						{kioskRoom.active_booking.status === 'dipakai' ? 'Sedang Berlangsung' : 'Siap Check-in'}
					</span>
					<p>
						<strong>{kioskRoom.active_booking.nama_matkul ?? kioskRoom.active_booking.catatan}</strong>
						oleh {kioskRoom.active_booking.nama_pemohon ?? 'Pemohon'} ({formatJam(kioskRoom.active_booking.waktu_mulai)} - {formatJam(kioskRoom.active_booking.waktu_selesai)} WIB)
					</p>
				</div>
			{/if}

			<div class="kiosk-actions">
				<button type="button" class="btn btn-outline" onclick={() => copyRoomCode(kioskRoom)}>
					Salin Kode ({kioskRoom.token})
				</button>
				<button
					type="button"
					class="btn btn-primary"
					disabled={rotatingRoomId !== null}
					onclick={() => handleRotate(kioskRoom.id_ruang)}
				>
					{rotatingRoomId === kioskRoom.id_ruang ? 'Memutar...' : 'Ganti QR Sekarang'}
				</button>
			</div>
		</div>
	</div>
{/if}

<style>
	.qr-console {
		display: flex;
		flex-direction: column;
		gap: 1rem;
		min-width: 0;
		max-width: 100%;
	}

	.qr-console__head {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		align-items: flex-start;
		gap: 1rem;
	}

	.qr-console__intro {
		flex: 1 1 360px;
		min-width: 0;
	}

	.qr-console__intro h2 {
		margin: 0;
		font-family: var(--font-display);
		font-size: 1.2rem;
		color: var(--text-primary);
	}

	.qr-console__sub {
		margin: 0.35rem 0 0;
		font-size: 0.88rem;
		color: var(--text-muted);
		max-width: 66ch;
	}

	.qr-console__controls {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.6rem;
	}

	.rotation-pill {
		display: inline-flex;
		align-items: center;
		gap: 0.45rem;
		min-height: 44px;
		padding: 0 0.85rem;
		border-radius: 999px;
		border: 1px solid var(--border-subtle);
		background: var(--bg-sunken);
		font-size: 0.8rem;
		font-weight: 700;
		color: var(--text-primary);
	}

	.rotation-dot {
		width: 8px;
		height: 8px;
		border-radius: 50%;
		background: var(--state-open);
	}

	.rotation-track {
		width: 100%;
		height: 5px;
		border-radius: 999px;
		background: var(--bg-sunken);
		overflow: hidden;
	}

	.rotation-fill {
		height: 100%;
		background: var(--accent-terracotta);
		transition: width 0.35s linear;
	}

	.qr-filters {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		align-items: center;
		gap: 0.75rem;
	}

	.floor-pills {
		display: flex;
		flex-wrap: wrap;
		gap: 0.45rem;
	}

	.pill-btn {
		min-height: 44px;
		padding: 0.4rem 0.85rem;
		border-radius: 999px;
		border: 1px solid var(--border-subtle);
		background: var(--bg-surface);
		color: var(--text-secondary);
		font-size: 0.82rem;
		font-weight: 700;
		cursor: pointer;
	}

	.pill-btn.is-active {
		background: var(--brand-cobalt);
		border-color: var(--brand-cobalt);
		color: var(--text-on-brand);
	}

	.qr-search {
		flex: 1 1 240px;
		max-width: 340px;
		min-height: 44px;
		padding: 0.5rem 0.85rem;
		border-radius: var(--radius-sm);
		border: 1px solid var(--border-strong);
		background: var(--bg-sunken);
		color: var(--text-primary);
		font-size: 0.9rem;
	}

	.qr-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 260px), 1fr));
		gap: 1rem;
	}

	.qr-card {
		display: flex;
		flex-direction: column;
		gap: 0.7rem;
		padding: 1rem;
		background: var(--bg-sunken);
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-md);
		min-width: 0;
		max-width: 100%;
	}

	.qr-card.is-active-session {
		border-color: color-mix(in srgb, var(--accent-terracotta) 55%, var(--border-strong));
	}

	.qr-card__top {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 0.5rem;
	}

	.qr-card__badges {
		display: flex;
		align-items: center;
		gap: 0.4rem;
		flex-wrap: wrap;
	}

	.floor-tag {
		font-size: 0.75rem;
		font-weight: 700;
		color: var(--text-muted);
	}

	.occ-pill {
		font-size: 0.75rem;
		font-weight: 700;
		padding: 0.2rem 0.55rem;
		border-radius: 999px;
		background: var(--bg-surface);
		color: var(--text-muted);
		border: 1px solid var(--border-subtle);
	}

	.occ-pill.is-busy {
		background: var(--state-open-bg);
		color: var(--state-open);
		border-color: transparent;
	}

	.qr-card__name {
		margin: 0;
		font-size: 0.96rem;
		font-weight: 700;
		color: var(--text-primary);
		line-height: 1.3;
	}

	.qr-plate {
		align-self: center;
		width: 176px;
		height: 176px;
		padding: 6px;
		border-radius: var(--radius-sm);
		background: #ffffff;
		border: 2px solid var(--border-strong);
		display: grid;
		place-items: center;
	}

	.qr-plate img {
		width: 164px;
		height: 164px;
		display: block;
	}

	.qr-plate__loading {
		color: #0b1120;
		font-weight: 700;
	}

	.token-row {
		display: flex;
		justify-content: space-between;
		align-items: center;
		padding: 0.45rem 0.7rem;
		border-radius: var(--radius-sm);
		background: var(--bg-surface);
		border: 1px solid var(--border-subtle);
	}

	.token-label {
		font-size: 0.76rem;
		color: var(--text-muted);
		font-weight: 600;
	}

	.token-code {
		font-size: 1.15rem;
		letter-spacing: 0.14em;
		color: var(--accent-terracotta);
	}

	.booking-strip {
		min-height: 52px;
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
		font-size: 0.8rem;
	}

	.booking-pill {
		align-self: flex-start;
		padding: 0.15rem 0.5rem;
		border-radius: 999px;
		font-size: 0.72rem;
		font-weight: 700;
		background: var(--brand-cobalt-soft);
		color: var(--brand-cobalt);
	}

	.booking-pill.is-in-use {
		background: var(--state-open-bg);
		color: var(--state-open);
	}

	.booking-meta {
		margin: 0;
		display: flex;
		flex-direction: column;
		gap: 2px;
		color: var(--text-secondary);
	}

	.booking-empty {
		margin: 0;
		color: var(--text-muted);
	}

	.qr-card__actions {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 0.45rem;
		margin-top: auto;
	}

	.qr-card__actions .btn {
		min-height: 44px;
		padding: 0.4rem 0.5rem;
		font-size: 0.78rem;
	}

	.kiosk-backdrop {
		position: fixed;
		inset: 0;
		z-index: 120;
		background: rgba(5, 8, 17, 0.78);
		display: grid;
		place-items: center;
		padding: 1rem;
	}

	.kiosk-modal {
		width: min(480px, 100%);
		max-height: 92dvh;
		overflow-y: auto;
		background: var(--bg-surface);
		border: 1.5px solid var(--border-strong);
		border-radius: var(--radius-lg);
		padding: 1.35rem;
		display: flex;
		flex-direction: column;
		gap: 1rem;
	}

	.kiosk-head {
		display: flex;
		justify-content: space-between;
		align-items: flex-start;
		gap: 0.75rem;
	}

	.kiosk-head h2 {
		margin: 0.35rem 0 0;
		font-family: var(--font-display);
		font-size: 1.25rem;
	}

	.kiosk-qr-box {
		align-self: center;
		padding: 14px;
		background: #ffffff;
		border-radius: var(--radius-md);
		border: 2px solid var(--border-strong);
	}

	.kiosk-qr-box img {
		display: block;
		width: min(280px, 70vw);
		height: auto;
	}

	.kiosk-token-panel {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.4rem;
		padding: 0.85rem;
		border-radius: var(--radius-md);
		background: var(--bg-sunken);
		border: 1px solid var(--border-subtle);
	}

	.kiosk-token-label {
		font-size: 0.8rem;
		color: var(--text-muted);
		font-weight: 600;
	}

	.kiosk-token-value {
		font-size: 2rem;
		letter-spacing: 0.2em;
		color: var(--accent-terracotta);
	}

	.kiosk-booking-box {
		padding: 0.75rem 0.9rem;
		border-radius: var(--radius-sm);
		background: var(--bg-sunken);
		border: 1px solid var(--border-subtle);
		display: flex;
		flex-direction: column;
		gap: 0.35rem;
		font-size: 0.86rem;
	}

	.kiosk-booking-box p {
		margin: 0;
		color: var(--text-secondary);
	}

	.kiosk-actions {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 0.65rem;
	}

	.kiosk-actions .btn {
		min-height: 44px;
	}

	.empty-msg {
		color: var(--text-muted);
		font-size: 0.9rem;
	}

	@media (max-width: 560px) {
		.qr-card__actions {
			grid-template-columns: 1fr;
		}
		.kiosk-actions {
			grid-template-columns: 1fr;
		}
	}
</style>
