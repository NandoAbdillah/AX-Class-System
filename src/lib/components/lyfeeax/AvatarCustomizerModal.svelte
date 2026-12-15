<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { assetsForGender } from '#lib/studio/data/assetManifest.ts';
	import {
		ACCESSORY_ITEMS,
		ANGLE_ITEMS,
		EXPRESSION_ITEMS,
		GENDERS,
		GLASSES_ITEMS,
		HAIR_COLORS,
		HAIR_ITEMS,
		OUTFIT_ITEMS,
		PROP_ITEMS,
		randomAvatarConfig
	} from '#lib/studio/data/avatarCatalog.ts';
	import { exportAvatarPng } from '#lib/studio/components/avatar/exporters.ts';
	import { DEFAULT_AVATAR } from '#lib/studio/stores/studio.svelte.ts';
	import type { AvatarConfig } from '#lib/studio/types.ts';
	import ChibiMiniAvatar from './ChibiMiniAvatar.svelte';

	const preloadedSrcs = new Set<string>();

	interface Props {
		open?: boolean;
		initialConfig?: Partial<AvatarConfig> | Record<string, unknown> | null;
		isLoggedIn?: boolean;
		onclose?: () => void;
		onsaved?: (config: AvatarConfig) => void;
	}

	let {
		open = false,
		initialConfig = null,
		isLoggedIn = false,
		onclose,
		onsaved
	}: Props = $props();

	let dialogEl = $state<HTMLDialogElement>();
	let draft = $state<AvatarConfig>({ ...DEFAULT_AVATAR });
	let saving = $state(false);
	let exporting = $state(false);
	let feedback = $state('');

	$effect(() => {
		if (open) {
			draft = {
				...DEFAULT_AVATAR,
				...(initialConfig && typeof initialConfig === 'object'
					? (initialConfig as Partial<AvatarConfig>)
					: {})
			};
			feedback = '';
		}
	});

	$effect(() => {
		if (!open || typeof Image === 'undefined') return;
		for (const asset of assetsForGender(draft.gender)) {
			if (asset.kind !== 'image' || preloadedSrcs.has(asset.src)) continue;
			preloadedSrcs.add(asset.src);
			const img = new Image();
			img.decoding = 'async';
			img.src = asset.src;
		}
	});

	$effect(() => {
		const el = dialogEl;
		if (!el) return;
		if (open && !el.open) {
			el.showModal();
		} else if (!open && el.open) {
			el.close();
		}
	});

	function persistLocal(cfg: AvatarConfig) {
		try {
			localStorage.setItem('lyfeeax-avatar', JSON.stringify(cfg));
		} catch {}
	}

	async function handleExportPng() {
		if (exporting) return;
		exporting = true;
		try {
			await exportAvatarPng(draft);
			feedback = 'PNG karakter berhasil diunduh (1024x1536).';
		} catch {
			feedback = 'Gagal mengekspor PNG karakter.';
		} finally {
			exporting = false;
		}
	}

	function handleSaveGuest() {
		persistLocal(draft);
		onsaved?.(draft);
		dialogEl?.close();
	}

	async function handleSaveProfile() {
		if (saving) return;
		saving = true;
		feedback = '';
		try {
			const res = await fetch('/api/avatar', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ avatar_config: draft })
			});
			if (!res.ok) {
				feedback = 'Gagal menyimpan tampilan avatar.';
				return;
			}
			persistLocal(draft);
			onsaved?.(draft);
			await invalidateAll();
			dialogEl?.close();
		} catch {
			feedback = 'Gagal menyimpan tampilan avatar.';
		} finally {
			saving = false;
		}
	}

	function handleDialogClick(event: MouseEvent) {
		const el = dialogEl;
		if (!el || event.target !== el) return;
		const r = el.getBoundingClientRect();
		if (
			event.clientX < r.left ||
			event.clientX > r.right ||
			event.clientY < r.top ||
			event.clientY > r.bottom
		) {
			el.close();
		}
	}
</script>

<dialog
	bind:this={dialogEl}
	class="av-modal w-[min(840px,calc(100vw-24px))] max-h-[min(88vh,740px)] m-auto p-5 sm:p-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[var(--shadow-drawer)]"
	aria-labelledby="av-modal-title"
	onclick={handleDialogClick}
	onclose={() => onclose?.()}
>
	<div class="flex items-start justify-between gap-3 pb-3.5 border-b border-[var(--border-subtle)]">
		<div>
			<h2 id="av-modal-title" class="text-xl font-bold tracking-tight">Kustomisasi Karakter Mahasiswa</h2>
			<p class="mt-0.5 text-[0.85rem] text-[var(--text-muted)]">
				Karakter ini tampil di dalam ruangan saat Anda melakukan QR Check-in dan di AX Feed.
			</p>
		</div>
		<button type="button" class="btn btn-outline btn-sm shrink-0" onclick={() => dialogEl?.close()}>
			Tutup
		</button>
	</div>

	<div class="av-modal__grid grid grid-cols-1 md:grid-cols-[248px_minmax(0,1fr)] gap-5 py-4">
		<div class="flex flex-col items-center gap-2.5">
			<div class="av-preview__stage w-full grid place-items-center p-3 rounded-xl bg-[var(--bg-sunken)] border border-[var(--border-subtle)]">
				<ChibiMiniAvatar
					config={draft}
					size={180}
					cropBust={false}
					eager={true}
					label={`Preview karakter ${draft.gender} pakaian ${draft.outfit}`}
				/>
			</div>
			<div class="flex flex-wrap justify-center gap-1.5" role="group" aria-label="Sudut pandang karakter">
				{#each ANGLE_ITEMS as angle (angle.id)}
					<button
						type="button"
						class="chip-btn"
						class:active={draft.viewAngle === angle.id}
						aria-pressed={draft.viewAngle === angle.id}
						onclick={() => (draft = { ...draft, viewAngle: angle.id })}
					>
						{angle.label}
					</button>
				{/each}
			</div>
			<div class="flex flex-wrap justify-center gap-1.5">
				<button
					type="button"
					class="btn btn-outline btn-sm"
					onclick={() => (draft = randomAvatarConfig(draft))}
				>
					Acak Kombinasi
				</button>
				<button
					type="button"
					class="btn btn-outline btn-sm"
					disabled={exporting}
					onclick={handleExportPng}
				>
					{exporting ? 'Merender...' : 'Unduh PNG'}
				</button>
			</div>
		</div>

		<div class="av-controls flex flex-col gap-3.5 overflow-y-auto max-h-[430px] pr-1">
			<div class="control-group">
				<span class="control-label">Karakter Dasar</span>
				<div class="chip-row">
					{#each GENDERS as g (g.id)}
						<button
							type="button"
							class="chip-btn"
							class:active={draft.gender === g.id}
							onclick={() => (draft = { ...draft, gender: g.id })}
						>
							{g.id === 'female' ? 'Mahasiswi' : 'Mahasiswa'}
						</button>
					{/each}
				</div>
			</div>

			<div class="control-group">
				<span class="control-label">Seragam &amp; Pakaian</span>
				<div class="chip-row">
					{#each OUTFIT_ITEMS as item (item.id)}
						<button
							type="button"
							class="chip-btn"
							class:active={draft.outfit === item.id}
							onclick={() => (draft = { ...draft, outfit: item.id })}
						>
							{item.label}
						</button>
					{/each}
				</div>
			</div>

			<div class="control-group">
				<span class="control-label">Ekspresi Wajah</span>
				<div class="chip-row">
					{#each EXPRESSION_ITEMS as item (item.id)}
						<button
							type="button"
							class="chip-btn"
							class:active={draft.expression === item.id}
							onclick={() => (draft = { ...draft, expression: item.id })}
						>
							{item.label}
						</button>
					{/each}
				</div>
			</div>

			<div class="control-group">
				<span class="control-label">Gaya &amp; Warna Rambut</span>
				<div class="chip-row">
					{#each HAIR_ITEMS as item (item.id)}
						<button
							type="button"
							class="chip-btn"
							class:active={draft.hairStyle === item.id}
							onclick={() => (draft = { ...draft, hairStyle: item.id })}
						>
							{item.label}
						</button>
					{/each}
				</div>
				{#if draft.hairStyle !== 'natural'}
					<div class="color-row" role="group" aria-label="Warna rambut">
						{#each HAIR_COLORS as c (c.value)}
							<button
								type="button"
								class="color-dot"
								class:active={draft.hairColor === c.value}
								style:background-color={c.value}
								aria-label={c.label}
								onclick={() => (draft = { ...draft, hairColor: c.value })}
							></button>
						{/each}
					</div>
				{/if}
			</div>

			<div class="control-group">
				<span class="control-label">Kacamata &amp; Aksesori Kampus</span>
				<div class="chip-row">
					{#each GLASSES_ITEMS as item (item.id)}
						<button
							type="button"
							class="chip-btn"
							class:active={draft.glasses === item.id}
							onclick={() => (draft = { ...draft, glasses: item.id })}
						>
							{item.id === 'none' ? 'Tanpa Kacamata' : item.label}
						</button>
					{/each}
				</div>
				<div class="chip-row">
					{#each ACCESSORY_ITEMS as item (item.id)}
						<button
							type="button"
							class="chip-btn"
							class:active={draft.accessory === item.id}
							onclick={() => (draft = { ...draft, accessory: item.id })}
						>
							{item.id === 'none' ? 'Tanpa Aksesori' : item.label}
						</button>
					{/each}
				</div>
			</div>

			<div class="control-group">
				<span class="control-label">Properti Tangan</span>
				<div class="chip-row">
					{#each PROP_ITEMS as item (item.id)}
						<button
							type="button"
							class="chip-btn"
							class:active={draft.prop === item.id}
							onclick={() => (draft = { ...draft, prop: item.id })}
						>
							{item.id === 'none' ? 'Kosong' : item.label}
						</button>
					{/each}
				</div>
			</div>
		</div>
	</div>

	{#if feedback}
		<p class="av-feedback" role="status">{feedback}</p>
	{/if}

	<div class="av-modal__foot">
		{#if isLoggedIn}
			<button type="button" class="btn btn-primary" disabled={saving} onclick={handleSaveProfile}>
				{saving ? 'Menyimpan...' : 'Simpan Avatar ke Profil'}
			</button>
		{:else}
			<button type="button" class="btn btn-primary" onclick={handleSaveGuest}>
				Simpan Avatar Lokal
			</button>
		{/if}
	</div>
</dialog>

<style>
	.av-modal::backdrop {
		background: rgba(11, 16, 27, 0.65);
	}

	.av-preview__stage {
		contain: layout style paint;
	}

	.control-group {
		display: flex;
		flex-direction: column;
		gap: 6px;
	}

	.control-label {
		font-size: 0.8rem;
		font-weight: 700;
		color: var(--text-secondary);
	}

	.chip-row {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
	}

	.chip-btn {
		min-height: 36px;
		padding: 6px 11px;
		border-radius: var(--radius-sm);
		border: 1px solid var(--border-subtle);
		background-color: var(--bg-sunken);
		color: var(--text-primary);
		font-family: inherit;
		font-size: 0.8rem;
		font-weight: 600;
		transition:
			background-color 140ms ease,
			border-color 140ms ease,
			color 140ms ease;
	}

	.chip-btn:hover:not(.active) {
		border-color: var(--border-strong);
	}

	.chip-btn.active {
		background-color: var(--brand-cobalt);
		border-color: var(--brand-cobalt);
		color: #ffffff;
	}

	:global([data-theme='dark']) .chip-btn.active {
		color: #0b101b;
	}

	.color-row {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		margin-top: 4px;
	}

	.color-dot {
		width: 28px;
		height: 28px;
		border-radius: 50%;
		border: 2px solid var(--border-subtle);
	}

	.color-dot.active {
		outline: 2.5px solid var(--accent-terracotta);
		outline-offset: 2px;
	}

	.av-feedback {
		margin-bottom: 12px;
		padding: 10px 12px;
		border-radius: var(--radius-sm);
		background-color: var(--state-open-bg);
		color: var(--state-open);
		font-size: 0.84rem;
		font-weight: 600;
	}

	.av-modal__foot {
		display: flex;
		justify-content: flex-end;
		padding-top: 12px;
		border-top: 1px solid var(--border-subtle);
	}
</style>
