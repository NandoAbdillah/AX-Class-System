<script lang="ts">
	import { onDestroy } from 'svelte';
	import type {
		AccessoryId,
		AssetTag,
		AvatarConfig,
		ExpressionId,
		Gender,
		GlassesId,
		HairStyleId,
		OutfitId,
		PropId
	} from '../../types';
	import { studio } from '../../stores/studio.svelte.ts';
	import { overlayDataUrl } from '../../data/overlays';
	import {
		ACCESSORY_ITEMS,
		ANGLE_ITEMS,
		basePreview,
		EXPRESSION_ITEMS,
		expressionThumb,
		GENDERS,
		GLASSES_ITEMS,
		HAIR_COLORS,
		HAIR_ITEMS,
		hairOverlayId,
		OUTFIT_ITEMS,
		outfitThumb,
		PROP_ITEMS,
		randomAvatarConfig,
		ZOOM,
		type CatalogItem
	} from '../../data/avatarCatalog';
	import type { IconName } from '../pixel/icons';
	import PixelButton from '../pixel/PixelButton.svelte';
	import PixelSlider from '../pixel/PixelSlider.svelte';
	import PixelTabs from '../pixel/PixelTabs.svelte';
	import PixelToggle from '../pixel/PixelToggle.svelte';
	import InventoryGrid from './InventoryGrid.svelte';

	type DeckTab = 'body' | 'outfit' | 'face' | 'hair' | 'extras' | 'props';

	interface DeckTabDef {
		id: DeckTab;
		label: string;
		icon: IconName;
	}

	interface DeckItem {
		id: string;
		label: string;
		description?: string;
		tags: AssetTag[];
		thumb?: string | null;
		thumbKind?: 'image' | 'overlay';
	}

	const TABS: DeckTabDef[] = [
		{ id: 'body', label: 'Body', icon: 'avatar' },
		{ id: 'outfit', label: 'Outfit', icon: 'shirt' },
		{ id: 'face', label: 'Face', icon: 'heart' },
		{ id: 'hair', label: 'Hair', icon: 'hair' },
		{ id: 'extras', label: 'Extras', icon: 'glasses' },
		{ id: 'props', label: 'Props', icon: 'star' }
	];

	let activeTab = $state<DeckTab>('body');

	const femalePreview = basePreview('female');
	const malePreview = basePreview('male');

	/* ------------------------------------------------------------------ */
	/* Memoized inventory item arrays (data URLs are cached in overlays.ts) */
	/* ------------------------------------------------------------------ */

	function toOutfitItem(item: CatalogItem<OutfitId>): DeckItem {
		const real = outfitThumb(studio.avatar.gender, item.id);
		return {
			id: item.id,
			label: item.label,
			description: item.description,
			tags: [...item.tags],
			thumb: real,
			thumbKind: 'image'
		};
	}

	const thumbAvatar = $derived({ ...studio.avatar, viewAngle: 'front' as const });

	function toExpressionItem(item: CatalogItem<ExpressionId>): DeckItem {
		const real = expressionThumb(studio.avatar.gender, item.id);
		const tags: AssetTag[] = [...item.tags];
		if (real && !tags.includes('OFFICIAL')) tags.push('OFFICIAL');
		if (!real && !tags.includes('MODULAR')) tags.push('MODULAR');
		return {
			id: item.id,
			label: item.label,
			description: item.description,
			tags,
			thumb: real ?? overlayDataUrl(`expression-${item.id}`, thumbAvatar),
			thumbKind: real ? 'image' : 'overlay'
		};
	}

	const outfitItems = $derived(OUTFIT_ITEMS.map(toOutfitItem));
	const expressionItems = $derived(EXPRESSION_ITEMS.map(toExpressionItem));

	const hairItems = $derived(
		HAIR_ITEMS.map((item): DeckItem => {
			const overlayId = hairOverlayId(item.id);
			return {
				id: item.id,
				label: item.label,
				description: item.description,
				tags: item.tags,
				thumb: overlayId ? overlayDataUrl(overlayId, thumbAvatar) : basePreview(studio.avatar.gender),
				thumbKind: overlayId ? 'overlay' : 'image'
			};
		})
	);

	const glassesItems = $derived(
		GLASSES_ITEMS.map(
			(item): DeckItem => ({
				id: item.id,
				label: item.label,
				description: item.description,
				tags: item.tags,
				thumb: item.id === 'none' ? null : overlayDataUrl(`glasses-${item.id}`, thumbAvatar),
				thumbKind: 'overlay'
			})
		)
	);

	const accessoryItems = $derived(
		ACCESSORY_ITEMS.map(
			(item): DeckItem => ({
				id: item.id,
				label: item.label,
				description: item.description,
				tags: item.tags,
				thumb: item.id === 'none' ? null : overlayDataUrl(`accessory-${item.id}`, thumbAvatar),
				thumbKind: 'overlay'
			})
		)
	);

	const propItems = $derived(
		PROP_ITEMS.map(
			(item): DeckItem => ({
				id: item.id,
				label: item.label,
				description: item.description,
				tags: item.tags,
				thumb: item.id === 'none' ? null : overlayDataUrl(`prop-${item.id}`, thumbAvatar),
				thumbKind: 'overlay'
			})
		)
	);

	/* ------------------------------------------------------------------ */
	/* Equip actions                                                       */
	/* ------------------------------------------------------------------ */

	function setGender(gender: Gender): void {
		studio.equip({ gender });
	}

	function selectOutfit(id: string): void {
		studio.equip({ outfit: id as OutfitId });
	}

	function selectExpression(id: string): void {
		studio.equip({ expression: id as ExpressionId });
	}

	function selectHair(id: string): void {
		studio.equip({ hairStyle: id as HairStyleId });
	}

	function selectGlasses(id: string): void {
		studio.equip({ glasses: id as GlassesId });
	}

	function selectAccessory(id: string): void {
		studio.equip({ accessory: id as AccessoryId });
	}

	function selectProp(id: string): void {
		studio.equip({ prop: id as PropId });
	}

	/* ------------------------------------------------------------------ */
	/* Slot-machine randomizer (~900 ms, timers always cleaned up)         */
	/* ------------------------------------------------------------------ */

	const ROLL_INTERVAL_MS = 90;
	const ROLL_TICKS = 10;

	let rolling = $state(false);
	let rollLine = $state('');
	let rollTimer: ReturnType<typeof setInterval> | null = null;

	function stopRoll(): void {
		if (rollTimer) {
			clearInterval(rollTimer);
			rollTimer = null;
		}
	}

	function describeRoll(config: AvatarConfig): string {
		return `${config.hairStyle} · ${config.outfit} · ${config.expression}`;
	}

	function randomize(): void {
		if (rolling) return;
		if (studio.reducedMotion) {
			const next = randomAvatarConfig(studio.avatar);
			rollLine = describeRoll(next);
			studio.equip(next);
			return;
		}

		rolling = true;
		let ticks = 0;
		let candidate = randomAvatarConfig(studio.avatar);
		rollLine = describeRoll(candidate);
		rollTimer = setInterval(() => {
			candidate = randomAvatarConfig(studio.avatar);
			rollLine = describeRoll(candidate);
			ticks += 1;
			if (ticks >= ROLL_TICKS) {
				stopRoll();
				rolling = false;
				studio.equip(candidate);
			}
		}, ROLL_INTERVAL_MS);
	}

	onDestroy(stopRoll);
</script>

<section class="deck" aria-label="Avatar controls">
	<div class="deck__head">
		<h2 class="deck__title font-ui">LOADOUT</h2>
		<span class="deck__hint font-mono">TAB → GRID → EQUIP</span>
	</div>

	<div class="deck__tabs pixel-scroll">
		<PixelTabs tabs={TABS} value={activeTab} label="Avatar categories" onchange={(id) => (activeTab = id)} />
	</div>

	<div class="deck__body">
		{#if activeTab === 'body'}
			<div class="deck__section">
				<h3 class="deck__label font-ui">GENDER</h3>
				<div class="gender">
					{#each GENDERS as genderOption (genderOption.id)}
						<button
							type="button"
							class="gender__card"
							class:is-selected={studio.avatar.gender === genderOption.id}
							aria-pressed={studio.avatar.gender === genderOption.id}
							onclick={() => setGender(genderOption.id)}
						>
							<span class="gender__thumb">
								{#if genderOption.id === 'female' && femalePreview}
									<img src={femalePreview} alt="" draggable="false" />
								{:else if genderOption.id === 'male' && malePreview}
									<img src={malePreview} alt="" draggable="false" />
								{/if}
							</span>
							<span class="gender__name font-ui">{genderOption.label}</span>
						</button>
					{/each}
				</div>
			</div>

			<div class="deck__section">
				<h3 class="deck__label font-ui">ANGLE</h3>
				<div class="angle-rail" role="group" aria-label="Viewing angle">
					{#each ANGLE_ITEMS as angle (angle.id)}
						<PixelButton
							size="sm"
							variant={studio.avatar.viewAngle === angle.id ? 'primary' : 'default'}
							pressed={studio.avatar.viewAngle === angle.id}
							onclick={() => studio.equip({ viewAngle: angle.id })}
						>
							{angle.label}
						</PixelButton>
					{/each}
				</div>
			</div>

			<div class="deck__section">
				<PixelSlider
					label="Zoom"
					value={studio.avatar.zoom}
					min={ZOOM.min}
					max={ZOOM.max}
					step={ZOOM.step}
					unit="×"
					onchange={(value) => studio.equip({ zoom: value })}
				/>
			</div>

			<div class="deck__section deck__section--row">
				<PixelToggle
					label="Rim light"
					checked={studio.avatar.rimLight}
					onchange={(checked) => studio.equip({ rimLight: checked })}
				/>
			</div>
		{:else if activeTab === 'outfit'}
			<InventoryGrid
				items={outfitItems}
				selectedId={studio.avatar.outfit}
				label="Outfits"
				columns={3}
				onselect={selectOutfit}
			/>
		{:else if activeTab === 'face'}
			<InventoryGrid
				items={expressionItems}
				selectedId={studio.avatar.expression}
				label="Expressions"
				columns={3}
				onselect={selectExpression}
			/>
		{:else if activeTab === 'hair'}
			<InventoryGrid
				items={hairItems}
				selectedId={studio.avatar.hairStyle}
				label="Hair styles"
				columns={3}
				onselect={selectHair}
			/>
			<div class="deck__section">
				<h3 class="deck__label font-ui">HAIR COLOUR</h3>
				<div class="swatches" role="group" aria-label="Hair colour">
					{#each HAIR_COLORS as color (color.value)}
						<button
							type="button"
							class="swatch"
							class:is-selected={studio.avatar.hairColor === color.value}
							style:--swatch={color.value}
							aria-label={color.label}
							aria-pressed={studio.avatar.hairColor === color.value}
							onclick={() => studio.equip({ hairColor: color.value })}
						>
							<span class="swatch__chip"></span>
						</button>
					{/each}
				</div>
			</div>
		{:else if activeTab === 'extras'}
			<div class="deck__section">
				<h3 class="deck__label font-ui">GLASSES</h3>
				<InventoryGrid
					items={glassesItems}
					selectedId={studio.avatar.glasses}
					label="Glasses"
					columns={4}
					onselect={selectGlasses}
				/>
			</div>
			<div class="deck__section">
				<h3 class="deck__label font-ui">ACCESSORIES</h3>
				<InventoryGrid
					items={accessoryItems}
					selectedId={studio.avatar.accessory}
					label="Accessories"
					columns={4}
					onselect={selectAccessory}
				/>
			</div>
		{:else}
			<InventoryGrid
				items={propItems}
				selectedId={studio.avatar.prop}
				label="Held props"
				columns={4}
				onselect={selectProp}
			/>
		{/if}
	</div>

	<footer class="deck__footer">
		<PixelButton variant="accent" onclick={randomize} disabled={rolling}>
			{rolling ? 'ROLLING…' : 'Randomize (RNG)'}
		</PixelButton>
		<p class="deck__roll font-mono" aria-live="polite">{rollLine}</p>
	</footer>
</section>

<style>
	.deck {
		display: grid;
		gap: var(--space-3);
		min-width: 0;
		padding: var(--space-4);
		border: 2px solid var(--ti-navy);
		border-radius: var(--radius-lg);
		background: var(--ti-surface);
		box-shadow: 0 4px 0 0 var(--ti-shadow);
	}

	.deck__head {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--space-2);
		padding-bottom: var(--space-2);
		border-bottom: 2px solid var(--ti-surface-sunken);
	}

	.deck__title {
		margin: 0;
		font-size: 0.9rem;
		color: var(--ti-navy);
	}

	.deck__hint {
		font-size: 0.65rem;
		letter-spacing: 0.04em;
		color: var(--ti-ink-soft);
	}

	.deck__tabs {
		min-width: 0;
	}

	.deck__body {
		display: grid;
		gap: var(--space-3);
		min-height: 220px;
	}

	.deck__section {
		display: grid;
		gap: var(--space-2);
		min-width: 0;
	}

	.deck__section--row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		flex-wrap: wrap;
	}

	.deck__label {
		margin: 0;
		font-size: 0.72rem;
		letter-spacing: 0.04em;
		color: var(--ti-orange-deep);
	}

	.gender {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--space-2);
	}

	.gender__card {
		display: grid;
		justify-items: center;
		gap: 8px;
		min-width: 0;
		padding: 8px;
		border: 2px solid var(--ti-navy);
		border-radius: var(--radius-md);
		background: var(--ti-surface-alt);
		color: var(--ti-ink);
		cursor: pointer;
		box-shadow: 0 3px 0 0 var(--ti-shadow);
		transition:
			transform 130ms cubic-bezier(0.22, 1, 0.36, 1),
			background-color 130ms ease;
	}

	.gender__card:hover {
		transform: translateY(-2px);
	}

	.gender__card.is-selected {
		background: var(--ti-yellow-soft);
		border-color: var(--ti-orange-deep);
		box-shadow: inset 0 -3px 0 0 var(--ti-gold);
		transform: translateY(1px);
	}

	.gender__thumb {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 100%;
		height: 112px;
		padding: 4px;
		border: 1.5px solid rgb(11 45 107 / 0.25);
		border-radius: var(--radius-sm);
		background: var(--ti-surface);
		overflow: hidden;
	}

	.gender__thumb img {
		max-height: 100%;
		max-width: 100%;
		width: auto;
		height: auto;
		object-fit: contain;
		image-rendering: auto;
	}

	.gender__name {
		font-size: 0.78rem;
	}

	.angle-rail {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}

	.swatches {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}

	.swatch {
		display: grid;
		place-items: center;
		width: 34px;
		height: 34px;
		padding: 3px;
		border: 2px solid var(--ti-navy);
		border-radius: 50%;
		background: var(--ti-surface);
		cursor: pointer;
		transition: transform 130ms ease;
	}

	.swatch:hover {
		transform: translateY(-2px);
	}

	.swatch.is-selected {
		border-color: var(--ti-orange-deep);
		box-shadow: 0 0 0 2px var(--ti-yellow);
		transform: scale(1.06);
	}

	.swatch__chip {
		width: 100%;
		height: 100%;
		border-radius: 50%;
		background: var(--swatch);
		box-shadow: inset 0 -3px 0 0 rgb(0 0 0 / 0.16);
	}

	.deck__footer {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
		padding-top: var(--space-2);
		border-top: 2px solid var(--ti-surface-sunken);
	}

	.deck__roll {
		flex: 1;
		min-width: 0;
		margin: 0;
		font-size: 0.72rem;
		color: var(--ti-ink-soft);
		overflow-wrap: anywhere;
	}

	@media (max-width: 520px) {
		.gender__thumb {
			height: 92px;
		}
	}
</style>
