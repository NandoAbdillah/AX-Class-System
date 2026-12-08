<script lang="ts">
	import { onMount } from 'svelte';
	import PixelBadge from '../pixel/PixelBadge.svelte';
	import PixelButton from '../pixel/PixelButton.svelte';
	import PixelIcon from '../pixel/PixelIcon.svelte';
	import PixelTabs from '../pixel/PixelTabs.svelte';
	import PixelToggle from '../pixel/PixelToggle.svelte';
	import type { IconName } from '../pixel/icons';
	import { rafStats, subscribeFrame } from '../../engine/rafLoop';
	import { playSfx } from '../../engine/sfx';
	import { studio } from '../../stores/studio.svelte';
	import type { StudioModule, ThemeMode } from '../../types';

	const MODE_TABS: { id: StudioModule; label: string; icon: IconName }[] = [
		{ id: 'campus', label: 'Campus 3D', icon: 'building' },
		{ id: 'avatar', label: 'Avatar Studio', icon: 'avatar' },
		{ id: 'lab', label: 'Animation Lab', icon: 'lab' },
		{ id: 'inspector', label: 'Inspector', icon: 'terminal' }
	];

	const THEME_ORDER: readonly ThemeMode[] = ['day', 'sunset', 'night'];
	const FPS_SAMPLE_MS = 500;

	let themeIcon: IconName = $derived(
		studio.theme === 'day' ? 'sun' : studio.theme === 'sunset' ? 'sunset' : 'moon'
	);

	function cycleTheme(): void {
		const index = THEME_ORDER.indexOf(studio.theme);
		studio.setTheme(THEME_ORDER[(index + 1) % THEME_ORDER.length]);
	}

	function handleSfx(on: boolean): void {
		studio.setSfx(on);
		if (on) playSfx('click');
	}

	onMount(() => {
		let elapsed = 0;
		return subscribeFrame((dt) => {
			elapsed += dt;
			if (elapsed < FPS_SAMPLE_MS) return;
			elapsed = 0;
			const stats = rafStats();
			studio.setPerf(stats.fps, stats.frameMs);
		});
	});
</script>

<header class="topbar" aria-label="A10 Studio HUD">
	<div class="topbar__brand">
		<img
			class="topbar__logo hd-art"
			src="/images/unesa.png"
			alt="Logo UNESA"
			width="38"
			height="38"
		/>
		<div class="topbar__brand-copy">
			<span class="topbar__kicker font-ui">A10 CAMPUS STUDIO</span>
			<h1 class="topbar__title font-display">Teknik Informatika • UNESA</h1>
		</div>
	</div>

	<div class="topbar__modes">
		<PixelTabs
			tabs={MODE_TABS}
			value={studio.module}
			label="Studio modules"
			onchange={(id) => studio.setModule(id)}
		/>
	</div>

	<div class="topbar__controls">
		<PixelButton
			variant="ghost"
			size="sm"
			ariaLabel={`Theme ${studio.theme}. Cycle theme.`}
			title="Cycle theme"
			onclick={cycleTheme}
		>
			<PixelIcon name={themeIcon} size={14} />
			<span class="topbar__control-text font-ui">{studio.theme}</span>
		</PixelButton>

		<PixelToggle checked={studio.sfxEnabled} label="SFX" onchange={handleSfx} />

		<PixelToggle
			checked={studio.reducedMotion}
			label="Reduce motion"
			onchange={(on) => studio.setReducedMotion(on)}
		/>

		<span class="topbar__fps">
			<PixelBadge tone="info">
				<PixelIcon name="fps" size={12} />
				<span>{studio.fps} FPS</span>
				<span class="topbar__fps-ms">{studio.frameMs} MS</span>
			</PixelBadge>
		</span>
	</div>
</header>

<style>
	.topbar {
		position: sticky;
		top: 0;
		z-index: 40;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
		padding: var(--space-3) var(--space-4);
		background: var(--ti-surface);
		color: var(--ti-text);
		border-bottom: 2px solid var(--ti-navy);
		box-shadow: 0 4px 0 0 var(--ti-shadow);
	}

	.topbar__brand {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		min-width: 0;
	}

	.topbar__logo {
		width: 38px;
		height: 38px;
		padding: 3px;
		border: 2px solid var(--ti-navy);
		border-radius: var(--radius-sm);
		object-fit: contain;
		background: var(--ti-surface-alt);
	}

	.topbar__brand-copy {
		display: grid;
		gap: 1px;
		min-width: 0;
	}

	.topbar__kicker {
		font-size: 0.65rem;
		letter-spacing: 0.06em;
		color: var(--ti-orange-deep);
	}

	.topbar__title {
		margin: 0;
		font-size: 0.95rem;
		color: var(--ti-navy);
		white-space: nowrap;
	}

	.topbar__modes {
		min-width: 0;
	}

	.topbar__controls {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: flex-end;
		gap: var(--space-2);
		min-width: 0;
	}

	.topbar__control-text {
		font-size: 0.7rem;
		text-transform: uppercase;
	}

	.topbar__fps {
		display: inline-flex;
		font-family: var(--font-mono);
	}

	.topbar__fps-ms {
		opacity: 0.75;
	}

	@media (max-width: 900px) {
		.topbar__controls {
			justify-content: flex-start;
		}
	}

	@media (max-width: 520px) {
		.topbar {
			padding: var(--space-2) var(--space-3);
		}

		.topbar__title {
			font-size: 0.85rem;
			white-space: normal;
		}

		.topbar__control-text {
			display: none;
		}
	}
</style>
