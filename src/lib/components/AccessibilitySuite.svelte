<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { campusUi } from '#lib/stores/campusUi.svelte.ts';
	import { createIndonesianTts, type TtsStatus } from '#lib/voice/indonesianTts.ts';
	import AxIcon from '#lib/components/AxIcon.svelte';

	interface A11ySettings {
		scale: 100 | 115 | 130 | 145;
		lineHeight: 'normal' | 'relaxed' | 'loose';
		letterSpacing: 'normal' | 'wide';
		dyslexiaFont: boolean;
		highContrast: boolean;
		monochrome: boolean;
		saturation: 'normal' | 'low' | 'high';
		colorBlind: 'none' | 'protanopia' | 'deuteranopia' | 'tritanopia';
		highlightLinks: boolean;
		highlightHeadings: boolean;
		bigCursor: boolean;
		hideImages: boolean;
		stopMotion: boolean;
		readingGuide: boolean;
		readingMask: boolean;
		readOnFocus: boolean;
		speechRate: 0.85 | 1 | 1.25;
		largeTargets: boolean;
		strongFocus: boolean;
	}

	const DEFAULT_SETTINGS: A11ySettings = {
		scale: 100,
		lineHeight: 'normal',
		letterSpacing: 'normal',
		dyslexiaFont: false,
		highContrast: false,
		monochrome: false,
		saturation: 'normal',
		colorBlind: 'none',
		highlightLinks: false,
		highlightHeadings: false,
		bigCursor: false,
		hideImages: false,
		stopMotion: false,
		readingGuide: false,
		readingMask: false,
		readOnFocus: false,
		speechRate: 1,
		largeTargets: false,
		strongFocus: false
	};

	const STORAGE_KEY = 'lyfeeax-a11y-v1';
	const SCALE_STEPS: readonly A11ySettings['scale'][] = [100, 115, 130, 145];

	let settings = $state<A11ySettings>({ ...DEFAULT_SETTINGS });
	let guideY = $state(280);
	let readerStatus = $state<TtsStatus>('idle');
	let readerError = $state('');
	let liveAnnouncement = $state('');
	let drawerEl = $state<HTMLElement | null>(null);
	let lastSpokenText = '';
	let lastSpokenAt = 0;

	const readerTts = createIndonesianTts();

	const activeCount = $derived.by(() => {
		let count = 0;
		if (settings.scale !== 100) count++;
		if (settings.lineHeight !== 'normal') count++;
		if (settings.letterSpacing !== 'normal') count++;
		if (settings.dyslexiaFont) count++;
		if (settings.highContrast) count++;
		if (settings.monochrome) count++;
		if (settings.saturation !== 'normal') count++;
		if (settings.colorBlind !== 'none') count++;
		if (settings.highlightLinks) count++;
		if (settings.highlightHeadings) count++;
		if (settings.bigCursor) count++;
		if (settings.hideImages) count++;
		if (settings.stopMotion) count++;
		if (settings.readingGuide) count++;
		if (settings.readingMask) count++;
		if (settings.readOnFocus) count++;
		if (settings.largeTargets) count++;
		if (settings.strongFocus) count++;
		return count;
	});

	function speakInstant(text: string) {
		const clean = text.replace(/\s+/g, ' ').trim();
		if (!clean) return;
		liveAnnouncement = clean;
		if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
		try {
			window.speechSynthesis.cancel();
			const utt = new SpeechSynthesisUtterance(clean.slice(0, 260));
			utt.lang = 'id-ID';
			utt.rate = settings.speechRate;
			window.speechSynthesis.speak(utt);
		} catch {
			// Ignore synthesis failures in restricted browsers.
		}
	}

	function describeInteractiveElement(el: HTMLElement): string {
		const ariaLabel = el.getAttribute('aria-label');
		const labelledBy = el.getAttribute('aria-labelledby');
		let labelText = ariaLabel || '';
		if (!labelText && labelledBy) {
			labelText = document.getElementById(labelledBy)?.textContent || '';
		}
		if (!labelText && (el instanceof HTMLInputElement || el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement)) {
			const id = el.id;
			if (id) {
				labelText = document.querySelector(`label[for="${CSS.escape(id)}"]`)?.textContent || '';
			}
			if (!labelText) labelText = (el instanceof HTMLSelectElement ? '' : el.placeholder) || el.name || '';
			const val = el instanceof HTMLSelectElement
				? el.options[el.selectedIndex]?.text || ''
				: el.type === 'password'
					? 'kolom kata sandi'
					: el.value;
			if (val) labelText = `${labelText}, ${val}`;
		}
		if (!labelText) {
			labelText = el.innerText || el.textContent || el.getAttribute('title') || '';
		}
		const pressed = el.getAttribute('aria-pressed');
		const stateText = pressed === 'true' ? ', aktif' : pressed === 'false' ? ', nonaktif' : '';
		return `${labelText.replace(/\s+/g, ' ').trim()}${stateText}`.trim();
	}

	function handleFocusOrClick(event: Event) {
		if (!settings.readOnFocus) return;
		const target = event.target;
		if (!(target instanceof HTMLElement)) return;
		const interactive = target.closest<HTMLElement>(
			'button, a[href], input, select, textarea, [role="tab"], [role="menuitem"], h1, h2, h3'
		);
		if (!interactive) return;
		const text = describeInteractiveElement(interactive);
		if (!text) return;
		const now = Date.now();
		if (text === lastSpokenText && now - lastSpokenAt < 450) return;
		lastSpokenText = text;
		lastSpokenAt = now;
		speakInstant(text);
	}

	function syncHtmlAttributes(s: A11ySettings) {
		if (typeof document === 'undefined') return;
		const root = document.documentElement;
		const setAttr = (name: string, active: boolean, value = 'true') => {
			if (active) root.setAttribute(name, value);
			else root.removeAttribute(name);
		};

		setAttr('data-a11y-scale', s.scale !== 100, String(s.scale));
		setAttr('data-a11y-line-height', s.lineHeight !== 'normal', s.lineHeight);
		setAttr('data-a11y-letter-spacing', s.letterSpacing === 'wide', 'wide');
		setAttr('data-a11y-dyslexia', s.dyslexiaFont);
		setAttr('data-a11y-contrast', s.highContrast);
		setAttr('data-a11y-monochrome', s.monochrome);
		setAttr('data-a11y-saturation', s.saturation !== 'normal', s.saturation);
		setAttr('data-a11y-colorblind', s.colorBlind !== 'none', s.colorBlind);
		setAttr('data-a11y-links', s.highlightLinks);
		setAttr('data-a11y-headings', s.highlightHeadings);
		setAttr('data-a11y-cursor', s.bigCursor);
		setAttr('data-a11y-hide-images', s.hideImages);
		setAttr('data-a11y-stop-motion', s.stopMotion);
		setAttr('data-a11y-large-targets', s.largeTargets);
		setAttr('data-a11y-strong-focus', s.strongFocus);

		campusUi.a11yStopMotion = s.stopMotion;
	}

	function saveSettings(s: A11ySettings) {
		if (typeof localStorage === 'undefined') return;
		try {
			localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
		} catch {
			// Ignore quota errors.
		}
	}

	function updateSettings(patch: Partial<A11ySettings>, announceText?: string) {
		settings = { ...settings, ...patch };
		syncHtmlAttributes(settings);
		saveSettings(settings);
		if (announceText) {
			liveAnnouncement = announceText;
			if (settings.readOnFocus) speakInstant(announceText);
		}
	}

	function resetAll() {
		readerTts.stop();
		if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
			window.speechSynthesis.cancel();
		}
		readerStatus = 'idle';
		readerError = '';
		settings = { ...DEFAULT_SETTINGS };
		syncHtmlAttributes(settings);
		saveSettings(settings);
		liveAnnouncement = 'Semua pengaturan aksesibilitas diatur ulang.';
	}

	function applyProfile(profile: 'blind' | 'low-vision' | 'motor' | 'dyslexia' | 'motion' | 'focus') {
		if (profile === 'blind') {
			const next = !settings.readOnFocus;
			updateSettings(
				{
					readOnFocus: next,
					strongFocus: next,
					highlightHeadings: next
				},
				next ? 'Mode tunanetra dan suara aktif.' : 'Mode tunanetra dan suara dimatikan.'
			);
			if (next) speakInstant('Mode tunanetra dan suara aktif. Gunakan Tab atau sentuh tombol untuk mendengarkan keterangan.');
			return;
		}
		if (profile === 'low-vision') {
			const next = !settings.highContrast;
			updateSettings({
				scale: next ? 130 : 100,
				highContrast: next,
				highlightLinks: next,
				bigCursor: next
			});
			return;
		}
		if (profile === 'motor') {
			const next = !settings.largeTargets;
			updateSettings({
				largeTargets: next,
				strongFocus: next,
				stopMotion: next
			});
			return;
		}
		if (profile === 'dyslexia') {
			const next = !settings.dyslexiaFont;
			updateSettings({
				dyslexiaFont: next,
				letterSpacing: next ? 'wide' : 'normal',
				lineHeight: next ? 'relaxed' : 'normal',
				readingGuide: next
			});
			return;
		}
		if (profile === 'motion') {
			const next = !settings.stopMotion;
			updateSettings({
				stopMotion: next,
				saturation: next ? 'low' : 'normal'
			});
			return;
		}
		const next = !settings.readingMask;
		updateSettings({
			readingMask: next,
			highlightHeadings: next
		});
	}

	function stepScale(delta: number) {
		const idx = SCALE_STEPS.indexOf(settings.scale);
		const nextIdx = Math.max(0, Math.min(SCALE_STEPS.length - 1, idx + delta));
		updateSettings({ scale: SCALE_STEPS[nextIdx] });
	}

	function handlePointerMove(event: PointerEvent) {
		if (settings.readingGuide || settings.readingMask) {
			guideY = event.clientY;
		}
	}

	function handleKeydown(event: KeyboardEvent) {
		if (event.key === 'Escape' && campusUi.a11yPanelOpen) {
			campusUi.a11yPanelOpen = false;
			return;
		}
		if (event.altKey && (event.key === 'a' || event.key === 'A')) {
			event.preventDefault();
			campusUi.a11yPanelOpen = !campusUi.a11yPanelOpen;
			return;
		}
		if (event.altKey && (event.key === 'r' || event.key === 'R')) {
			event.preventDefault();
			readMainPageAloud();
		}
	}

	function readMainPageAloud() {
		readerTts.unlockAudio();
		readerError = '';
		if (readerStatus === 'speaking' || readerStatus === 'synthesizing' || readerStatus === 'loading-model') {
			readerTts.stop();
			if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
				window.speechSynthesis.cancel();
			}
			readerStatus = 'idle';
			return;
		}

		const main = document.querySelector('main');
		const nodes = main?.querySelectorAll('h1, h2, [role="alert"], [role="status"], p, li') ?? [];
		const parts: string[] = [];
		for (const node of nodes) {
			const text = node.textContent?.replace(/\s+/g, ' ').trim();
			if (!text || text.length < 3 || parts.includes(text)) continue;
			parts.push(text);
			if (parts.join('. ').length >= 1200) break;
		}
		const summary = (parts.join('. ') || 'LyfeeAX Gedung A10 Teknik Informatika UNESA.').slice(0, 1400);
		liveAnnouncement = 'Membacakan ringkasan halaman.';

		void readerTts.speak(summary, {
			voiceGender: campusUi.assistantVoiceGender,
			mood: 'calm',
			onStateChange(next, detail) {
				readerStatus = next;
				if (next === 'error') {
					if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
						speakInstant(summary);
						readerStatus = 'idle';
						return;
					}
					readerError = detail === 'AUTOPLAY_BLOCKED'
						? 'Klik sekali lagi untuk memutar pembacaan halaman.'
						: 'Pembacaan suara tidak tersedia saat ini.';
				}
			}
		});
	}

	async function highlightWheelchairRoute() {
		campusUi.a11yPanelOpen = false;
		if (!page.url.pathname.startsWith('/studio')) {
			await goto('/studio');
		}
		campusUi.dispatchAction({ type: 'toggle_a11y', enabled: true });
		liveAnnouncement = 'Jalur ramah kursi roda Gedung A10 disorot.';
	}

	onMount(() => {
		try {
			const raw = localStorage.getItem(STORAGE_KEY);
			if (raw) {
				const parsed = JSON.parse(raw) as Partial<A11ySettings>;
				settings = { ...DEFAULT_SETTINGS, ...parsed };
			}
		} catch {
			// Use defaults if corrupted.
		}
		syncHtmlAttributes(settings);
	});

	$effect(() => {
		if (campusUi.a11yPanelOpen && drawerEl) {
			drawerEl.focus();
		}
	});

	onDestroy(() => {
		readerTts.stop();
		if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
			window.speechSynthesis.cancel();
		}
	});
</script>

<svelte:window
	onpointermove={handlePointerMove}
	onkeydown={handleKeydown}
	onfocusin={handleFocusOrClick}
	onclick={handleFocusOrClick}
/>

<!-- Color-blindness SVG filters -->
<svg class="a11y-svg-defs" aria-hidden="true" width="0" height="0">
	<defs>
		<filter id="a11y-protanopia">
			<feColorMatrix type="matrix" values="0.567 0.433 0 0 0  0.558 0.442 0 0 0  0 0.242 0.758 0 0  0 0 0 1 0" />
		</filter>
		<filter id="a11y-deuteranopia">
			<feColorMatrix type="matrix" values="0.625 0.375 0 0 0  0.7 0.3 0 0 0  0 0.3 0.7 0 0  0 0 0 1 0" />
		</filter>
		<filter id="a11y-tritanopia">
			<feColorMatrix type="matrix" values="0.95 0.05 0 0 0  0 0.433 0.567 0 0  0 0.475 0.525 0 0  0 0 0 1 0" />
		</filter>
	</defs>
</svg>

<div class="sr-only" aria-live="polite" aria-atomic="true">{liveAnnouncement}</div>

{#if settings.readingMask}
	<div class="a11y-mask" aria-hidden="true">
		<div class="a11y-mask__band" style:height={`${Math.max(0, guideY - 78)}px`}></div>
		<div class="a11y-mask__clear"></div>
		<div class="a11y-mask__band" style:flex="1"></div>
	</div>
{/if}

{#if settings.readingGuide}
	<div
		class="a11y-guide"
		style:transform={`translate3d(0, ${Math.max(8, guideY - 2)}px, 0)`}
		aria-hidden="true"
	></div>
{/if}

{#if campusUi.a11yPanelOpen}
	<div
		class="a11y-backdrop"
		role="presentation"
		onclick={() => (campusUi.a11yPanelOpen = false)}
	></div>
	<div
		bind:this={drawerEl}
		class="a11y-drawer"
		tabindex="-1"
		role="dialog"
		aria-modal="true"
		aria-labelledby="a11y-suite-title"
	>
		<header class="a11y-head">
			<div>
				<h2 id="a11y-suite-title" class="font-display">Pengaturan Aksesibilitas</h2>
				<p class="a11y-sub">
					Alat bantu penglihatan, pendengaran, motorik, dan navigasi keyboard (Alt+A / Alt+R).
				</p>
			</div>
			<div class="a11y-head-actions">
				{#if activeCount > 0}
					<span class="a11y-count font-mono">{activeCount} aktif</span>
				{/if}
				<button
					type="button"
					class="btn btn-outline btn-sm"
					onclick={() => (campusUi.a11yPanelOpen = false)}
				>
					Tutup
				</button>
			</div>
		</header>

		<div class="a11y-body">
			<section class="a11y-group" aria-label="Profil aksesibilitas cepat">
				<h3 class="a11y-group__title">
					<AxIcon name="accessibility" size={14} />
					<span>Profil Kebutuhan</span>
				</h3>
				<div class="a11y-grid-2">
					<button
						type="button"
						class="a11y-tile"
						aria-pressed={settings.readOnFocus}
						onclick={() => applyProfile('blind')}
					>
						<strong>
							<AxIcon name="volume-wave" size={15} />
							<span>Tunanetra / Suara</span>
						</strong>
						<span>Baca otomatis saat fokus &amp; sorot judul</span>
					</button>
					<button
						type="button"
						class="a11y-tile"
						aria-pressed={settings.highContrast && settings.scale >= 130}
						onclick={() => applyProfile('low-vision')}
					>
						<strong>
							<AxIcon name="eye-contrast" size={15} />
							<span>Low Vision</span>
						</strong>
						<span>Teks 130%, kontras tinggi, kursor besar</span>
					</button>
					<button
						type="button"
						class="a11y-tile"
						aria-pressed={settings.largeTargets}
						onclick={() => applyProfile('motor')}
					>
						<strong>
							<AxIcon name="hand-target" size={15} />
							<span>Motorik / Keyboard</span>
						</strong>
						<span>Tombol besar 48px, fokus tebal</span>
					</button>
					<button
						type="button"
						class="a11y-tile"
						aria-pressed={settings.dyslexiaFont}
						onclick={() => applyProfile('dyslexia')}
					>
						<strong>
							<AxIcon name="text-lines" size={15} />
							<span>Ramah Disleksia</span>
						</strong>
						<span>Font jelas, spasi lebar, garis baca</span>
					</button>
					<button
						type="button"
						class="a11y-tile"
						aria-pressed={settings.stopMotion}
						onclick={() => applyProfile('motion')}
					>
						<strong>
							<AxIcon name="pause-motion" size={15} />
							<span>Sensitif Gerak</span>
						</strong>
						<span>Hentikan animasi &amp; redupkan warna</span>
					</button>
					<button
						type="button"
						class="a11y-tile"
						aria-pressed={settings.readingMask}
						onclick={() => applyProfile('focus')}
					>
						<strong>
							<AxIcon name="focus-frame" size={15} />
							<span>Fokus Baca</span>
						</strong>
						<span>Masker baca &amp; sorotan judul</span>
					</button>
				</div>
			</section>

			<section class="a11y-group" aria-label="Pembaca layar dan motorik">
				<h3 class="a11y-group__title">
					<AxIcon name="volume-wave" size={14} />
					<span>Suara &amp; Navigasi Difabel</span>
				</h3>
				<div class="a11y-voice-row">
					<button
						type="button"
						class="btn btn-secondary btn-sm a11y-read-btn"
						onclick={readMainPageAloud}
					>
						<AxIcon name="volume-wave" size={15} />
						<span>
							{readerStatus === 'speaking' || readerStatus === 'synthesizing' || readerStatus === 'loading-model'
								? 'Hentikan Pembaca Halaman (Alt+R)'
								: 'Bacakan Seluruh Halaman (Alt+R)'}
						</span>
					</button>
					{#if readerError}
						<p class="a11y-err" role="alert">{readerError}</p>
					{/if}
				</div>

				<div class="a11y-segmented" role="group" aria-label="Kecepatan suara pembaca">
					<span class="a11y-seg-label">Kecepatan Suara:</span>
					{#each [
						[0.85, 'Lambat'],
						[1, 'Normal'],
						[1.25, 'Cepat']
					] as [val, label] (val)}
						<button
							type="button"
							class="a11y-pill"
							aria-pressed={settings.speechRate === val}
							onclick={() => updateSettings({ speechRate: val as A11ySettings['speechRate'] })}
						>
							{label}
						</button>
					{/each}
				</div>

				<div class="a11y-grid-2">
					<button
						type="button"
						class="a11y-toggle-btn"
						aria-pressed={settings.readOnFocus}
						onclick={() =>
							updateSettings(
								{ readOnFocus: !settings.readOnFocus },
								!settings.readOnFocus ? 'Baca saat fokus diaktifkan.' : 'Baca saat fokus dimatikan.'
							)}
					>
						Baca Saat Fokus/Klik
					</button>
					<button
						type="button"
						class="a11y-toggle-btn"
						aria-pressed={settings.largeTargets}
						onclick={() => updateSettings({ largeTargets: !settings.largeTargets })}
					>
						Target Tombol Besar
					</button>
					<button
						type="button"
						class="a11y-toggle-btn"
						aria-pressed={settings.strongFocus}
						onclick={() => updateSettings({ strongFocus: !settings.strongFocus })}
					>
						Fokus Keyboard Tebal
					</button>
					<button
						type="button"
						class="a11y-toggle-btn"
						aria-pressed={settings.bigCursor}
						onclick={() => updateSettings({ bigCursor: !settings.bigCursor })}
					>
						Kursor Besar
					</button>
				</div>
			</section>

			<section class="a11y-group" aria-label="Tipografi dan teks">
				<h3 class="a11y-group__title">
					<AxIcon name="text-lines" size={14} />
					<span>Teks &amp; Keterbacaan</span>
				</h3>
				<div class="a11y-stepper">
					<span class="a11y-stepper__label">Ukuran Teks ({settings.scale}%)</span>
					<div class="a11y-stepper__btns">
						<button
							type="button"
							class="a11y-mini-btn"
							aria-label="Perkecil teks"
							disabled={settings.scale === 100}
							onclick={() => stepScale(-1)}
						>
							A-
						</button>
						<button
							type="button"
							class="a11y-mini-btn"
							aria-label="Perbesar teks"
							disabled={settings.scale === 145}
							onclick={() => stepScale(1)}
						>
							A+
						</button>
					</div>
				</div>

				<div class="a11y-segmented" role="group" aria-label="Tinggi baris teks">
					<span class="a11y-seg-label">Tinggi Baris:</span>
					{#each [
						['normal', 'Normal'],
						['relaxed', 'Lega'],
						['loose', 'Ekstra']
					] as [val, label] (val)}
						<button
							type="button"
							class="a11y-pill"
							aria-pressed={settings.lineHeight === val}
							onclick={() => updateSettings({ lineHeight: val as A11ySettings['lineHeight'] })}
						>
							{label}
						</button>
					{/each}
				</div>

				<div class="a11y-grid-2">
					<button
						type="button"
						class="a11y-toggle-btn"
						aria-pressed={settings.letterSpacing === 'wide'}
						onclick={() =>
							updateSettings({ letterSpacing: settings.letterSpacing === 'wide' ? 'normal' : 'wide' })}
					>
						Spasi Huruf Lebar
					</button>
					<button
						type="button"
						class="a11y-toggle-btn"
						aria-pressed={settings.dyslexiaFont}
						onclick={() => updateSettings({ dyslexiaFont: !settings.dyslexiaFont })}
					>
						Font Disleksia
					</button>
					<button
						type="button"
						class="a11y-toggle-btn"
						aria-pressed={settings.highlightLinks}
						onclick={() => updateSettings({ highlightLinks: !settings.highlightLinks })}
					>
						Sorot Tautan
					</button>
					<button
						type="button"
						class="a11y-toggle-btn"
						aria-pressed={settings.highlightHeadings}
						onclick={() => updateSettings({ highlightHeadings: !settings.highlightHeadings })}
					>
						Sorot Judul
					</button>
				</div>
			</section>

			<section class="a11y-group" aria-label="Pengaturan warna dan alat bantu visual">
				<h3 class="a11y-group__title">
					<AxIcon name="palette" size={14} />
					<span>Warna &amp; Buta Warna</span>
				</h3>
				<div class="a11y-segmented" role="group" aria-label="Filter buta warna">
					<span class="a11y-seg-label">Filter Warna:</span>
					{#each [
						['none', 'Normal'],
						['protanopia', 'Merah'],
						['deuteranopia', 'Hijau'],
						['tritanopia', 'Biru']
					] as [val, label] (val)}
						<button
							type="button"
							class="a11y-pill"
							aria-pressed={settings.colorBlind === val}
							onclick={() => updateSettings({ colorBlind: val as A11ySettings['colorBlind'] })}
						>
							{label}
						</button>
					{/each}
				</div>

				<div class="a11y-segmented" role="group" aria-label="Saturasi warna">
					<span class="a11y-seg-label">Saturasi:</span>
					{#each [
						['normal', 'Normal'],
						['low', 'Rendah'],
						['high', 'Tinggi']
					] as [val, label] (val)}
						<button
							type="button"
							class="a11y-pill"
							aria-pressed={settings.saturation === val}
							onclick={() => updateSettings({ saturation: val as A11ySettings['saturation'] })}
						>
							{label}
						</button>
					{/each}
				</div>

				<div class="a11y-grid-2">
					<button
						type="button"
						class="a11y-toggle-btn"
						aria-pressed={settings.highContrast}
						onclick={() => updateSettings({ highContrast: !settings.highContrast })}
					>
						Kontras Tinggi
					</button>
					<button
						type="button"
						class="a11y-toggle-btn"
						aria-pressed={settings.monochrome}
						onclick={() => updateSettings({ monochrome: !settings.monochrome })}
					>
						Mode Monokrom
					</button>
					<button
						type="button"
						class="a11y-toggle-btn"
						aria-pressed={settings.readingGuide}
						onclick={() => updateSettings({ readingGuide: !settings.readingGuide })}
					>
						Garis Panduan Baca
					</button>
					<button
						type="button"
						class="a11y-toggle-btn"
						aria-pressed={settings.readingMask}
						onclick={() => updateSettings({ readingMask: !settings.readingMask })}
					>
						Masker Baca
					</button>
					<button
						type="button"
						class="a11y-toggle-btn"
						aria-pressed={settings.hideImages}
						onclick={() => updateSettings({ hideImages: !settings.hideImages })}
					>
						Redupkan Gambar
					</button>
					<button
						type="button"
						class="a11y-toggle-btn"
						aria-pressed={settings.stopMotion}
						onclick={() => updateSettings({ stopMotion: !settings.stopMotion })}
					>
						Hentikan Animasi
					</button>
				</div>
			</section>
		</div>

		<footer class="a11y-foot">
			<button
				type="button"
				class="btn btn-outline btn-sm"
				disabled={activeCount === 0}
				onclick={resetAll}
			>
				<AxIcon name="reset" size={15} />
				<span>Atur Ulang Semua</span>
			</button>
			<button
				type="button"
				class="btn btn-primary btn-sm"
				onclick={highlightWheelchairRoute}
			>
				<AxIcon name="wheelchair" size={15} />
				<span>Sorot Jalur Kursi Roda A10</span>
			</button>
		</footer>
	</div>
{/if}

<style>
	.a11y-svg-defs {
		position: absolute;
		width: 0;
		height: 0;
		pointer-events: none;
	}

	.a11y-guide {
		position: fixed;
		left: 0;
		right: 0;
		top: 0;
		height: 4px;
		background-color: var(--accent-terracotta);
		z-index: 190;
		pointer-events: none;
	}

	.a11y-mask {
		position: fixed;
		inset: 0;
		display: flex;
		flex-direction: column;
		z-index: 185;
		pointer-events: none;
	}

	.a11y-mask__band {
		background: rgba(5, 8, 16, 0.58);
	}

	.a11y-mask__clear {
		height: 156px;
		border-top: 2px solid var(--state-a11y);
		border-bottom: 2px solid var(--state-a11y);
	}

	.a11y-backdrop {
		position: fixed;
		inset: 0;
		background: rgba(7, 11, 20, 0.56);
		z-index: 140;
	}

	.a11y-drawer {
		position: fixed;
		top: 16px;
		right: 16px;
		bottom: 16px;
		width: min(440px, calc(100vw - 24px));
		z-index: 150;
		background-color: var(--bg-surface);
		border: 1px solid var(--border-strong);
		border-radius: var(--radius-lg);
		box-shadow: var(--shadow-drawer);
		display: flex;
		flex-direction: column;
		overflow: hidden;
		color: var(--text-primary);
	}

	.a11y-head {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: 12px;
		padding: 16px 18px;
		background-color: var(--bg-sunken);
		border-bottom: 1px solid var(--border-subtle);
	}

	.a11y-head h2 {
		font-size: 1.08rem;
	}

	.a11y-sub {
		margin-top: 3px;
		font-size: 0.78rem;
		color: var(--text-muted);
	}

	.a11y-head-actions {
		display: flex;
		align-items: center;
		gap: 8px;
		flex-shrink: 0;
	}

	.a11y-count {
		padding: 3px 8px;
		border-radius: var(--radius-xs);
		background-color: var(--state-a11y-bg);
		color: var(--state-a11y);
		font-size: 0.74rem;
		font-weight: 700;
	}

	.a11y-body {
		flex: 1 1 auto;
		overflow-y: auto;
		padding: 16px 18px;
		display: flex;
		flex-direction: column;
		gap: 18px;
	}

	.a11y-group {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}

	.a11y-group__title {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		font-size: 0.84rem;
		color: var(--text-secondary);
		text-transform: uppercase;
		letter-spacing: 0.04em;
	}

	.a11y-grid-2 {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 8px;
	}

	.a11y-tile {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 3px;
		min-height: 58px;
		padding: 10px 12px;
		border-radius: var(--radius-sm);
		border: 1px solid var(--border-subtle);
		background-color: var(--bg-sunken);
		color: var(--text-primary);
		text-align: left;
		font-family: inherit;
	}

	.a11y-tile strong {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		font-size: 0.84rem;
	}

	.a11y-tile span {
		font-size: 0.74rem;
		color: var(--text-muted);
	}

	.a11y-tile[aria-pressed='true'] {
		background-color: var(--brand-cobalt-soft);
		border-color: var(--brand-cobalt);
		color: var(--brand-cobalt);
	}

	.a11y-tile[aria-pressed='true'] span {
		color: var(--text-secondary);
	}

	.a11y-voice-row {
		display: flex;
		flex-direction: column;
		gap: 6px;
	}

	.a11y-read-btn {
		width: 100%;
	}

	.a11y-err {
		font-size: 0.78rem;
		color: var(--state-danger);
		font-weight: 600;
	}

	.a11y-stepper {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
		padding: 8px 12px;
		border-radius: var(--radius-sm);
		background-color: var(--bg-sunken);
		border: 1px solid var(--border-subtle);
	}

	.a11y-stepper__label {
		font-size: 0.84rem;
		font-weight: 600;
	}

	.a11y-stepper__btns {
		display: flex;
		gap: 6px;
	}

	.a11y-mini-btn {
		min-width: 44px;
		min-height: 38px;
		padding: 6px 10px;
		border-radius: var(--radius-xs);
		border: 1px solid var(--border-strong);
		background-color: var(--bg-surface);
		color: var(--text-primary);
		font-family: inherit;
		font-weight: 700;
	}

	.a11y-segmented {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 6px;
	}

	.a11y-seg-label {
		font-size: 0.8rem;
		font-weight: 600;
		color: var(--text-secondary);
		margin-right: 4px;
	}

	.a11y-pill,
	.a11y-toggle-btn {
		min-height: 40px;
		padding: 8px 12px;
		border-radius: var(--radius-sm);
		border: 1px solid var(--border-subtle);
		background-color: var(--bg-sunken);
		color: var(--text-primary);
		font-family: inherit;
		font-size: 0.8rem;
		font-weight: 600;
	}

	.a11y-pill[aria-pressed='true'],
	.a11y-toggle-btn[aria-pressed='true'] {
		background-color: var(--brand-cobalt);
		border-color: var(--brand-cobalt);
		color: var(--text-on-brand);
	}

	.a11y-foot {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		gap: 8px;
		padding: 12px 18px;
		border-top: 1px solid var(--border-subtle);
		background-color: var(--bg-sunken);
	}

	@media (max-width: 480px) {
		.a11y-grid-2 {
			grid-template-columns: 1fr;
		}
	}
</style>
