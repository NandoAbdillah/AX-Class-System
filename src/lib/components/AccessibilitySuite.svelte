<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import { campusUi } from '#lib/stores/campusUi.svelte.ts';
	import { createIndonesianTts, type TtsStatus } from '#lib/voice/indonesianTts.ts';

	interface A11ySettings {
		scale: 100 | 115 | 130 | 145;
		lineHeight: 'normal' | 'relaxed' | 'loose';
		letterSpacing: 'normal' | 'wide';
		dyslexiaFont: boolean;
		highContrast: boolean;
		monochrome: boolean;
		saturation: 'normal' | 'low' | 'high';
		highlightLinks: boolean;
		highlightHeadings: boolean;
		bigCursor: boolean;
		hideImages: boolean;
		stopMotion: boolean;
		readingGuide: boolean;
		readingMask: boolean;
	}

	const DEFAULT_SETTINGS: A11ySettings = {
		scale: 100,
		lineHeight: 'normal',
		letterSpacing: 'normal',
		dyslexiaFont: false,
		highContrast: false,
		monochrome: false,
		saturation: 'normal',
		highlightLinks: false,
		highlightHeadings: false,
		bigCursor: false,
		hideImages: false,
		stopMotion: false,
		readingGuide: false,
		readingMask: false
	};

	const STORAGE_KEY = 'lyfeeax-a11y-v1';
	const SCALE_STEPS: readonly A11ySettings['scale'][] = [100, 115, 130, 145];

	let settings = $state<A11ySettings>({ ...DEFAULT_SETTINGS });
	let guideY = $state(280);
	let readerStatus = $state<TtsStatus>('idle');
	let readerError = $state('');
	let drawerEl = $state<HTMLElement | null>(null);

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
		if (settings.highlightLinks) count++;
		if (settings.highlightHeadings) count++;
		if (settings.bigCursor) count++;
		if (settings.hideImages) count++;
		if (settings.stopMotion) count++;
		if (settings.readingGuide) count++;
		if (settings.readingMask) count++;
		return count;
	});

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
		setAttr('data-a11y-links', s.highlightLinks);
		setAttr('data-a11y-headings', s.highlightHeadings);
		setAttr('data-a11y-cursor', s.bigCursor);
		setAttr('data-a11y-hide-images', s.hideImages);
		setAttr('data-a11y-stop-motion', s.stopMotion);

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

	function updateSettings(patch: Partial<A11ySettings>) {
		settings = { ...settings, ...patch };
		syncHtmlAttributes(settings);
		saveSettings(settings);
	}

	function resetAll() {
		readerTts.stop();
		readerStatus = 'idle';
		readerError = '';
		settings = { ...DEFAULT_SETTINGS };
		syncHtmlAttributes(settings);
		saveSettings(settings);
	}

	function applyProfile(profile: 'dyslexia' | 'low-vision' | 'motion' | 'focus') {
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
		if (profile === 'motion') {
			updateSettings({ stopMotion: !settings.stopMotion });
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
		}
	}

	function readMainPageAloud() {
		readerTts.unlockAudio();
		readerError = '';
		if (readerStatus === 'speaking' || readerStatus === 'synthesizing' || readerStatus === 'loading-model') {
			readerTts.stop();
			readerStatus = 'idle';
			return;
		}

		const main = document.querySelector('main');
		const heading = main?.querySelector('h1')?.textContent?.trim() || 'LyfeeAX Gedung A10 UNESA';
		const lead = main?.querySelector('p')?.textContent?.trim() || '';
		const summary = `${heading}. ${lead}`.slice(0, 420);

		void readerTts.speak(summary, {
			voiceGender: campusUi.assistantVoiceGender,
			mood: 'calm',
			onStateChange(next, detail) {
				readerStatus = next;
				if (next === 'error') {
					readerError = detail === 'AUTOPLAY_BLOCKED'
						? 'Klik sekali lagi untuk memutar pembacaan halaman.'
						: 'Pembacaan suara tidak tersedia saat ini.';
				}
			}
		});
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
	});
</script>

<svelte:window onpointermove={handlePointerMove} onkeydown={handleKeydown} />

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
				<h2 id="a11y-suite-title" class="font-display">Pusat Aksesibilitas WCAG</h2>
				<p class="a11y-sub">
					Sesuaikan kontras, ukuran huruf, panduan baca, dan suara halaman di seluruh LyfeeAX.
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
				<h3 class="a11y-group__title">Profil Cepat</h3>
				<div class="a11y-grid-2">
					<button
						type="button"
						class="a11y-tile"
						aria-pressed={settings.dyslexiaFont}
						onclick={() => applyProfile('dyslexia')}
					>
						<strong>Ramah Disleksia</strong>
						<span>Font jelas, spasi lebar, garis baca</span>
					</button>
					<button
						type="button"
						class="a11y-tile"
						aria-pressed={settings.highContrast && settings.scale >= 130}
						onclick={() => applyProfile('low-vision')}
					>
						<strong>Low Vision</strong>
						<span>Teks 130%, kontras tinggi, kursor besar</span>
					</button>
					<button
						type="button"
						class="a11y-tile"
						aria-pressed={settings.stopMotion}
						onclick={() => applyProfile('motion')}
					>
						<strong>Sensitif Gerak</strong>
						<span>Hentikan animasi & transisi halaman</span>
					</button>
					<button
						type="button"
						class="a11y-tile"
						aria-pressed={settings.readingMask}
						onclick={() => applyProfile('focus')}
					>
						<strong>Fokus Baca</strong>
						<span>Masker fokus & sorotan judul</span>
					</button>
				</div>
			</section>

			<section class="a11y-group" aria-label="Pembaca layar dan teks">
				<h3 class="a11y-group__title">Suara &amp; Tipografi</h3>
				<div class="a11y-voice-row">
					<button
						type="button"
						class="btn btn-secondary btn-sm a11y-read-btn"
						onclick={readMainPageAloud}
					>
						{readerStatus === 'speaking' || readerStatus === 'synthesizing' || readerStatus === 'loading-model'
							? 'Hentikan Pembaca Halaman'
							: 'Bacakan Ringkasan Halaman (Suara AI)'}
					</button>
					{#if readerError}
						<p class="a11y-err" role="alert">{readerError}</p>
					{/if}
				</div>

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
				<h3 class="a11y-group__title">Warna &amp; Alat Bantu Visual</h3>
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
						aria-pressed={settings.bigCursor}
						onclick={() => updateSettings({ bigCursor: !settings.bigCursor })}
					>
						Kursor Besar
					</button>
					<button
						type="button"
						class="a11y-toggle-btn"
						aria-pressed={settings.hideImages}
						onclick={() => updateSettings({ hideImages: !settings.hideImages })}
					>
						Redupkan Gambar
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
				Atur Ulang Semua
			</button>
			<button
				type="button"
				class="btn btn-primary btn-sm"
				onclick={() => campusUi.dispatchAction({ type: 'toggle_a11y', enabled: true })}
			>
				Sorot Jalur Kursi Roda A10
			</button>
		</footer>
	</div>
{/if}

<style>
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
