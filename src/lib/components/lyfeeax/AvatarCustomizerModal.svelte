<script lang="ts">
	import { invalidateAll } from '$app/navigation';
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
	class="av-modal"
	aria-labelledby="av-modal-title"
	onclick={handleDialogClick}
	onclose={() => onclose?.()}
>
	<div class="av-modal__head">
		<div>
			<h2 id="av-modal-title">Kustomisasi Karakter Mahasiswa</h2>
			<p class="av-modal__sub">
				Karakter ini tampil di dalam ruangan saat Anda melakukan QR Check-in dan di AX Feed.
			</p>
		</div>
		<button type="button" class="btn btn-outline btn-sm" onclick={() => dialogEl?.close()}>
			Tutup
		</button>
	</div>

	<div class="av-modal__grid">
		<div class="av-preview">
			<div class="av-preview__stage">
				<ChibiMiniAvatar
					config={draft}
					size={180}
					cropBust={false}
					label={`Preview karakter ${draft.gender} pakaian ${draft.outfit}`}
				/>
			</div>
			<div class="av-angles" role="group" aria-label="Sudut pandang karakter">
				{#each ANGLE_ITEMS as angle (angle.id)}
					<button
						type="button"
						class="chip-btn"
						class:active={draft.viewAngle === angle.id}
						onclick={() => (draft = { ...draft, viewAngle: angle.id })}
					>
						{angle.label}
					</button>
				{/each}
			</div>
			<div class="av-preview__actions">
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

		<div class="av-controls">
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
	.av-modal {
		width: min(820px, calc(100vw - 24px));
		max-height: min(88vh, 720px);
		margin: auto;
		padding: 22px;
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-lg);
		background-color: var(--bg-surface);
		color: var(--text-primary);
		box-shadow: var(--shadow-drawer);
	}

	.av-modal::backdrop {
		background: rgba(11, 16, 27, 0.65);
	}

	.av-modal__head {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: 12px;
		padding-bottom: 14px;
		border-bottom: 1px solid var(--border-subtle);
	}

	.av-modal__head h2 {
		font-size: 1.25rem;
	}

	.av-modal__sub {
		font-size: 0.85rem;
		color: var(--text-muted);
		margin-top: 2px;
	}

	.av-modal__grid {
		display: grid;
		grid-template-columns: 240px minmax(0, 1fr);
		gap: 20px;
		padding: 18px 0;
	}

	.av-preview {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 10px;
	}

	.av-preview__stage {
		width: 100%;
		display: grid;
		place-items: center;
		padding: 12px;
		border-radius: var(--radius-md);
		background-color: var(--bg-sunken);
		border: 1px solid var(--border-subtle);
	}

	.av-angles,
	.av-preview__actions {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 6px;
	}

	.av-controls {
		display: flex;
		flex-direction: column;
		gap: 14px;
		overflow-y: auto;
		max-height: 430px;
		padding-right: 4px;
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

	@media (max-width: 680px) {
		.av-modal__grid {
			grid-template-columns: 1fr;
		}
	}
</style>
