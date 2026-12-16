<script lang="ts">
	import type { Component } from 'svelte';
	import { campusUi } from '#lib/stores/campusUi.svelte.ts';
	import presetExplorer from '#lib/assets/thumbs/preset-explorer.webp';
	import presetTechie from '#lib/assets/thumbs/preset-techie.webp';

	let DrawerComp = $state<Component<any> | null>(null);
	let autoOpenOnMount = $state(false);
	let loadingModule = false;

	const isFemale = $derived(campusUi.assistantVoiceGender === 'female');
	const activePersonaName = $derived(isFemale ? 'Lyfee' : 'Axa');
	const fabThumb = $derived(isFemale ? presetExplorer : presetTechie);

	function loadDrawer(openAfterLoad = false) {
		if (openAfterLoad) {
			autoOpenOnMount = true;
			campusUi.assistantOpen = true;
		}
		if (DrawerComp || loadingModule) return;
		loadingModule = true;
		import('#lib/components/lyfeeax/AxAssistantDrawer.svelte')
			.then((mod) => {
				DrawerComp = mod.default;
			})
			.catch(() => {
				loadingModule = false;
			});
	}

	$effect(() => {
		if (campusUi.assistantOpen && !DrawerComp) {
			loadDrawer(true);
		}
	});
</script>

{#if DrawerComp}
	<DrawerComp autoOpen={autoOpenOnMount} />
{:else}
	<div class="ax-assist">
		<button
			type="button"
			class="ax-assist__fab"
			data-tour="assistant"
			onpointerenter={() => loadDrawer(false)}
			onfocus={() => loadDrawer(false)}
			onclick={() => loadDrawer(true)}
		>
			<span class="ax-fab__portrait" aria-hidden="true">
				<img
					class="ax-fab__img"
					src={fabThumb}
					alt=""
					width="36"
					height="36"
					draggable="false"
					loading="eager"
					decoding="async"
				/>
			</span>
			<span class="ax-fab__copy">
				<span class="ax-fab__name">Panggil {activePersonaName}</span>
				<span class="ax-fab__hint font-mono">LIVE AI · A10</span>
			</span>
			<span class="sr-only"> - Asisten AI cari ruang cepat Gedung A10</span>
		</button>
	</div>
{/if}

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

	.ax-fab__img {
		width: 36px;
		height: 36px;
		display: block;
		object-fit: cover;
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

		.ax-assist__fab {
			padding: 4px;
			min-height: 48px;
			min-width: 48px;
		}

		.ax-fab__copy {
			display: none;
		}
	}
</style>
