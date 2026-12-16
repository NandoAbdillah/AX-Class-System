<script lang="ts">
	import ChibiMiniAvatar from './ChibiMiniAvatar.svelte';

	export interface Occupant {
		id_kehadiran: number;
		id_pengguna: number;
		nama_lengkap: string;
		peran: string;
		status_pesan: string;
		avatar_config?: Record<string, unknown> | null;
	}

	export interface TwinRoom {
		id_ruang: number;
		kode_ruang: string;
		nama_ruang: string;
		lantai: number;
		kapasitas: number;
		fasilitas: string[];
		tipe_ruang: string;
		ramah_difabel: boolean;
		tarif_sewa: number;
		posisi_x: number;
		keterangan_khusus?: string;
		status_ruang: 'kosong' | 'dipakai';
		avg_rating: number;
		jumlah_ulasan: number;
		occupants: Occupant[];
	}

	interface Props {
		rooms: TwinRoom[];
		activeFloor?: '1' | '2' | '3' | '4' | 'auditorium';
		selectedRoomId?: number | null;
		accessibilityMode?: boolean;
		compact?: boolean;
		onselectroom?: (room: TwinRoom) => void;
	}

	let {
		rooms = [],
		activeFloor = '1',
		selectedRoomId = null,
		accessibilityMode = false,
		compact = false,
		onselectroom
	}: Props = $props();

	const visibleRooms = $derived(
		activeFloor === 'auditorium'
			? rooms.filter((r) => r.tipe_ruang === 'auditorium')
			: rooms
					.filter((r) => String(r.lantai) === activeFloor && r.tipe_ruang !== 'auditorium')
					.slice(0, 3)
	);

	const BAY_SLOTS = [
		{
			poly: '128,224 316,130 456,200 268,294',
			backWall: '128,224 128,158 316,64 316,130',
			rightWall: '316,130 316,64 456,134 456,200',
			cardLeft: '26%',
			cardTop: '34%'
		},
		{
			poly: '332,326 520,232 660,302 472,396',
			backWall: '332,326 332,260 520,166 520,232',
			rightWall: '520,232 520,166 660,236 660,302',
			cardLeft: '48.5%',
			cardTop: '52%'
		},
		{
			poly: '536,428 724,334 864,404 676,498',
			backWall: '536,428 536,362 724,268 724,334',
			rightWall: '724,334 724,268 864,338 864,404',
			cardLeft: '71%',
			cardTop: '70%'
		}
	] as const;

	const AUDITORIUM_SLOT = {
		poly: '180,296 516,128 812,276 476,444',
		backWall: '180,296 180,192 516,24 516,128',
		rightWall: '516,128 516,24 812,172 812,276',
		cardLeft: '50%',
		cardTop: '52%'
	} as const;

	const floorHeading = $derived(
		activeFloor === 'auditorium'
			? 'Auditorium Utama Gedung A10'
			: `Potongan Isometric Lantai ${activeFloor}`
	);
</script>

<div class="iso-stage" class:is-compact={compact}>
	<div class="iso-stage__meta">
		<div>
			<span class="code-tag">GEDUNG A10 . {activeFloor === 'auditorium' ? 'AUD' : `L${activeFloor}`}</span>
			<h2 class="iso-stage__title">{floorHeading}</h2>
		</div>
		<div class="iso-stage__legend" aria-label="Keterangan warna ruang">
			<span class="legend-item"><i class="swatch swatch--open"></i>Kosong</span>
			<span class="legend-item"><i class="swatch swatch--busy"></i>Dipakai</span>
			{#if accessibilityMode}
				<span class="legend-item"><i class="swatch swatch--a11y"></i>Jalur Kursi Roda</span>
			{/if}
		</div>
	</div>

	{#key activeFloor}
		<div class="iso-viewport">
			<svg
				class="iso-svg"
				viewBox="0 0 960 560"
				role="img"
				aria-label={`Denah potongan 2.5D ${floorHeading}`}
			>
				<!-- Base architectural floor slab + 3D extruded thickness -->
				<polygon
					points="68,266 492,54 912,264 488,476"
					fill="var(--iso-slab)"
					stroke="var(--iso-grid-stroke)"
					stroke-width="2"
				/>
				<polygon
					points="68,266 488,476 488,498 68,288"
					fill="var(--iso-slab-edge)"
				/>
				<polygon
					points="488,476 912,264 912,286 488,498"
					fill="var(--iso-wall-side)"
				/>

				<!-- Front corridor walkway -->
				<polygon
					points="84,268 136,242 708,528 656,554"
					fill="var(--iso-corridor)"
					opacity="0.65"
				/>

				<!-- Lift & Stair core on West wing -->
				<g class="iso-core">
					<polygon
						points="80,262 140,232 192,258 132,288"
						fill="var(--bg-surface)"
						stroke="var(--border-strong)"
						stroke-width="1.5"
					/>
					<text
						x="136"
						y="264"
						text-anchor="middle"
						fill="var(--text-muted)"
						font-size="11"
						font-family="var(--font-mono)"
						font-weight="600"
					>
						LIFT &amp; RAMP
					</text>
				</g>

				{#if accessibilityMode && (activeFloor === '1' || activeFloor === 'auditorium')}
					<!-- Barrier-free wheelchair path along corridor from Lift/Ramp -->
					<polyline
						points="136,282 232,330 436,432 636,530"
						fill="none"
						stroke="var(--state-a11y)"
						stroke-width="6"
						stroke-linecap="round"
						stroke-dasharray="12 8"
					/>
				{/if}

				{#if activeFloor === 'auditorium'}
					{@const aud = visibleRooms[0]}
					{@const isSelected = aud && selectedRoomId === aud.id_ruang}
					{@const isOpen = !aud || aud.status_ruang === 'kosong'}
					<g class="iso-room-group" class:is-selected={isSelected}>
						<polygon
							points={AUDITORIUM_SLOT.backWall}
							fill="var(--iso-wall)"
							stroke="var(--iso-grid-stroke)"
							stroke-width="2"
						/>
						<polygon
							points={AUDITORIUM_SLOT.rightWall}
							fill="var(--iso-wall-side)"
							stroke="var(--iso-grid-stroke)"
							stroke-width="2"
						/>
						<polygon
							points={AUDITORIUM_SLOT.poly}
							fill={isOpen ? 'var(--state-open-bg)' : 'var(--state-busy-bg)'}
							stroke={isSelected
								? 'var(--accent-terracotta)'
								: accessibilityMode
									? 'var(--state-a11y)'
									: 'var(--border-strong)'}
							stroke-width={isSelected ? '4' : '2.2'}
						/>
						<!-- Stage platform & tiered auditorium seating -->
						<polygon
							points="438,184 522,142 634,198 550,240"
							fill="var(--brand-cobalt-soft)"
							stroke="var(--brand-cobalt)"
							stroke-width="1.8"
						/>
						<line x1="310" y1="274" x2="540" y2="388" stroke="var(--border-strong)" stroke-width="4" stroke-linecap="round" />
						<line x1="272" y1="296" x2="502" y2="410" stroke="var(--border-strong)" stroke-width="4" stroke-linecap="round" />
						<line x1="348" y1="252" x2="578" y2="366" stroke="var(--border-strong)" stroke-width="4" stroke-linecap="round" />
					</g>
				{:else}
					{#each visibleRooms as room, idx (room.id_ruang)}
						{@const slot = BAY_SLOTS[idx] ?? BAY_SLOTS[0]}
						{@const isSelected = selectedRoomId === room.id_ruang}
						{@const isOpen = room.status_ruang === 'kosong'}
						{@const dimmedByA11y = accessibilityMode && !room.ramah_difabel}
						<g
							class="iso-room-group"
							class:is-selected={isSelected}
							class:is-dimmed={dimmedByA11y}
						>
							<polygon
								points={slot.backWall}
								fill="var(--iso-wall)"
								stroke="var(--iso-grid-stroke)"
								stroke-width="1.8"
							/>
							<polygon
								points={slot.rightWall}
								fill="var(--iso-wall-side)"
								stroke="var(--iso-grid-stroke)"
								stroke-width="1.8"
							/>
							<polygon
								points={slot.poly}
								fill={isOpen ? 'var(--state-open-bg)' : 'var(--state-busy-bg)'}
								stroke={isSelected
									? 'var(--accent-terracotta)'
									: accessibilityMode && room.ramah_difabel
										? 'var(--state-a11y)'
										: 'var(--border-strong)'}
								stroke-width={isSelected ? '3.8' : accessibilityMode && room.ramah_difabel ? '3' : '1.8'}
							/>

							<!-- Architectural interior desk silhouettes -->
							{#if room.tipe_ruang === 'lab'}
								<line
									x1={196 + idx * 204}
									y1={206 + idx * 102}
									x2={296 + idx * 204}
									y2={156 + idx * 102}
									stroke="var(--brand-cobalt)"
									stroke-width="5"
									stroke-linecap="round"
									opacity="0.45"
								/>
								<line
									x1={232 + idx * 204}
									y1={228 + idx * 102}
									x2={332 + idx * 204}
									y2={178 + idx * 102}
									stroke="var(--brand-cobalt)"
									stroke-width="5"
									stroke-linecap="round"
									opacity="0.45"
								/>
							{:else}
								<circle cx={268 + idx * 204} cy={202 + idx * 102} r="5" fill="var(--border-strong)" opacity="0.55" />
								<circle cx={302 + idx * 204} cy={186 + idx * 102} r="5" fill="var(--border-strong)" opacity="0.55" />
								<circle cx={304 + idx * 204} cy={220 + idx * 102} r="5" fill="var(--border-strong)" opacity="0.55" />
								<circle cx={338 + idx * 204} cy={204 + idx * 102} r="5" fill="var(--border-strong)" opacity="0.55" />
							{/if}
						</g>
					{/each}
				{/if}
			</svg>

			<!-- Interactive accessible HTML room pins + live student avatars on top of isometric bays -->
			<div class="iso-overlay">
				{#each visibleRooms as room, idx (room.id_ruang)}
					{@const slot = activeFloor === 'auditorium' ? AUDITORIUM_SLOT : (BAY_SLOTS[idx] ?? BAY_SLOTS[0])}
					{@const isSelected = selectedRoomId === room.id_ruang}
					{@const dimmedByA11y = accessibilityMode && !room.ramah_difabel}
					<div
						class="room-node"
						class:is-dimmed={dimmedByA11y}
						style:left={slot.cardLeft}
						style:top={slot.cardTop}
					>
						{#if room.occupants.length > 0 && !compact}
							<div class="room-avatars" aria-label={`Mahasiswa aktif di ${room.kode_ruang}`}>
								{#each room.occupants.slice(0, 2) as person (person.id_kehadiran)}
									<div class="occupant-chip">
										<span class="occupant-bubble">{person.status_pesan}</span>
										<div class="occupant-body">
											<ChibiMiniAvatar config={person.avatar_config} size={34} cropBust />
											<span class="occupant-name">{person.nama_lengkap}</span>
										</div>
									</div>
								{/each}
								{#if room.occupants.length > 2}
									<span class="occupant-more font-mono">+{room.occupants.length - 2}</span>
								{/if}
							</div>
						{/if}

						<button
							type="button"
							class="room-pin"
							class:is-selected={isSelected}
							class:is-open={room.status_ruang === 'kosong'}
							class:is-busy={room.status_ruang === 'dipakai'}
							aria-pressed={isSelected}
							aria-label={`${room.kode_ruang} ${room.nama_ruang}, status ${room.status_ruang}, kapasitas ${room.kapasitas} kursi`}
							onclick={() => onselectroom?.(room)}
						>
							<span class="room-pin__top">
								<span class="room-pin__code font-mono">{room.kode_ruang}</span>
								<span class="room-pin__status">
									{room.status_ruang === 'kosong' ? 'Kosong' : 'Dipakai'}
								</span>
							</span>
							<span class="room-pin__name">{room.nama_ruang}</span>
							<span class="room-pin__meta font-mono">
								<span>{room.kapasitas} kursi</span>
								{#if room.ramah_difabel}
									<span class="a11y-flag">Aksesibel</span>
								{/if}
								{#if room.jumlah_ulasan > 0}
									<span>★ {room.avg_rating}</span>
								{/if}
							</span>
						</button>
					</div>
				{/each}
			</div>
		</div>
	{/key}
</div>

<style>
	.iso-stage {
		display: flex;
		flex-direction: column;
		gap: 12px;
		background-color: var(--bg-surface);
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-lg);
		padding: 18px;
	}

	.iso-stage__meta {
		display: flex;
		align-items: flex-end;
		justify-content: space-between;
		flex-wrap: wrap;
		gap: 12px;
	}

	.iso-stage__title {
		font-size: 1.2rem;
		margin-top: 4px;
	}

	.iso-stage__legend {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 12px;
		font-size: 0.8rem;
		color: var(--text-muted);
	}

	.legend-item {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		font-weight: 500;
	}

	.swatch {
		display: inline-block;
		width: 10px;
		height: 10px;
		border-radius: 2px;
	}

	.swatch--open {
		background-color: var(--state-open);
	}

	.swatch--busy {
		background-color: var(--state-busy);
	}

	.swatch--a11y {
		background-color: var(--state-a11y);
	}

	.iso-viewport {
		position: relative;
		width: 100%;
		aspect-ratio: 960 / 560;
		min-height: 300px;
		background-color: var(--bg-sunken);
		border-radius: var(--radius-md);
		border: 1px solid var(--border-subtle);
		overflow: hidden;
		animation: floor-enter 240ms cubic-bezier(0.22, 1, 0.36, 1) both;
	}

	.iso-svg {
		width: 100%;
		height: 100%;
		display: block;
	}

	.iso-room-group {
		transition: opacity 180ms ease;
	}

	.iso-room-group.is-dimmed,
	.room-node.is-dimmed {
		opacity: 0.35;
	}

	.iso-overlay {
		position: absolute;
		inset: 0;
		pointer-events: none;
	}

	.room-node {
		position: absolute;
		transform: translate(-50%, -50%);
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 6px;
		pointer-events: auto;
		z-index: 2;
		transition: opacity 180ms ease;
	}

	.room-pin {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 3px;
		min-width: 152px;
		max-width: 204px;
		min-height: 44px;
		padding: 8px 11px;
		border-radius: var(--radius-sm);
		background-color: var(--bg-surface);
		border: 1.5px solid var(--border-strong);
		color: var(--text-primary);
		font-family: var(--font-sans);
		text-align: left;
		transition: transform 150ms cubic-bezier(0.22, 1, 0.36, 1), border-color 150ms ease;
	}

	.room-pin:hover {
		transform: translateY(-3px);
		border-color: var(--brand-cobalt);
	}

	.room-pin.is-selected {
		border-color: var(--accent-terracotta);
		border-width: 2px;
		transform: translateY(-4px);
		box-shadow: var(--shadow-drawer);
	}

	.room-pin__top {
		width: 100%;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
	}

	.room-pin__code {
		font-size: 0.75rem;
		font-weight: 700;
		color: var(--text-primary);
	}

	.room-pin__status {
		font-size: 0.68rem;
		font-weight: 700;
		padding: 1px 6px;
		border-radius: var(--radius-xs);
	}

	.room-pin.is-open .room-pin__status {
		background-color: var(--state-open-bg);
		color: var(--state-open);
	}

	.room-pin.is-busy .room-pin__status {
		background-color: var(--state-busy-bg);
		color: var(--state-busy);
	}

	.room-pin__name {
		font-size: 0.8rem;
		font-weight: 600;
		line-height: 1.25;
		display: -webkit-box;
		-webkit-line-clamp: 1;
		line-clamp: 1;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}

	.room-pin__meta {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 6px;
		font-size: 0.68rem;
		color: var(--text-muted);
	}

	.a11y-flag {
		color: var(--state-a11y);
		font-weight: 600;
	}

	.room-avatars {
		display: flex;
		align-items: flex-end;
		gap: 6px;
	}

	.occupant-chip {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 3px;
	}

	.occupant-bubble {
		max-width: 144px;
		padding: 3px 8px;
		border-radius: var(--radius-sm);
		background-color: var(--bg-surface);
		border: 1px solid var(--brand-cobalt);
		color: var(--text-primary);
		font-size: 0.68rem;
		font-weight: 600;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.occupant-body {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		padding: 2px 6px 2px 2px;
		border-radius: var(--radius-sm);
		background-color: var(--bg-surface);
		border: 1px solid var(--border-subtle);
	}

	.occupant-name {
		font-size: 0.68rem;
		font-weight: 600;
		max-width: 68px;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.occupant-more {
		padding: 4px 6px;
		border-radius: var(--radius-xs);
		background-color: var(--brand-cobalt-soft);
		color: var(--brand-cobalt);
		font-size: 0.68rem;
		font-weight: 600;
	}

	.is-compact .room-pin {
		min-width: 124px;
		padding: 6px 9px;
	}

	.is-compact .room-pin__name {
		display: none;
	}

	@keyframes floor-enter {
		from {
			opacity: 0;
			transform: translateY(10px);
		}
		to {
			opacity: 1;
			transform: translateY(0);
		}
	}

	@media (max-width: 720px) {
		.iso-viewport {
			aspect-ratio: auto;
			min-height: 390px;
		}

		.iso-svg {
			height: 220px;
			object-fit: cover;
		}

		.iso-overlay {
			position: static;
			display: grid;
			grid-template-columns: 1fr;
			gap: 8px;
			padding: 0 10px 10px;
		}

		.room-node {
			position: static;
			transform: none;
			align-items: stretch;
		}

		.room-pin {
			max-width: none;
			width: 100%;
		}
	}
</style>
