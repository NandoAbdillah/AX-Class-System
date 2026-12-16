<script lang="ts">
	import { onDestroy, tick } from 'svelte';
	import { campusUi, type CampusAiAction } from '#lib/stores/campusUi.svelte.ts';
	import type { AvatarConfig, ExpressionId } from '#lib/studio/types.ts';
	import { DEFAULT_AVATAR } from '#lib/studio/stores/studio.svelte.ts';
	import { createIndonesianStt, type SttErrorCode, type SttState } from '#lib/voice/indonesianStt.ts';
	import { createIndonesianTts, type TtsProgress, type TtsStatus } from '#lib/voice/indonesianTts.ts';
	import ChibiMiniAvatar from './ChibiMiniAvatar.svelte';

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

	const tts = createIndonesianTts();
	const stt = createIndonesianStt();

	let query = $state('');
	let loading = $state(false);
	let autoSpeak = $state(true);
	let continuousVoice = $state(false);
	let sttState = $state<SttState>('idle');
	let interimTranscript = $state('');
	let ttsStatus = $state<TtsStatus>('idle');
	let ttsProgress = $state<TtsProgress | null>(null);
	let activeTtsMessageId = $state<number | null>(null);
	let blockedReplayMessage = $state<ChatMessage | null>(null);
	let voiceNotice = $state<{ code: string; message: string } | null>(null);
	let voiceLevel = $state(0);
	let replyEmotion = $state<ExpressionId>('happy');
	let logEl = $state<HTMLDivElement | null>(null);

	let nextId = 2;
	let speakSeq = 0;
	let destroyed = false;
	let liveTurnTimer: ReturnType<typeof setTimeout> | undefined;

	let messages = $state<ChatMessage[]>([
		{
			id: 1,
			role: 'assistant',
			text: 'Hai! Aku siap bantu cek ruang kosong Gedung A10, rute kursi roda, atau sewa Auditorium. Mau cari lantai berapa?'
		}
	]);

	const QUICK_PROMPTS = [
		'Ruang kosong Lantai 1 ramah kursi roda',
		'Lab komputer kosong sekarang',
		'Info sewa Auditorium A10'
	];

	const isTtsActive = $derived(
		ttsStatus === 'loading-model' || ttsStatus === 'synthesizing' || ttsStatus === 'speaking'
	);

	const activeExpression = $derived.by<ExpressionId>(() => {
		if (ttsStatus === 'speaking') return voiceLevel > 0.14 ? 'talking' : 'happy';
		if (sttState === 'listening') return 'surprised';
		if (loading || ttsStatus === 'synthesizing' || ttsStatus === 'loading-model') return 'thinking';
		return replyEmotion;
	});

	const companionAvatar = $derived.by<AvatarConfig>(() => {
		const gender = campusUi.assistantVoiceGender;
		const userCfg = campusUi.avatarConfig;
		const sameGenderUser = userCfg.gender === gender;
		if (sameGenderUser && campusUi.voiceFollowsAvatar) {
			return {
				...userCfg,
				expression: activeExpression,
				viewAngle: 'front'
			};
		}
		if (gender === 'male') {
			return {
				...DEFAULT_AVATAR,
				gender: 'male',
				outfit: 'informatics-pdh',
				hairStyle: 'spiky',
				hairColor: '#1B1F2A',
				glasses: 'slim-black',
				accessory: 'lanyard',
				prop: 'laptop',
				expression: activeExpression,
				viewAngle: 'front'
			};
		}
		return {
			...DEFAULT_AVATAR,
			gender: 'female',
			outfit: 'almamater',
			hairStyle: 'side-swept',
			hairColor: '#4E3D36',
			glasses: 'none',
			accessory: 'headset',
			prop: 'none',
			expression: activeExpression,
			viewAngle: 'front'
		};
	});

	const activePersonaName = $derived(campusUi.assistantVoiceGender === 'male' ? 'Axa' : 'Lyfee');

	function clearLiveTurnTimer() {
		if (liveTurnTimer !== undefined) {
			clearTimeout(liveTurnTimer);
			liveTurnTimer = undefined;
		}
	}

	function scrollLogToBottom() {
		tick().then(() => {
			if (logEl) {
				logEl.scrollTop = logEl.scrollHeight;
			}
		});
	}

	function stopVoiceOutput() {
		clearLiveTurnTimer();
		speakSeq += 1;
		tts.stop();
		ttsStatus = 'idle';
		ttsProgress = null;
		voiceLevel = 0;
		activeTtsMessageId = null;
	}

	function stopMicInput() {
		clearLiveTurnTimer();
		stt.abort();
		sttState = 'idle';
		interimTranscript = '';
	}

	function closeDrawer() {
		campusUi.assistantOpen = false;
		continuousVoice = false;
		stopMicInput();
		stopVoiceOutput();
		voiceNotice = null;
		blockedReplayMessage = null;
	}

	function startListeningSession() {
		stopVoiceOutput();
		voiceNotice = null;
		blockedReplayMessage = null;
		interimTranscript = '';

		stt.start({
			onStateChange(nextState) {
				sttState = nextState;
				if (nextState === 'idle') {
					interimTranscript = '';
				}
			},
			onInterim(transcript) {
				interimTranscript = transcript;
			},
			onFinal(transcript) {
				interimTranscript = '';
				const clean = transcript.trim();
				if (!clean) return;
				query = clean;
				void ask(clean, { fromVoice: true });
			},
			onError(code: SttErrorCode, message: string) {
				interimTranscript = '';
				continuousVoice = false;
				voiceNotice = { code, message };
			}
		});
	}

	function speakMessage(msg: ChatMessage, mood: 'cheerful' | 'calm' | 'excited' = 'cheerful') {
		if (!tts.isSupported()) {
			voiceNotice = {
				code: 'TTS_UNSUPPORTED',
				message: 'Browser ini belum mendukung pemutaran suara WebAssembly. Jawaban teks tetap tampil di atas.'
			};
			return;
		}

		const token = ++speakSeq;
		clearLiveTurnTimer();
		voiceNotice = null;
		blockedReplayMessage = null;
		activeTtsMessageId = msg.id;
		ttsProgress = null;

		let didStartSpeaking = false;

		void tts.speak(msg.text, {
			messageId: msg.id,
			voiceGender: campusUi.assistantVoiceGender,
			mood,
			onLevel(rms) {
				if (token !== speakSeq) return;
				voiceLevel = rms;
			},
			onStateChange(status, detail) {
				if (token !== speakSeq) return;
				ttsStatus = status;
				if (status === 'speaking') {
					didStartSpeaking = true;
				}

				if (status === 'idle') {
					activeTtsMessageId = null;
					ttsProgress = null;
					voiceLevel = 0;
					if (didStartSpeaking && continuousVoice && campusUi.assistantOpen && !destroyed && sttState === 'idle') {
						clearLiveTurnTimer();
						liveTurnTimer = setTimeout(() => {
							if (continuousVoice && campusUi.assistantOpen && !loading && sttState === 'idle') {
								startListeningSession();
							}
						}, 380);
					}
					return;
				}

				if (status === 'error') {
					activeTtsMessageId = null;
					ttsProgress = null;
					voiceLevel = 0;
					continuousVoice = false;
					if (detail === 'AUTOPLAY_BLOCKED') {
						blockedReplayMessage = msg;
						voiceNotice = {
							code: 'AUTOPLAY_BLOCKED',
							message: 'Pemutaran otomatis ditahan browser. Tekan Putar Suara untuk mendengarkan jawaban.'
						};
					} else {
						voiceNotice = {
							code: 'TTS_ERROR',
							message: detail
								? `Suara alami gagal diputar (${detail}). Jawaban teks tetap tersedia.`
								: 'Suara alami gagal diputar saat ini. Jawaban teks tetap tersedia.'
						};
					}
				}
			},
			onProgress(progress) {
				if (token !== speakSeq) return;
				ttsProgress = progress;
			},
			onAudioReady(wavBuffer, sampleRate) {
				if (typeof window !== 'undefined') {
					window.dispatchEvent(
						new CustomEvent('lyfeeax:tts-audio', {
							detail: { messageId: msg.id, wavBuffer, sampleRate }
						})
					);
				}
			}
		});
	}

	async function ask(text: string, options?: { fromVoice?: boolean }) {
		const clean = text.trim();
		if (!clean || loading) return;

		const history = messages
			.filter((m) => m.id !== 1)
			.slice(-6)
			.map((m) => ({ role: m.role, text: m.text }));

		voiceNotice = null;
		blockedReplayMessage = null;
		messages = [...messages, { id: nextId++, role: 'user', text: clean }];
		query = '';
		loading = true;
		scrollLogToBottom();

		try {
			const res = await fetch('/api/assistant', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					query: clean,
					history,
					persona: campusUi.assistantVoiceGender
				})
			});
			const data = await res.json();
			const replyText =
				typeof data?.reply === 'string' && data.reply.trim()
					? data.reply.trim()
					: 'Tidak dapat memuat jawaban saat ini.';

			if (typeof data?.emotion === 'string') {
				replyEmotion = data.emotion as ExpressionId;
			} else {
				replyEmotion = 'happy';
			}

			if (data?.action && typeof data.action === 'object') {
				const act = data.action as CampusAiAction;
				campusUi.dispatchAction(act);
				if (act.type === 'focus_room' && Array.isArray(data?.suggestions) && data.suggestions[0]) {
					onpickroom?.(data.suggestions[0]);
				}
			}

			const assistantMessage: ChatMessage = {
				id: nextId++,
				role: 'assistant',
				text: replyText,
				suggestions: Array.isArray(data?.suggestions) ? data.suggestions : []
			};
			messages = [...messages, assistantMessage];
			scrollLogToBottom();

			if (!destroyed && campusUi.assistantOpen && autoSpeak && tts.isSupported()) {
				const mood = options?.fromVoice || replyEmotion === 'happy' ? 'cheerful' : 'calm';
				speakMessage(assistantMessage, mood);
			}
		} catch {
			replyEmotion = 'sad';
			const fallbackMsg: ChatMessage = {
				id: nextId++,
				role: 'assistant',
				text: 'Koneksi ke server terputus. Coba ulangi beberapa saat lagi.'
			};
			messages = [...messages, fallbackMsg];
			scrollLogToBottom();
		} finally {
			loading = false;
		}
	}

	function handlePromptClick(prompt: string) {
		tts.unlockAudio();
		stopMicInput();
		stopVoiceOutput();
		void ask(prompt);
	}

	function handleFormSubmit(event: SubmitEvent) {
		event.preventDefault();
		tts.unlockAudio();
		stopMicInput();
		stopVoiceOutput();
		void ask(query);
	}

	function handleMicToggle() {
		tts.unlockAudio();
		if (sttState === 'listening') {
			stt.stop();
			return;
		}
		startListeningSession();
	}

	function handleLiveConversationToggle() {
		tts.unlockAudio();
		const next = !continuousVoice;
		continuousVoice = next;
		if (next) {
			autoSpeak = true;
			if (sttState === 'idle' && !isTtsActive && !loading) {
				startListeningSession();
			}
		} else {
			stopMicInput();
		}
	}

	function handleVoiceGenderSelect(gender: 'female' | 'male') {
		tts.unlockAudio();
		campusUi.voiceFollowsAvatar = false;
		campusUi.assistantVoiceGender = gender;
		if (isTtsActive) stopVoiceOutput();
	}

	function handleSyncWithAvatar() {
		tts.unlockAudio();
		campusUi.voiceFollowsAvatar = !campusUi.voiceFollowsAvatar;
	}

	function handleMessageSpeaker(msg: ChatMessage) {
		tts.unlockAudio();
		if (activeTtsMessageId === msg.id && isTtsActive) {
			stopVoiceOutput();
			return;
		}
		stopMicInput();
		speakMessage(msg, 'cheerful');
	}

	function handleToggleAutoSpeak() {
		autoSpeak = !autoSpeak;
		if (!autoSpeak) {
			continuousVoice = false;
			if (isTtsActive) stopVoiceOutput();
		}
	}

	function handlePickRoom(s: Suggestion) {
		onpickroom?.(s);
		campusUi.dispatchAction({
			type: 'focus_room',
			kode_ruang: s.kode_ruang,
			lantai: s.lantai,
			tipe_ruang: s.tipe_ruang
		});
	}

	function handleKeydown(event: KeyboardEvent) {
		if (event.key === 'Escape' && campusUi.assistantOpen) {
			closeDrawer();
		}
	}

	onDestroy(() => {
		destroyed = true;
		clearLiveTurnTimer();
		stt.abort();
		tts.stop();
	});
</script>

<svelte:window onkeydown={handleKeydown} />

<div class="ax-assist">
	{#if campusUi.assistantOpen}
		<section class="ax-assist__panel" aria-label="Asisten Pencari Ruang Gedung A10">
			<header class="ax-assist__head">
				<div class="ax-assist__companion">
					<div class="companion-portrait" class:is-talking={ttsStatus === 'speaking'}>
						<ChibiMiniAvatar
							config={companionAvatar}
							size={52}
							cropBust={true}
							eager={true}
							label={`Avatar asisten ${activePersonaName}`}
						/>
					</div>
					<div class="ax-assist__title-wrap">
						<strong class="font-display">Asisten Ruang A10 ({activePersonaName})</strong>
						<span class="ax-assist__sub">
							{ttsStatus === 'speaking'
								? 'Sedang berbicara interaktif...'
								: loading
									? 'Mencari info Gedung A10...'
									: 'Suara natural & kendali denah 3D'}
						</span>
						<div class="voice-meter" aria-hidden="true">
							{#each [0.55, 0.9, 1, 0.8, 0.5] as weight, i (i)}
								<span
									class="voice-meter__bar"
									style:transform={`scaleY(${ttsStatus === 'speaking' ? Math.max(0.22, Math.min(1, 0.25 + voiceLevel * weight * 1.4)) : 0.2})`}
								></span>
							{/each}
						</div>
					</div>
				</div>

				<div class="ax-assist__head-actions">
					<button
						type="button"
						class="voice-toggle"
						aria-pressed={autoSpeak}
						onclick={handleToggleAutoSpeak}
					>
						<span>Suara Otomatis</span>
						<span class="voice-toggle__state">{autoSpeak ? 'Aktif' : 'Mati'}</span>
					</button>
					<button
						type="button"
						class="voice-toggle"
						aria-pressed={continuousVoice}
						onclick={handleLiveConversationToggle}
					>
						<span>Ngobrol Live</span>
						<span class="voice-toggle__state">{continuousVoice ? 'On' : 'Off'}</span>
					</button>
					{#if isTtsActive}
						<button
							type="button"
							class="voice-stop"
							onclick={stopVoiceOutput}
						>
							Hentikan Suara
						</button>
					{/if}
					<button
						type="button"
						class="ax-assist__close"
						aria-label="Tutup asisten ruang"
						onclick={closeDrawer}
					>
						Tutup
					</button>
				</div>

				<div class="persona-bar" role="group" aria-label="Pilih karakter suara AI">
					<button
						type="button"
						class="persona-pill"
						aria-pressed={campusUi.assistantVoiceGender === 'female'}
						onclick={() => handleVoiceGenderSelect('female')}
					>
						Suara Cewek (Lyfee)
					</button>
					<button
						type="button"
						class="persona-pill"
						aria-pressed={campusUi.assistantVoiceGender === 'male'}
						onclick={() => handleVoiceGenderSelect('male')}
					>
						Suara Cowok (Axa)
					</button>
					<button
						type="button"
						class="persona-sync"
						aria-pressed={campusUi.voiceFollowsAvatar}
						onclick={handleSyncWithAvatar}
						title="Samakan suara AI dengan karakter Chibi yang aktif"
					>
						Ikuti Chibi
					</button>
				</div>
			</header>

			{#if sttState === 'listening'}
				<div class="voice-banner voice-banner--listening" role="status" aria-live="polite">
					<span class="listening-dot" aria-hidden="true"></span>
					<span class="voice-banner__text">
						{#if interimTranscript}
							Mendengarkan: "{interimTranscript}"
						{:else}
							Mendengarkan: silakan ucapkan pertanyaan Anda...
						{/if}
					</span>
				</div>
			{:else if ttsStatus === 'loading-model' || ttsStatus === 'synthesizing'}
				<div class="voice-banner voice-banner--tts" role="status" aria-live="polite">
					<div class="voice-banner__row">
						<span class="voice-banner__text">
							{#if ttsStatus === 'loading-model'}
								Menyiapkan suara alami Indonesia...
								{ttsProgress?.percent !== undefined ? `${ttsProgress.percent}%` : ''}
							{:else}
								Menyiapkan suara {activePersonaName}...
							{/if}
						</span>
					</div>
					<div class="tts-progress" aria-hidden="true">
						<div
							class="tts-progress__fill"
							style:width={`${ttsStatus === 'synthesizing' ? 88 : (ttsProgress?.percent ?? 18)}%`}
						></div>
					</div>
				</div>
			{/if}

			{#if voiceNotice}
				<div class="voice-alert" role="alert">
					<p class="voice-alert__text">{voiceNotice.message}</p>
					<div class="voice-alert__actions">
						{#if voiceNotice.code === 'AUTOPLAY_BLOCKED' && blockedReplayMessage}
							{@const targetMsg = blockedReplayMessage}
							<button
								type="button"
								class="voice-alert__btn voice-alert__btn--primary"
								onclick={() => handleMessageSpeaker(targetMsg)}
							>
								Putar Suara
							</button>
						{/if}
						<button
							type="button"
							class="voice-alert__btn"
							aria-label="Tutup pemberitahuan suara"
							onclick={() => {
								voiceNotice = null;
								blockedReplayMessage = null;
							}}
						>
							Tutup
						</button>
					</div>
				</div>
			{/if}

			<div class="ax-assist__log" aria-live="polite" bind:this={logEl}>
				{#each messages as msg (msg.id)}
					<div class="msg" class:is-user={msg.role === 'user'}>
						<p>{msg.text}</p>
						{#if msg.role === 'assistant'}
							{@const speakingThis = activeTtsMessageId === msg.id && isTtsActive}
							<div class="msg-actions">
								<button
									type="button"
									class="msg-speak-btn"
									class:is-active={speakingThis}
									aria-pressed={speakingThis}
									onclick={() => handleMessageSpeaker(msg)}
								>
									<svg
										width="14"
										height="14"
										viewBox="0 0 16 16"
										fill="none"
										stroke="currentColor"
										stroke-width="1.6"
										aria-hidden="true"
									>
										<path d="M2.5 6.2H5.2L9 3V13L5.2 9.8H2.5V6.2Z" />
										<path d="M11.4 5.4C12.3 6.3 12.3 9.7 11.4 10.6" />
										<path d="M13.2 3.7C14.9 5.5 14.9 10.5 13.2 12.3" />
									</svg>
									<span>{speakingThis ? 'Hentikan' : 'Putar Suara'}</span>
								</button>
							</div>
						{/if}
						{#if msg.suggestions && msg.suggestions.length > 0}
							<div class="msg-rooms">
								{#each msg.suggestions as s (s.id_ruang)}
									<button
										type="button"
										class="msg-room-btn"
										onclick={() => handlePickRoom(s)}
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
					<button
						type="button"
						class="prompt-chip"
						disabled={loading}
						onclick={() => handlePromptClick(prompt)}
					>
						{prompt}
					</button>
				{/each}
			</div>

			<form class="ax-assist__form" onsubmit={handleFormSubmit}>
				<label for="ax-assist-input" class="sr-only">Cari ruangan Gedung A10</label>
				<input
					id="ax-assist-input"
					type="text"
					bind:value={query}
					placeholder="Contoh: Ruang kosong lantai 3 untuk 40 mhs"
				/>
				<button
					type="button"
					class="mic-btn"
					class:is-listening={sttState === 'listening'}
					aria-pressed={sttState === 'listening'}
					aria-label={sttState === 'listening' ? 'Selesai merekam suara' : 'Bicara dengan mikrofon'}
					disabled={loading}
					onclick={handleMicToggle}
				>
					<svg
						width="14"
						height="14"
						viewBox="0 0 16 16"
						fill="none"
						stroke="currentColor"
						stroke-width="1.6"
						aria-hidden="true"
					>
						<rect x="5.5" y="1.8" width="5" height="7.5" rx="2.5" />
						<path d="M3.2 7.5C3.2 10.2 5.3 12.1 8 12.1C10.7 12.1 12.8 10.2 12.8 7.5" />
						<path d="M8 12.1V14.4" />
					</svg>
					<span>{sttState === 'listening' ? 'Selesai' : 'Bicara'}</span>
				</button>
				<button type="submit" class="btn btn-primary btn-sm submit-btn" disabled={loading || !query.trim()}>
					Cari
				</button>
			</form>
		</section>
	{/if}

	<button
		type="button"
		class="ax-assist__fab"
		class:is-open={campusUi.assistantOpen}
		class:is-active={ttsStatus === 'speaking' || sttState === 'listening'}
		aria-label={campusUi.assistantOpen ? 'Tutup Asisten' : 'Cari Ruang Cepat'}
		aria-expanded={campusUi.assistantOpen}
		onclick={() => (campusUi.assistantOpen ? closeDrawer() : (campusUi.assistantOpen = true))}
	>
		<span class="ax-fab__portrait" aria-hidden="true">
			<ChibiMiniAvatar
				config={companionAvatar}
				size={36}
				cropBust={true}
				eager={true}
				label={`Ikon asisten ${activePersonaName}`}
			/>
		</span>
		<span class="ax-fab__copy">
			<span class="ax-fab__name">{campusUi.assistantOpen ? 'Tutup Asisten' : `Tanya ${activePersonaName}`}</span>
			<span class="ax-fab__hint font-mono">AI Ruang A10</span>
		</span>
	</button>
</div>

<style>
	.ax-assist {
		position: fixed;
		right: 16px;
		bottom: 16px;
		z-index: 80;
		display: flex;
		flex-direction: column;
		align-items: flex-end;
		gap: 10px;
		max-width: calc(100vw - 24px);
	}

	.ax-assist__panel {
		width: min(430px, calc(100vw - 24px));
		max-height: min(82dvh, 660px);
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
		flex-direction: column;
		gap: 10px;
		padding: 12px 14px;
		background-color: var(--bg-sunken);
		border-bottom: 1px solid var(--border-subtle);
	}

	.ax-assist__companion {
		display: flex;
		align-items: center;
		gap: 10px;
	}

	.companion-portrait {
		border-radius: var(--radius-sm);
		padding: 2px;
		border: 1.5px solid var(--border-subtle);
		background-color: var(--bg-surface);
		transition: border-color 180ms ease;
	}

	.companion-portrait.is-talking {
		border-color: var(--accent-terracotta);
	}

	.ax-assist__title-wrap {
		min-width: 0;
		flex: 1 1 auto;
	}

	.ax-assist__head strong {
		display: block;
		font-size: 0.94rem;
		color: var(--text-primary);
	}

	.ax-assist__sub {
		display: block;
		font-size: 0.74rem;
		color: var(--text-muted);
	}

	.voice-meter {
		display: inline-flex;
		align-items: flex-end;
		gap: 3px;
		height: 14px;
		margin-top: 4px;
	}

	.voice-meter__bar {
		width: 3px;
		height: 14px;
		border-radius: 2px;
		background-color: var(--accent-terracotta);
		transform-origin: bottom center;
		transition: transform 60ms linear;
	}

	.ax-assist__head-actions {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 6px;
	}

	.persona-bar {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
	}

	.persona-pill,
	.persona-sync {
		min-height: 36px;
		padding: 5px 10px;
		border-radius: var(--radius-sm);
		border: 1px solid var(--border-subtle);
		background-color: var(--bg-surface);
		color: var(--text-secondary);
		font-family: inherit;
		font-size: 0.74rem;
		font-weight: 600;
	}

	.persona-pill[aria-pressed='true'] {
		background-color: var(--accent-terracotta);
		border-color: var(--accent-terracotta);
		color: var(--text-on-brand);
	}

	.persona-sync[aria-pressed='true'] {
		background-color: var(--brand-cobalt-soft);
		border-color: var(--brand-cobalt);
		color: var(--brand-cobalt);
	}

	.voice-toggle,
	.voice-stop,
	.ax-assist__close {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		min-height: 36px;
		padding: 5px 10px;
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-sm);
		background-color: var(--bg-surface);
		color: var(--text-primary);
		font-family: inherit;
		font-size: 0.76rem;
		font-weight: 600;
		transition:
			background-color 140ms ease,
			border-color 140ms ease,
			color 140ms ease;
	}

	.voice-toggle:hover,
	.ax-assist__close:hover {
		border-color: var(--border-strong);
		background-color: var(--bg-elevated);
	}

	.voice-toggle[aria-pressed='true'] {
		background-color: var(--brand-cobalt-soft);
		border-color: var(--brand-cobalt);
		color: var(--brand-cobalt);
	}

	.voice-toggle__state {
		padding: 1px 6px;
		border-radius: var(--radius-xs);
		font-size: 0.68rem;
		font-weight: 700;
		background-color: var(--bg-sunken);
		color: var(--text-secondary);
	}

	.voice-toggle[aria-pressed='true'] .voice-toggle__state {
		background-color: var(--brand-cobalt);
		color: var(--text-on-brand);
	}

	.voice-stop {
		background-color: var(--accent-terracotta-soft);
		border-color: var(--accent-terracotta);
		color: var(--accent-terracotta);
	}

	.voice-stop:hover {
		background-color: var(--accent-terracotta);
		color: var(--text-on-brand);
	}

	.voice-banner {
		display: flex;
		flex-direction: column;
		gap: 6px;
		padding: 8px 14px;
		font-size: 0.78rem;
		font-weight: 600;
		border-bottom: 1px solid var(--border-subtle);
	}

	.voice-banner--listening {
		flex-direction: row;
		align-items: center;
		gap: 8px;
		background-color: var(--state-open-bg);
		color: var(--state-open);
	}

	.voice-banner--tts {
		background-color: var(--brand-cobalt-soft);
		color: var(--brand-cobalt);
	}

	.voice-banner__text {
		min-width: 0;
		word-break: break-word;
	}

	.listening-dot {
		flex-shrink: 0;
		width: 8px;
		height: 8px;
		border-radius: 999px;
		background-color: var(--state-open);
		animation: voice-pulse 1.2s ease-in-out infinite;
	}

	@keyframes voice-pulse {
		0%,
		100% {
			opacity: 1;
			transform: scale(1);
		}
		50% {
			opacity: 0.45;
			transform: scale(1.25);
		}
	}

	.tts-progress {
		width: 100%;
		height: 4px;
		border-radius: 999px;
		background-color: var(--bg-surface);
		overflow: hidden;
	}

	.tts-progress__fill {
		height: 100%;
		background-color: var(--brand-cobalt);
		transition: width 160ms ease;
	}

	.voice-alert {
		display: flex;
		flex-direction: column;
		gap: 8px;
		padding: 9px 14px;
		background-color: var(--state-danger-bg);
		color: var(--state-danger);
		border-bottom: 1px solid var(--state-danger);
		font-size: 0.78rem;
		line-height: 1.4;
	}

	.voice-alert__text {
		font-weight: 600;
	}

	.voice-alert__actions {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}

	.voice-alert__btn {
		min-height: 36px;
		padding: 5px 10px;
		border-radius: var(--radius-xs);
		border: 1px solid var(--state-danger);
		background-color: var(--bg-surface);
		color: var(--state-danger);
		font-family: inherit;
		font-size: 0.74rem;
		font-weight: 700;
	}

	.voice-alert__btn--primary {
		background-color: var(--accent-terracotta);
		border-color: var(--accent-terracotta);
		color: var(--text-on-brand);
	}

	.ax-assist__log {
		display: flex;
		flex-direction: column;
		gap: 10px;
		flex: 1 1 auto;
		min-height: 140px;
		max-height: 240px;
		overflow-y: auto;
		padding: 12px 14px;
	}

	.msg {
		padding: 9px 11px;
		border-radius: var(--radius-sm);
		background-color: var(--bg-sunken);
		color: var(--text-primary);
		font-size: 0.84rem;
		line-height: 1.45;
		word-break: break-word;
	}

	.msg.is-user {
		align-self: flex-end;
		max-width: 88%;
		background-color: var(--brand-cobalt-soft);
		color: var(--brand-cobalt);
		font-weight: 600;
	}

	.msg-actions {
		display: flex;
		align-items: center;
		gap: 6px;
		margin-top: 8px;
	}

	.msg-speak-btn {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		min-height: 36px;
		padding: 5px 10px;
		border-radius: var(--radius-xs);
		border: 1px solid var(--border-subtle);
		background-color: var(--bg-surface);
		color: var(--brand-cobalt);
		font-family: inherit;
		font-size: 0.74rem;
		font-weight: 600;
		transition:
			background-color 140ms ease,
			border-color 140ms ease,
			color 140ms ease;
	}

	.msg-speak-btn:hover {
		border-color: var(--brand-cobalt);
		background-color: var(--brand-cobalt-soft);
	}

	.msg-speak-btn.is-active {
		background-color: var(--accent-terracotta-soft);
		border-color: var(--accent-terracotta);
		color: var(--accent-terracotta);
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
		padding: 8px 14px 10px;
		border-top: 1px solid var(--border-subtle);
	}

	.prompt-chip {
		min-height: 36px;
		padding: 5px 10px;
		border-radius: var(--radius-xs);
		border: 1px solid var(--border-subtle);
		background-color: var(--bg-sunken);
		color: var(--text-secondary);
		font-family: inherit;
		font-size: 0.73rem;
		font-weight: 600;
		text-align: left;
	}

	.prompt-chip:hover:not(:disabled) {
		border-color: var(--brand-cobalt);
		color: var(--brand-cobalt);
	}

	.ax-assist__form {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 8px;
		padding: 10px 14px;
		border-top: 1px solid var(--border-subtle);
		background-color: var(--bg-surface);
	}

	.ax-assist__form input {
		flex: 1 1 160px;
		min-width: 0;
		min-height: 40px;
		padding: 8px 10px;
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-sm);
		background-color: var(--bg-surface);
		color: var(--text-primary);
		font-family: inherit;
		font-size: 0.84rem;
	}

	.mic-btn {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 6px;
		min-height: 38px;
		padding: 7px 11px;
		border-radius: var(--radius-sm);
		border: 1.5px solid var(--brand-cobalt);
		background-color: var(--bg-surface);
		color: var(--brand-cobalt);
		font-family: inherit;
		font-size: 0.82rem;
		font-weight: 600;
		transition:
			background-color 140ms ease,
			border-color 140ms ease,
			color 140ms ease;
	}

	.mic-btn:hover:not(:disabled) {
		background-color: var(--brand-cobalt-soft);
	}

	.mic-btn.is-listening {
		background-color: var(--accent-terracotta);
		border-color: var(--accent-terracotta);
		color: var(--text-on-brand);
	}

	.submit-btn {
		min-height: 38px;
	}

	.ax-assist__fab {
		display: inline-flex;
		align-items: center;
		gap: 10px;
		min-height: 50px;
		padding: 5px 15px 5px 7px;
		border-radius: 999px;
		border: 1.5px solid color-mix(in srgb, var(--accent-terracotta) 65%, var(--border-strong));
		background-color: var(--bg-surface);
		color: var(--text-primary);
		font-family: var(--font-sans);
		box-shadow: var(--shadow-drawer);
		transition:
			transform 150ms ease,
			border-color 150ms ease,
			background-color 150ms ease;
	}

	.ax-assist__fab:hover {
		transform: translateY(-2px);
		border-color: var(--accent-terracotta);
		background-color: var(--bg-elevated);
	}

	.ax-assist__fab.is-open,
	.ax-assist__fab.is-active {
		border-color: var(--accent-terracotta);
		background-color: var(--accent-terracotta-soft);
	}

	.ax-fab__portrait {
		width: 38px;
		height: 38px;
		border-radius: 50%;
		overflow: hidden;
		border: 1.5px solid var(--accent-terracotta);
		background-color: var(--bg-sunken);
		display: grid;
		place-items: center;
		flex-shrink: 0;
	}

	.ax-fab__copy {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		line-height: 1.15;
	}

	.ax-fab__name {
		font-size: 0.84rem;
		font-weight: 800;
		color: var(--text-primary);
	}

	.ax-fab__hint {
		font-size: 0.65rem;
		font-weight: 700;
		color: var(--accent-terracotta);
		letter-spacing: 0.04em;
	}

	.sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip: rect(0 0 0 0);
		white-space: nowrap;
	}

	@media (pointer: coarse) {
		.ax-assist__close,
		.voice-toggle,
		.voice-stop,
		.persona-pill,
		.persona-sync,
		.voice-alert__btn,
		.msg-speak-btn,
		.msg-room-btn,
		.prompt-chip,
		.mic-btn,
		.submit-btn,
		.ax-assist__form input {
			min-height: 44px;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.listening-dot,
		.voice-meter__bar {
			animation: none;
			transition: none;
		}
	}
</style>
