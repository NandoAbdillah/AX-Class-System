<script lang="ts">
	import { onDestroy, onMount, tick } from 'svelte';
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
		autoOpen?: boolean;
	}

	let { onpickroom, autoOpen = false }: Props = $props();

	const tts = createIndonesianTts();
	const stt = createIndonesianStt();

	const GREETING_BY_GENDER = {
		female: 'Hai! Aku Lyfee, siap bantu cari kelas kosong Gedung A10. Mau ke lantai berapa?',
		male: 'Halo! Aku Axa, siap bantu cek ruang kosong Gedung A10. Lagi cari ruangan apa?'
	} as const;

	let query = $state('');
	let loading = $state(false);
	let autoSpeak = $state(true);
	let continuousVoice = $state(false);
	let transcriptOpen = $state(false);
	let hasGreetedOnce = $state(false);
	let isBlinking = $state(false);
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
	let panelEl = $state<HTMLElement | null>(null);
	let stageAvatarEl = $state<HTMLDivElement | null>(null);
	let fabEl = $state<HTMLButtonElement | null>(null);

	let nextId = 2;
	let speakSeq = 0;
	let destroyed = false;
	let liveTurnTimer: ReturnType<typeof setTimeout> | undefined;
	let blinkInterval: ReturnType<typeof setInterval> | undefined;
	let blinkResetTimer: ReturnType<typeof setTimeout> | undefined;
	let revertGsap: (() => void) | undefined;

	let messages = $state<ChatMessage[]>([
		{
			id: 1,
			role: 'assistant',
			text: GREETING_BY_GENDER.female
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
		if (ttsStatus === 'speaking') return voiceLevel > 0.12 ? 'talking' : 'happy';
		if (sttState === 'listening') return 'surprised';
		if (loading || ttsStatus === 'synthesizing' || ttsStatus === 'loading-model') return 'thinking';
		if (isBlinking) return 'winking';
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

	const latestAssistantMsg = $derived.by<ChatMessage>(() => {
		for (let i = messages.length - 1; i >= 0; i -= 1) {
			if (messages[i].role === 'assistant') return messages[i];
		}
		return messages[0];
	});

	const callSubtitleText = $derived.by(() => {
		if (sttState === 'listening') {
			return interimTranscript ? `"${interimTranscript}"` : 'Mendengarkan suaramu...';
		}
		if (loading) {
			return 'Mencari ruang Gedung A10...';
		}
		return latestAssistantMsg?.text ?? GREETING_BY_GENDER[campusUi.assistantVoiceGender];
	});

	function shouldReduceMotion(): boolean {
		if (campusUi.a11yStopMotion) return true;
		if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
			return true;
		}
		return false;
	}

	function warmGreetingCache(): void {
		const primary = campusUi.assistantVoiceGender;
		const secondary = primary === 'male' ? 'female' : 'male';
		void tts.prefetch(GREETING_BY_GENDER[primary], { voiceGender: primary, mood: 'cheerful' });
		void tts.prefetch(GREETING_BY_GENDER[secondary], { voiceGender: secondary, mood: 'cheerful' });
	}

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

	function openAssistantCall() {
		tts.unlockAudio();
		campusUi.assistantOpen = true;
		const g = campusUi.assistantVoiceGender;
		const greetingText = GREETING_BY_GENDER[g];
		if (messages.length === 1 && messages[0].id === 1 && messages[0].text !== greetingText) {
			messages = [{ id: 1, role: 'assistant', text: greetingText }];
		}
		if (autoSpeak && !hasGreetedOnce && tts.isSupported()) {
			hasGreetedOnce = true;
			speakMessage(messages[messages.length - 1], 'cheerful');
		}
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
				message: 'Browser ini belum mendukung pemutaran suara WebAssembly. Jawaban teks tetap tampil di layar.'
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
						}, 340);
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
		if (messages.length === 1 && messages[0].id === 1) {
			messages = [{ id: 1, role: 'assistant', text: GREETING_BY_GENDER[gender] }];
		}
		if (campusUi.assistantOpen && autoSpeak && tts.isSupported()) {
			speakMessage({ id: nextId++, role: 'assistant', text: GREETING_BY_GENDER[gender] }, 'cheerful');
		}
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

	$effect(() => {
		const isOpen = campusUi.assistantOpen;
		if (!isOpen) {
			revertGsap?.();
			revertGsap = undefined;
			return;
		}
		if (shouldReduceMotion()) return;

		void tick().then(async () => {
			if (destroyed || !campusUi.assistantOpen || !panelEl) return;
			try {
				const { gsap } = await import('gsap');
				if (destroyed || !campusUi.assistantOpen || !panelEl) return;
				const ctx = gsap.context(() => {
					gsap.from(panelEl, {
						y: 26,
						scale: 0.94,
						opacity: 0,
						duration: 0.36,
						ease: 'back.out(1.4)',
						clearProps: 'transform,opacity'
					});
					if (stageAvatarEl) {
						gsap.to(stageAvatarEl, {
							y: -6,
							duration: 2.1,
							ease: 'sine.inOut',
							repeat: -1,
							yoyo: true
						});
					}
				}, panelEl);
				revertGsap = () => ctx.revert();
			} catch {
				// Graceful CSS fallback when GSAP is unavailable.
			}
		});
	});

	onMount(() => {
		if (autoOpen) {
			openAssistantCall();
		}
		let warmTimer: ReturnType<typeof setTimeout> | null = null;
		const scheduleWarmOnInteract = () => {
			if (destroyed || warmTimer !== null) return;
			warmTimer = setTimeout(() => {
				if (!destroyed) warmGreetingCache();
			}, 1500);
		};
		window.addEventListener('pointerdown', scheduleWarmOnInteract, { once: true, passive: true });
		window.addEventListener('keydown', scheduleWarmOnInteract, { once: true, passive: true });

		blinkInterval = setInterval(() => {
			if (destroyed || !campusUi.assistantOpen || shouldReduceMotion()) return;
			if (ttsStatus !== 'idle' || loading || sttState !== 'idle') return;
			isBlinking = true;
			clearTimeout(blinkResetTimer);
			blinkResetTimer = setTimeout(() => {
				isBlinking = false;
			}, 160);
		}, 3400);

		return () => {
			window.removeEventListener('pointerdown', scheduleWarmOnInteract);
			window.removeEventListener('keydown', scheduleWarmOnInteract);
			if (warmTimer !== null) clearTimeout(warmTimer);
		};
	});

	onDestroy(() => {
		destroyed = true;
		clearLiveTurnTimer();
		clearInterval(blinkInterval);
		clearTimeout(blinkResetTimer);
		revertGsap?.();
		stt.abort();
		tts.stop();
	});
</script>

<svelte:window onkeydown={handleKeydown} />

<div class="ax-assist">
	{#if campusUi.assistantOpen}
		<section
			bind:this={panelEl}
			class="ax-assist__panel"
			aria-label="Asisten Pencari Ruang Gedung A10"
		>
			<!-- Duolingo-style Full-Bleed Animated Call Stage -->
			<div class="call-stage" class:is-talking={ttsStatus === 'speaking'} class:is-listening={sttState === 'listening'}>
				<div class="call-backdrop" aria-hidden="true">
					<svg class="backdrop-skyline" viewBox="0 0 420 260" preserveAspectRatio="xMidYMax slice" fill="none">
						<rect x="20" y="60" width="96" height="190" rx="6" fill="currentColor" opacity="0.16" />
						<rect x="296" y="42" width="108" height="210" rx="6" fill="currentColor" opacity="0.18" />
						<rect x="38" y="84" width="22" height="24" rx="3" fill="var(--accent-terracotta)" opacity="0.34" />
						<rect x="74" y="84" width="22" height="24" rx="3" fill="var(--accent-terracotta)" opacity="0.22" />
						<rect x="316" y="70" width="24" height="26" rx="3" fill="var(--accent-terracotta)" opacity="0.32" />
						<rect x="354" y="70" width="24" height="26" rx="3" fill="var(--brand-cobalt)" opacity="0.35" />
						<circle cx="210" cy="145" r="98" stroke="var(--accent-terracotta)" stroke-width="1" opacity="0.14" />
					</svg>
				</div>

				<!-- Top Call Overlay Chrome -->
				<header class="call-topbar">
					<button
						type="button"
						class="call-circle-btn"
						aria-label="Tutup asisten ruang"
						onclick={closeDrawer}
					>
						<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
							<path d="M3.5 3.5L12.5 12.5M12.5 3.5L3.5 12.5" stroke-linecap="round" />
						</svg>
					</button>

					<div class="call-topbar__right">
						<span class="call-live-badge font-mono">
							<span class="live-dot" aria-hidden="true"></span>
							<span>LIVE · {activePersonaName.toUpperCase()}</span>
						</span>
						<div class="call-voice-switch" role="group" aria-label="Pilih suara cepat">
							<button
								type="button"
								class="voice-mini-btn"
								aria-pressed={campusUi.assistantVoiceGender === 'female'}
								onclick={() => handleVoiceGenderSelect('female')}
							>
								Lyfee
							</button>
							<button
								type="button"
								class="voice-mini-btn"
								aria-pressed={campusUi.assistantVoiceGender === 'male'}
								onclick={() => handleVoiceGenderSelect('male')}
							>
								Axa
							</button>
						</div>
					</div>
				</header>

				<!-- Hero Animated Chibi Portrait + Audio-Reactive Rings -->
				<div class="call-hero-wrap">
					<div class="voice-aura" aria-hidden="true">
						<span
							class="aura-ring aura-ring--outer"
							style:transform={`scale(${ttsStatus === 'speaking' ? 1 + voiceLevel * 0.42 : sttState === 'listening' ? 1.12 : 0.94})`}
							style:opacity={ttsStatus === 'speaking' ? Math.min(0.85, 0.25 + voiceLevel * 0.8) : sttState === 'listening' ? 0.5 : 0.14}
						></span>
						<span
							class="aura-ring aura-ring--mid"
							style:transform={`scale(${ttsStatus === 'speaking' ? 1 + voiceLevel * 0.26 : sttState === 'listening' ? 1.06 : 0.96})`}
							style:opacity={ttsStatus === 'speaking' ? Math.min(0.95, 0.35 + voiceLevel * 0.85) : sttState === 'listening' ? 0.65 : 0.22}
						></span>
					</div>

					<div
						bind:this={stageAvatarEl}
						class="call-character-rig"
						style:transform={`translate3d(0, ${ttsStatus === 'speaking' ? (-voiceLevel * 9).toFixed(1) : '0'}px, 0) scale(${ttsStatus === 'speaking' ? (1 + voiceLevel * 0.05).toFixed(3) : '1'})`}
					>
						<ChibiMiniAvatar
							config={companionAvatar}
							size={212}
							cropBust={true}
							eager={true}
							label={`Avatar asisten ${activePersonaName}`}
						/>
					</div>

					{#if isTtsActive}
						<button
							type="button"
							class="call-stop-floating"
							onclick={stopVoiceOutput}
						>
							Hentikan Suara
						</button>
					{/if}
				</div>

				<!-- Floating Live Subtitle & Room Suggestion Chips -->
				<div class="call-caption-box" aria-live="polite">
					<p class="call-caption-text">{callSubtitleText}</p>
					{#if latestAssistantMsg?.suggestions && latestAssistantMsg.suggestions.length > 0 && sttState !== 'listening'}
						<div class="call-room-chips">
							{#each latestAssistantMsg.suggestions as s (s.id_ruang)}
								<button
									type="button"
									class="call-room-chip"
									onclick={() => handlePickRoom(s)}
								>
									<span class="font-mono">{s.kode_ruang}</span>
									<span>{s.kapasitas} kursi</span>
								</button>
							{/each}
						</div>
					{/if}
				</div>
			</div>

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

			{#if ttsStatus === 'loading-model'}
				<div class="tts-progress" aria-hidden="true">
					<div
						class="tts-progress__fill"
						style:width={`${ttsProgress?.percent ?? 28}%`}
					></div>
				</div>
			{/if}

			<!-- Slide-up Transcript, Quick Prompts & Text Sheet (toggled by CC) -->
			{#if transcriptOpen}
				<div class="cc-sheet">
					<div class="cc-settings-bar">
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
							>
								Ikuti Chibi
							</button>
						</div>
						<button
							type="button"
							class="voice-toggle"
							aria-pressed={autoSpeak}
							onclick={handleToggleAutoSpeak}
						>
							<span>Suara Otomatis</span>
							<span class="voice-toggle__state">{autoSpeak ? 'Aktif' : 'Mati'}</span>
						</button>
					</div>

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
											<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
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
											<button type="button" class="msg-room-btn" onclick={() => handlePickRoom(s)}>
												<span class="font-mono">{s.kode_ruang}</span>
												<span>{s.nama_ruang} ({s.kapasitas} kursi)</span>
											</button>
										{/each}
									</div>
								{/if}
							</div>
						{/each}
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
							placeholder="Ketik pertanyaan ruang Gedung A10..."
						/>
						<button type="submit" class="btn btn-primary btn-sm submit-btn" disabled={loading || !query.trim()}>
							Kirim
						</button>
					</form>
				</div>
			{/if}

			<!-- Bottom Duolingo-style Call Control Deck -->
			<footer class="call-deck">
				<button
					type="button"
					class="deck-side-btn"
					class:is-active={continuousVoice}
					aria-pressed={continuousVoice}
					onclick={handleLiveConversationToggle}
				>
					<span class="deck-live-dot" aria-hidden="true"></span>
					<span>Ngobrol Live</span>
				</button>

				<button
					type="button"
					class="deck-talk-btn"
					class:is-listening={sttState === 'listening'}
					aria-pressed={sttState === 'listening'}
					aria-label={sttState === 'listening' ? 'Selesai merekam suara' : 'Bicara dengan mikrofon'}
					disabled={loading}
					onclick={handleMicToggle}
				>
					<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">
						<rect x="5.5" y="1.8" width="5" height="7.5" rx="2.5" />
						<path d="M3.2 7.5C3.2 10.2 5.3 12.1 8 12.1C10.7 12.1 12.8 10.2 12.8 7.5" />
						<path d="M8 12.1V14.4" />
					</svg>
					<span>{sttState === 'listening' ? 'Selesai Bicara' : 'Tekan untuk Bicara'}</span>
					<span class="voice-meter" aria-hidden="true">
						{#each [0.5, 0.9, 1, 0.75] as weight, i (i)}
							<span
								class="voice-meter__bar"
								style:transform={`scaleY(${ttsStatus === 'speaking' ? Math.max(0.24, Math.min(1, 0.25 + voiceLevel * weight * 1.45)) : sttState === 'listening' ? 0.65 : 0.24})`}
							></span>
						{/each}
					</span>
				</button>

				<button
					type="button"
					class="deck-cc-btn"
					class:is-active={transcriptOpen}
					aria-expanded={transcriptOpen}
					aria-label="Buka transkrip dan chat teks"
					onclick={() => (transcriptOpen = !transcriptOpen)}
				>
					<span class="font-mono">CC</span>
				</button>
			</footer>
		</section>
	{/if}

	<button
		bind:this={fabEl}
		type="button"
		class="ax-assist__fab"
		class:is-open={campusUi.assistantOpen}
		class:is-active={ttsStatus === 'speaking' || sttState === 'listening'}
		data-tour="assistant"
		aria-expanded={campusUi.assistantOpen}
		onpointerenter={warmGreetingCache}
		onfocus={warmGreetingCache}
		onclick={() => (campusUi.assistantOpen ? closeDrawer() : openAssistantCall())}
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
			<span class="ax-fab__name">{campusUi.assistantOpen ? 'Tutup Panggilan' : `Panggil ${activePersonaName}`}</span>
			<span class="ax-fab__hint font-mono">LIVE AI · A10</span>
		</span>
		<span class="sr-only"> - Asisten AI cari ruang cepat Gedung A10</span>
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
		width: min(410px, calc(100vw - 24px));
		max-height: min(86dvh, 660px);
		background-color: var(--bg-surface);
		border: 1.5px solid color-mix(in srgb, var(--accent-terracotta) 42%, var(--border-strong));
		border-radius: 24px;
		box-shadow: var(--shadow-drawer);
		display: flex;
		flex-direction: column;
		overflow: hidden;
	}

	.call-stage {
		position: relative;
		display: flex;
		flex-direction: column;
		justify-content: space-between;
		min-height: 365px;
		padding: 14px;
		background:
			radial-gradient(circle at 50% 34%, rgba(240, 110, 45, 0.24) 0%, transparent 62%),
			linear-gradient(180deg, #101933 0%, #090e1d 100%);
		color: #f8fafc;
		overflow: hidden;
	}

	:global([data-theme='light']) .call-stage {
		background:
			radial-gradient(circle at 50% 34%, rgba(184, 66, 16, 0.14) 0%, transparent 62%),
			linear-gradient(180deg, #f3ebdf 0%, #e4ecf8 100%);
		color: #111827;
	}

	.call-backdrop {
		position: absolute;
		inset: 0;
		pointer-events: none;
		color: var(--brand-cobalt);
	}

	.backdrop-skyline {
		width: 100%;
		height: 100%;
		display: block;
	}

	.call-topbar {
		position: relative;
		z-index: 3;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
	}

	.call-circle-btn {
		width: 44px;
		height: 44px;
		border-radius: 50%;
		border: 1px solid color-mix(in srgb, currentColor 24%, transparent);
		background: rgba(15, 23, 42, 0.56);
		color: #ffffff;
		display: grid;
		place-items: center;
		transition: background-color 150ms ease, transform 150ms ease;
	}

	:global([data-theme='light']) .call-circle-btn {
		background: rgba(255, 255, 255, 0.88);
		color: #111827;
	}

	.call-circle-btn:hover {
		transform: scale(1.05);
	}

	.call-topbar__right {
		display: flex;
		align-items: center;
		gap: 8px;
		flex-wrap: wrap;
		justify-content: flex-end;
	}

	.call-live-badge {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: 5px 10px;
		border-radius: 999px;
		background: rgba(15, 23, 42, 0.62);
		border: 1px solid rgba(255, 255, 255, 0.16);
		color: #f8fafc;
		font-size: 0.68rem;
		font-weight: 700;
		letter-spacing: 0.05em;
	}

	:global([data-theme='light']) .call-live-badge {
		background: rgba(255, 255, 255, 0.88);
		border-color: var(--border-subtle);
		color: #111827;
	}

	.live-dot {
		width: 7px;
		height: 7px;
		border-radius: 50%;
		background-color: var(--state-open);
		animation: voice-pulse 1.3s ease-in-out infinite;
	}

	.call-voice-switch {
		display: inline-flex;
		padding: 3px;
		border-radius: 999px;
		background: rgba(15, 23, 42, 0.62);
		border: 1px solid rgba(255, 255, 255, 0.16);
	}

	:global([data-theme='light']) .call-voice-switch {
		background: rgba(255, 255, 255, 0.88);
		border-color: var(--border-subtle);
	}

	.voice-mini-btn {
		min-height: 30px;
		padding: 3px 10px;
		border-radius: 999px;
		border: 0;
		background: transparent;
		color: #cbd5e1;
		font-family: inherit;
		font-size: 0.72rem;
		font-weight: 700;
	}

	:global([data-theme='light']) .voice-mini-btn {
		color: #344054;
	}

	.voice-mini-btn[aria-pressed='true'] {
		background-color: var(--accent-terracotta);
		color: #ffffff;
	}

	.call-hero-wrap {
		position: relative;
		z-index: 2;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		padding: 4px 0;
	}

	.voice-aura {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
		pointer-events: none;
	}

	.aura-ring {
		position: absolute;
		width: 210px;
		height: 210px;
		border-radius: 50%;
		border: 2px solid var(--accent-terracotta);
		transition: transform 90ms linear, opacity 120ms linear;
	}

	.aura-ring--outer {
		width: 244px;
		height: 244px;
		border-style: dashed;
		border-color: var(--brand-cobalt);
	}

	.call-character-rig {
		position: relative;
		z-index: 2;
		transition: transform 90ms linear;
		filter: drop-shadow(0 14px 28px rgba(5, 8, 17, 0.36));
	}

	.call-stop-floating {
		position: relative;
		z-index: 3;
		margin-top: -10px;
		min-height: 36px;
		padding: 6px 14px;
		border-radius: 999px;
		border: 1px solid var(--accent-terracotta);
		background-color: var(--accent-terracotta);
		color: #ffffff;
		font-family: inherit;
		font-size: 0.74rem;
		font-weight: 700;
	}

	.call-caption-box {
		position: relative;
		z-index: 3;
		margin-top: 6px;
		padding: 10px 13px;
		border-radius: 14px;
		background: rgba(11, 17, 32, 0.78);
		border: 1px solid rgba(255, 255, 255, 0.14);
		color: #f8fafc;
	}

	:global([data-theme='light']) .call-caption-box {
		background: rgba(255, 255, 255, 0.92);
		border-color: var(--border-subtle);
		color: #111827;
	}

	.call-caption-text {
		font-size: 0.84rem;
		line-height: 1.45;
		font-weight: 600;
	}

	.call-room-chips {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
		margin-top: 8px;
	}

	.call-room-chip {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		min-height: 36px;
		padding: 4px 10px;
		border-radius: 999px;
		border: 1px solid var(--accent-terracotta);
		background-color: var(--accent-terracotta-soft);
		color: var(--text-primary);
		font-family: inherit;
		font-size: 0.73rem;
		font-weight: 700;
	}

	.call-deck {
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 11px 12px;
		background-color: #0b1120;
		border-top: 1px solid var(--border-subtle);
	}

	:global([data-theme='light']) .call-deck {
		background-color: var(--bg-sunken);
	}

	.deck-side-btn,
	.deck-cc-btn {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 6px;
		min-height: 46px;
		padding: 8px 12px;
		border-radius: 14px;
		border: 1px solid var(--border-strong);
		background-color: var(--bg-surface);
		color: var(--text-primary);
		font-family: inherit;
		font-size: 0.75rem;
		font-weight: 700;
		white-space: nowrap;
	}

	.deck-side-btn.is-active,
	.deck-cc-btn.is-active {
		border-color: var(--brand-cobalt);
		background-color: var(--brand-cobalt-soft);
		color: var(--brand-cobalt);
	}

	.deck-live-dot {
		width: 7px;
		height: 7px;
		border-radius: 50%;
		background-color: currentColor;
	}

	.deck-talk-btn {
		flex: 1 1 auto;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 8px;
		min-height: 48px;
		padding: 9px 14px;
		border-radius: 16px;
		border: 1.5px solid #ff9d5c;
		background: linear-gradient(180deg, #f27c38 0%, #c84b15 100%);
		color: #ffffff;
		font-family: inherit;
		font-size: 0.82rem;
		font-weight: 800;
	}

	.deck-talk-btn.is-listening {
		background: var(--brand-cobalt);
		border-color: #93c5fd;
	}

	.voice-meter {
		display: inline-flex;
		align-items: flex-end;
		gap: 2.5px;
		height: 14px;
	}

	.voice-meter__bar {
		width: 3px;
		height: 14px;
		border-radius: 2px;
		background-color: currentColor;
		transform-origin: bottom center;
		transition: transform 60ms linear;
	}

	.cc-sheet {
		display: flex;
		flex-direction: column;
		max-height: 280px;
		background-color: var(--bg-surface);
		border-top: 1px solid var(--border-subtle);
	}

	.cc-settings-bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 6px;
		padding: 8px 12px;
		background-color: var(--bg-sunken);
		border-bottom: 1px solid var(--border-subtle);
	}

	.persona-bar {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
	}

	.persona-pill,
	.persona-sync,
	.voice-toggle {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		min-height: 36px;
		padding: 4px 9px;
		border-radius: var(--radius-sm);
		border: 1px solid var(--border-subtle);
		background-color: var(--bg-surface);
		color: var(--text-primary);
		font-family: inherit;
		font-size: 0.72rem;
		font-weight: 600;
	}

	.persona-pill[aria-pressed='true'] {
		background-color: var(--accent-terracotta);
		border-color: var(--accent-terracotta);
		color: #ffffff;
	}

	.voice-toggle[aria-pressed='true'],
	.persona-sync[aria-pressed='true'] {
		background-color: var(--brand-cobalt-soft);
		border-color: var(--brand-cobalt);
		color: var(--brand-cobalt);
	}

	.voice-toggle__state {
		padding: 1px 6px;
		border-radius: var(--radius-xs);
		font-size: 0.66rem;
		font-weight: 700;
		background-color: var(--bg-sunken);
		color: var(--text-secondary);
	}

	.voice-toggle[aria-pressed='true'] .voice-toggle__state {
		background-color: var(--brand-cobalt);
		color: var(--text-on-brand);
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
		border-top: 1px solid var(--state-danger);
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
		color: #ffffff;
	}

	.ax-assist__log {
		display: flex;
		flex-direction: column;
		gap: 8px;
		flex: 1 1 auto;
		min-height: 90px;
		max-height: 140px;
		overflow-y: auto;
		padding: 10px 12px;
	}

	.msg {
		padding: 8px 10px;
		border-radius: var(--radius-sm);
		background-color: var(--bg-sunken);
		color: var(--text-primary);
		font-size: 0.8rem;
		line-height: 1.42;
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
		margin-top: 6px;
	}

	.msg-speak-btn {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		min-height: 34px;
		padding: 4px 10px;
		border-radius: var(--radius-xs);
		border: 1px solid var(--border-subtle);
		background-color: var(--bg-surface);
		color: var(--brand-cobalt);
		font-family: inherit;
		font-size: 0.72rem;
		font-weight: 600;
	}

	.msg-speak-btn.is-active {
		background-color: var(--accent-terracotta-soft);
		border-color: var(--accent-terracotta);
		color: var(--accent-terracotta);
	}

	.msg-rooms {
		display: flex;
		flex-direction: column;
		gap: 5px;
		margin-top: 6px;
	}

	.msg-room-btn {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		min-height: 36px;
		padding: 5px 10px;
		border-radius: var(--radius-xs);
		border: 1px solid var(--border-subtle);
		background-color: var(--bg-surface);
		color: var(--text-primary);
		font-family: inherit;
		font-size: 0.74rem;
		font-weight: 600;
		text-align: left;
	}

	.ax-assist__prompts {
		display: flex;
		flex-wrap: wrap;
		gap: 5px;
		padding: 6px 12px;
		border-top: 1px solid var(--border-subtle);
	}

	.prompt-chip {
		min-height: 32px;
		padding: 4px 9px;
		border-radius: var(--radius-xs);
		border: 1px solid var(--border-subtle);
		background-color: var(--bg-sunken);
		color: var(--text-secondary);
		font-family: inherit;
		font-size: 0.72rem;
		font-weight: 600;
	}

	.ax-assist__form {
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 8px 12px;
		border-top: 1px solid var(--border-subtle);
	}

	.ax-assist__form input {
		flex: 1 1 150px;
		min-width: 0;
		min-height: 40px;
		padding: 7px 10px;
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-sm);
		background-color: var(--bg-surface);
		color: var(--text-primary);
		font-family: inherit;
		font-size: 0.82rem;
	}

	.submit-btn {
		min-height: 40px;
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

	@media (max-width: 640px) {
		.ax-assist {
			right: 8px;
			left: 8px;
			bottom: 8px;
			max-width: none;
		}

		.ax-assist__panel {
			width: 100%;
			max-height: calc(100dvh - 76px);
		}

		.ax-assist__fab {
			padding: 4px;
			min-height: 48px;
			min-width: 48px;
		}

		.ax-fab__copy {
			display: none;
		}
	}

	@media (pointer: coarse) {
		.call-circle-btn,
		.voice-mini-btn,
		.call-room-chip,
		.deck-side-btn,
		.deck-talk-btn,
		.deck-cc-btn,
		.persona-pill,
		.persona-sync,
		.voice-toggle,
		.voice-alert__btn,
		.msg-speak-btn,
		.msg-room-btn,
		.prompt-chip,
		.submit-btn,
		.ax-assist__form input {
			min-height: 44px;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.live-dot,
		.voice-meter__bar,
		.aura-ring,
		.call-character-rig {
			animation: none;
			transition: none;
		}
	}
</style>
