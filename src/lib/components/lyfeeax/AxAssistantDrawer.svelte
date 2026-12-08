<script lang="ts">
	interface Suggestion {
		id_ruang: number;
		kode_ruang: string;
		nama_ruang: string;
		lantai: number;
		kapasitas: number;
		tipe_ruang: string;
	}

	interface ChatMessage {
		id: number;
		role: 'user' | 'assistant';
		text: string;
		suggestions?: Suggestion[];
	}

	interface Props {
		onpickroom?: (room: Suggestion) => void;
	}

	let { onpickroom }: Props = $props();

	let open = $state(false);
	let query = $state('');
	let loading = $state(false);
	let nextId = 2;
	let messages = $state<ChatMessage[]>([
		{
			id: 1,
			role: 'assistant',
			text: 'Tanyakan ruang kosong berdasarkan lantai, kapasitas, akses kursi roda, atau sewa Auditorium A10.'
		}
	]);

	const QUICK_PROMPTS = [
		'Ruang kosong Lantai 1 ramah kursi roda',
		'Lab komputer kosong sekarang',
		'Info sewa Auditorium A10'
	];

	async function ask(text: string) {
		const clean = text.trim();
		if (!clean || loading) return;
		messages = [...messages, { id: nextId++, role: 'user', text: clean }];
		query = '';
		loading = true;

		try {
			const res = await fetch('/api/assistant', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ query: clean })
			});
			const data = await res.json();
			messages = [
				...messages,
				{
					id: nextId++,
					role: 'assistant',
					text: data.reply || 'Tidak dapat memuat jawaban saat ini.',
					suggestions: data.suggestions ?? []
				}
			];
		} catch {
			messages = [
				...messages,
				{
					id: nextId++,
					role: 'assistant',
					text: 'Koneksi ke server terputus. Coba ulangi beberapa saat lagi.'
				}
			];
		} finally {
			loading = false;
		}
	}

	function handleKeydown(event: KeyboardEvent) {
		if (event.key === 'Escape' && open) {
			open = false;
		}
	}
</script>

<svelte:window onkeydown={handleKeydown} />

<div class="ax-assist">
	{#if open}
		<section class="ax-assist__panel" aria-label="Asisten Pencari Ruang Gedung A10">
			<header class="ax-assist__head">
				<div>
					<strong class="font-display">Asisten Ruang A10</strong>
					<span class="ax-assist__sub">Data langsung PostgreSQL Gedung A10</span>
				</div>
				<button
					type="button"
					class="ax-assist__close"
					aria-label="Tutup asisten ruang"
					onclick={() => (open = false)}
				>
					Tutup
				</button>
			</header>

			<div class="ax-assist__log" aria-live="polite">
				{#each messages as msg (msg.id)}
					<div class="msg" class:is-user={msg.role === 'user'}>
						<p>{msg.text}</p>
						{#if msg.suggestions && msg.suggestions.length > 0}
							<div class="msg-rooms">
								{#each msg.suggestions as s (s.id_ruang)}
									<button
										type="button"
										class="msg-room-btn"
										onclick={() => onpickroom?.(s)}
									>
										<span class="font-mono">{s.kode_ruang}</span>
										<span>{s.nama_ruang} ({s.kapasitas} kursi)</span>
									</button>
								{/each}
							</div>
						{/if}
					</div>
				{/each}
				{#if loading}
					<p class="msg-loading" role="status">Memeriksa ketersediaan ruang di Gedung A10...</p>
				{/if}
			</div>

			<div class="ax-assist__prompts">
				{#each QUICK_PROMPTS as prompt (prompt)}
					<button type="button" class="prompt-chip" onclick={() => ask(prompt)}>
						{prompt}
					</button>
				{/each}
			</div>

			<form
				class="ax-assist__form"
				onsubmit={(e) => {
					e.preventDefault();
					ask(query);
				}}
			>
				<label for="ax-assist-input" class="sr-only">Cari ruangan Gedung A10</label>
				<input
					id="ax-assist-input"
					type="text"
					bind:value={query}
					placeholder="Contoh: Ruang kosong lantai 3 untuk 40 mhs"
				/>
				<button type="submit" class="btn btn-primary btn-sm" disabled={loading || !query.trim()}>
					Cari
				</button>
			</form>
		</section>
	{/if}

	<button
		type="button"
		class="ax-assist__fab btn btn-secondary"
		aria-expanded={open}
		onclick={() => (open = !open)}
	>
		{open ? 'Tutup Asisten' : 'Cari Ruang Cepat'}
	</button>
</div>

<style>
	.ax-assist {
		position: fixed;
		right: 20px;
		bottom: 20px;
		z-index: 70;
		display: flex;
		flex-direction: column;
		align-items: flex-end;
		gap: 10px;
	}

	.ax-assist__panel {
		width: min(370px, calc(100vw - 32px));
		background-color: var(--bg-surface);
		border: 1px solid var(--border-strong);
		border-radius: var(--radius-lg);
		box-shadow: var(--shadow-drawer);
		display: flex;
		flex-direction: column;
		overflow: hidden;
	}

	.ax-assist__head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		padding: 12px 14px;
		background-color: var(--bg-sunken);
		border-bottom: 1px solid var(--border-subtle);
	}

	.ax-assist__head strong {
		display: block;
		font-size: 0.95rem;
	}

	.ax-assist__sub {
		font-size: 0.72rem;
		color: var(--text-muted);
	}

	.ax-assist__close {
		min-height: 36px;
		padding: 4px 10px;
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-sm);
		background: var(--bg-surface);
		color: var(--text-primary);
		font-family: inherit;
		font-size: 0.78rem;
		font-weight: 600;
	}

	.ax-assist__log {
		display: flex;
		flex-direction: column;
		gap: 10px;
		max-height: 260px;
		overflow-y: auto;
		padding: 12px 14px;
	}

	.msg {
		padding: 9px 11px;
		border-radius: var(--radius-sm);
		background-color: var(--bg-sunken);
		font-size: 0.84rem;
		line-height: 1.45;
	}

	.msg.is-user {
		align-self: flex-end;
		background-color: var(--brand-cobalt-soft);
		color: var(--brand-cobalt);
		font-weight: 600;
	}

	.msg-rooms {
		display: flex;
		flex-direction: column;
		gap: 6px;
		margin-top: 8px;
	}

	.msg-room-btn {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		min-height: 38px;
		padding: 6px 10px;
		border-radius: var(--radius-xs);
		border: 1px solid var(--border-subtle);
		background-color: var(--bg-surface);
		color: var(--text-primary);
		font-family: inherit;
		font-size: 0.76rem;
		font-weight: 600;
		text-align: left;
	}

	.msg-room-btn:hover {
		border-color: var(--accent-terracotta);
	}

	.msg-loading {
		font-size: 0.8rem;
		color: var(--text-muted);
	}

	.ax-assist__prompts {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
		padding: 0 14px 10px;
	}

	.prompt-chip {
		padding: 4px 9px;
		border-radius: var(--radius-xs);
		border: 1px solid var(--border-subtle);
		background-color: var(--bg-sunken);
		color: var(--text-secondary);
		font-family: inherit;
		font-size: 0.72rem;
		font-weight: 600;
	}

	.prompt-chip:hover {
		border-color: var(--brand-cobalt);
		color: var(--brand-cobalt);
	}

	.ax-assist__form {
		display: flex;
		gap: 8px;
		padding: 10px 14px;
		border-top: 1px solid var(--border-subtle);
	}

	.ax-assist__form input {
		flex: 1;
		min-height: 40px;
		padding: 8px 10px;
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-sm);
		background-color: var(--bg-surface);
		color: var(--text-primary);
		font-family: inherit;
		font-size: 0.84rem;
	}

	.ax-assist__fab {
		box-shadow: var(--shadow-drawer);
	}

	.sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip: rect(0 0 0 0);
		white-space: nowrap;
	}
</style>
