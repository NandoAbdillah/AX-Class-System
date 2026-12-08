/**
 * LyfeeAX asset manifest: single source of truth for chibi avatar and 3D building assets.
 *
 * Path mapping (copied from reference-assets, originals untouched):
 *   reference-assets/avatar_assets (2)/*.png        -> /studio/avatar/male/**
 *   reference-assets/avatar_assets_female/*.png     -> /studio/avatar/female/**
 *   reference-assets/3d A10/A10.glb                 -> /studio/models/A10.glb
 *   static/images/unesa.png (already in repo)       -> /images/unesa.png
 *
 * Views: *_front -> front, *_back -> back, *_side -> side,
 *        *_three_quarter -> three-quarter, *_fitted_preview -> fitted-preview.
 *
 * Entries with kind 'modular-overlay' are NOT files: they are procedural SVG
 * slots rendered by later waves (src is 'overlay:<overlayId>').
 */
import type { AssetEntry, AssetGroup, AssetTag, Gender } from '../types';

/** Avatar layer stacking order shared by every consumer (matches AvatarLayerId). */
const Z = {
	backProp: 5,
	base: 10,
	outfit: 20,
	expression: 30,
	hair: 40,
	glasses: 50,
	accessory: 55,
	heldProp: 60,
	vfx: 70
} as const;

const MALE_EMOTES = [
	['neutral', 'Neutral'],
	['happy', 'Happy'],
	['sad', 'Sad'],
	['shy', 'Shy'],
	['thinking', 'Thinking']
] as const;

const emoteAssets: AssetEntry[] = MALE_EMOTES.map(([id, label]) => ({
	id: `expression.${id}.male`,
	group: 'expression',
	label: `${label} emote (male)`,
	kind: 'image',
	src: `/studio/avatar/male/emotes/emote_${id}.png`,
	gender: 'male',
	z: Z.expression,
	tags: ['OFFICIAL']
}));

const FEMALE_FACES = [
	['cheerful', 'Cheerful'],
	['determined', 'Determined'],
	['playful', 'Playful'],
	['shy', 'Shy'],
	['thinking', 'Thinking'],
	['worried', 'Worried']
] as const;

const femaleFaceAssets: AssetEntry[] = FEMALE_FACES.map(([id, label]) => ({
	id: `expression.face.${id}.female`,
	group: 'expression',
	label: `${label} face (female)`,
	kind: 'image',
	src: `/studio/avatar/female/faces/face_${id}.png`,
	gender: 'female',
	z: Z.expression,
	tags: ['OFFICIAL']
}));

const BASE_VIEWS = [
	['front', 'front'],
	['back', 'back'],
	['side', 'side'],
	['three-quarter', 'three-quarter'],
	['preview', 'preview']
] as const;

const femaleBaseAssets: AssetEntry[] = BASE_VIEWS.map(([view, fileSuffix]) => ({
	id: `base.${view}.female`,
	group: 'base',
	label: `Female base body (${view})`,
	kind: 'image',
	src: `/studio/avatar/female/base/base_${fileSuffix}.png`,
	gender: 'female',
	z: Z.base,
	tags: ['OFFICIAL']
}));

interface OutfitSource {
	gender: Gender;
	outfit: string;
	outfitLabel: string;
	dir: string;
	filePrefix: string;
	tags: AssetTag[];
}

const OUTFIT_SOURCES: readonly OutfitSource[] = [
	{
		gender: 'male',
		outfit: 'almamater',
		outfitLabel: 'UNESA almamater',
		dir: '/studio/avatar/male/outfits/almamater',
		filePrefix: 'almamater',
		tags: ['OFFICIAL']
	},
	{
		gender: 'male',
		outfit: 'pdh',
		outfitLabel: 'Informatics PDH',
		dir: '/studio/avatar/male/outfits/pdh',
		filePrefix: 'pdh',
		tags: ['OFFICIAL', 'PDH']
	},
	{
		gender: 'male',
		outfit: 'casual',
		outfitLabel: 'White casual',
		dir: '/studio/avatar/male/outfits/casual',
		filePrefix: 'casual',
		tags: ['OFFICIAL', 'CASUAL']
	},
	{
		gender: 'female',
		outfit: 'pdh',
		outfitLabel: 'Informatics PDH',
		dir: '/studio/avatar/female/outfits/pdh',
		filePrefix: 'pdh',
		tags: ['OFFICIAL', 'PDH']
	},
	{
		gender: 'female',
		outfit: 'casual',
		outfitLabel: 'White casual',
		dir: '/studio/avatar/female/outfits/casual',
		filePrefix: 'casual',
		tags: ['OFFICIAL', 'CASUAL']
	}
];

const OUTFIT_VIEWS = [
	['front', 'Front', 'front'],
	['back', 'Back', 'back'],
	['side', 'Side', 'side'],
	['three-quarter', 'Three-quarter', 'three-quarter'],
	['fitted-preview', 'Fitted preview', 'fitted-preview']
] as const;

const outfitAssets: AssetEntry[] = OUTFIT_SOURCES.flatMap((source) =>
	OUTFIT_VIEWS.map(([view, viewLabel, fileSuffix]) => ({
		id: `outfit.${source.outfit}.${view}.${source.gender}`,
		group: 'outfit' as AssetGroup,
		label: `${source.outfitLabel} · ${viewLabel} (${source.gender})`,
		kind: 'image' as const,
		src: `${source.dir}/${source.filePrefix}_${fileSuffix}.png`,
		gender: source.gender,
		z: Z.outfit,
		tags: source.tags
	}))
);

const overlayAssets: AssetEntry[] = [
	{
		// Side/back male base silhouettes are drawn as smooth chibi vector SVGs.
		id: 'base.body.male',
		group: 'base',
		label: 'Male chibi base body (vector)',
		kind: 'modular-overlay',
		src: 'overlay:male-base-body',
		gender: 'male',
		z: Z.base,
		tags: ['MODULAR']
	},
	{
		// Natural hair uses the character's original illustrated hair.
		id: 'hair.natural',
		group: 'hair',
		label: 'Natural original hair',
		kind: 'modular-overlay',
		src: 'overlay:hair-natural',
		gender: 'all',
		z: Z.hair,
		tags: ['OFFICIAL']
	},
	{
		// No hair PNGs exist for either gender; hairstyles are procedural pixel overlays.
		id: 'hair.spiky',
		group: 'hair',
		label: 'Spiky hair (procedural)',
		kind: 'modular-overlay',
		src: 'overlay:hair-spiky',
		gender: 'all',
		z: Z.hair,
		tags: ['MODULAR']
	},
	{
		// No hair PNGs exist for either gender; hairstyles are procedural pixel overlays.
		id: 'hair.side-swept',
		group: 'hair',
		label: 'Side-swept hair (procedural)',
		kind: 'modular-overlay',
		src: 'overlay:hair-side-swept',
		gender: 'all',
		z: Z.hair,
		tags: ['MODULAR']
	},
	{
		// No hair PNGs exist for either gender; hairstyles are procedural pixel overlays.
		id: 'hair.bob',
		group: 'hair',
		label: 'Bob hair (procedural)',
		kind: 'modular-overlay',
		src: 'overlay:hair-bob',
		gender: 'all',
		z: Z.hair,
		tags: ['MODULAR']
	},
	{
		// No hair PNGs exist for either gender; hairstyles are procedural pixel overlays.
		id: 'hair.ponytail',
		group: 'hair',
		label: 'Ponytail hair (procedural)',
		kind: 'modular-overlay',
		src: 'overlay:hair-ponytail',
		gender: 'all',
		z: Z.hair,
		tags: ['MODULAR']
	},
	{
		// No hair PNGs exist for either gender; hairstyles are procedural pixel overlays.
		id: 'hair.curly',
		group: 'hair',
		label: 'Curly hair (procedural)',
		kind: 'modular-overlay',
		src: 'overlay:hair-curly',
		gender: 'all',
		z: Z.hair,
		tags: ['MODULAR']
	},
	{
		// Glasses are not part of the reference assets; drawn as a modular overlay.
		id: 'glasses.slim-black',
		group: 'glasses',
		label: 'Slim black glasses (procedural)',
		kind: 'modular-overlay',
		src: 'overlay:glasses-slim-black',
		gender: 'all',
		z: Z.glasses,
		tags: ['MODULAR']
	},
	{
		// Glasses are not part of the reference assets; drawn as a modular overlay.
		id: 'glasses.retro',
		group: 'glasses',
		label: 'Retro glasses (procedural)',
		kind: 'modular-overlay',
		src: 'overlay:glasses-retro',
		gender: 'all',
		z: Z.glasses,
		tags: ['MODULAR']
	},
	{
		// Glasses are not part of the reference assets; drawn as a modular overlay.
		id: 'glasses.gold',
		group: 'glasses',
		label: 'Gold glasses (procedural)',
		kind: 'modular-overlay',
		src: 'overlay:glasses-gold',
		gender: 'all',
		z: Z.glasses,
		tags: ['MODULAR']
	},
	{
		// Accessories are not part of the reference assets; drawn as modular overlays.
		id: 'accessory.lanyard',
		group: 'accessory',
		label: 'UNESA lanyard (procedural)',
		kind: 'modular-overlay',
		src: 'overlay:accessory-lanyard',
		gender: 'all',
		z: Z.accessory,
		tags: ['MODULAR']
	},
	{
		// Accessories are not part of the reference assets; drawn as modular overlays.
		id: 'accessory.headset',
		group: 'accessory',
		label: 'Dev headset (procedural)',
		kind: 'modular-overlay',
		src: 'overlay:accessory-headset',
		gender: 'all',
		z: Z.accessory,
		tags: ['MODULAR']
	},
	{
		// Accessories are not part of the reference assets; drawn as modular overlays.
		id: 'accessory.earring',
		group: 'accessory',
		label: 'Stud earring (vector)',
		kind: 'modular-overlay',
		src: 'overlay:accessory-earring',
		gender: 'all',
		z: Z.accessory,
		tags: ['MODULAR']
	},
	{
		// Props are not part of the reference assets; drawn as modular overlays.
		id: 'prop.laptop',
		group: 'prop',
		label: 'Dev laptop (vector)',
		kind: 'modular-overlay',
		src: 'overlay:prop-laptop',
		gender: 'all',
		z: Z.heldProp,
		tags: ['MODULAR']
	},
	{
		// Props are not part of the reference assets; drawn as modular overlays.
		id: 'prop.gamepad',
		group: 'prop',
		label: 'Cozy gamepad (vector)',
		kind: 'modular-overlay',
		src: 'overlay:prop-gamepad',
		gender: 'all',
		z: Z.heldProp,
		tags: ['MODULAR']
	},
	{
		// Props are not part of the reference assets; drawn as modular overlays.
		id: 'prop.coffee',
		group: 'prop',
		label: 'Coffee mug (procedural)',
		kind: 'modular-overlay',
		src: 'overlay:prop-coffee',
		gender: 'all',
		z: Z.heldProp,
		tags: ['MODULAR']
	},
	{
		// No emote/face PNG exists for the 'surprised' expression id; procedural overlay.
		id: 'expression.surprised',
		group: 'expression',
		label: 'Surprised expression (procedural)',
		kind: 'modular-overlay',
		src: 'overlay:expression-surprised',
		gender: 'all',
		z: Z.expression,
		tags: ['MODULAR']
	},
	{
		// No emote/face PNG exists for the 'talking' expression id; procedural overlay.
		id: 'expression.talking',
		group: 'expression',
		label: 'Talking expression (procedural)',
		kind: 'modular-overlay',
		src: 'overlay:expression-talking',
		gender: 'all',
		z: Z.expression,
		tags: ['MODULAR']
	},
	{
		// No emote/face PNG exists for the 'winking' expression id; procedural overlay.
		id: 'expression.winking',
		group: 'expression',
		label: 'Winking expression (procedural)',
		kind: 'modular-overlay',
		src: 'overlay:expression-winking',
		gender: 'all',
		z: Z.expression,
		tags: ['MODULAR']
	},
	{
		// No emote/face PNG exists for the 'focused' expression id; procedural overlay.
		id: 'expression.focused',
		group: 'expression',
		label: 'Focused expression (procedural)',
		kind: 'modular-overlay',
		src: 'overlay:expression-focused',
		gender: 'all',
		z: Z.expression,
		tags: ['MODULAR']
	},
	{
		// Particles are canvas-rendered at runtime (particlePool), never a PNG.
		id: 'vfx.particles',
		group: 'vfx',
		label: 'Sparkle particles (procedural)',
		kind: 'modular-overlay',
		src: 'overlay:vfx-particles',
		gender: 'all',
		z: Z.vfx,
		tags: ['MODULAR']
	}
];

export const ASSETS: AssetEntry[] = [
	...femaleBaseAssets,
	...outfitAssets,
	...emoteAssets,
	...femaleFaceAssets,
	...overlayAssets
];

export interface BuildingAsset {
	id: string;
	group: 'building';
	label: string;
	kind: 'model';
	src: string;
}

/** Gedung A10 is the only 3D asset; it is 45 MB and must never be inlined. */
export const BUILDING_ASSET: BuildingAsset = {
	id: 'building.a10',
	group: 'building',
	label: 'Gedung A10 (3D)',
	kind: 'model',
	src: '/studio/models/A10.glb'
};

/** Existing UNESA logo; reused in place, never copied. */
export const UNESA_LOGO = '/images/unesa.png';

const assetsById = new Map(ASSETS.map((asset) => [asset.id, asset]));

export function assetById(id: string): AssetEntry | undefined {
	return assetsById.get(id);
}

export function assetsByGroup(group: AssetGroup): AssetEntry[] {
	return ASSETS.filter((asset) => asset.group === group);
}

export function assetsForGender(gender: Gender): AssetEntry[] {
	return ASSETS.filter((asset) => asset.gender === gender || asset.gender === 'all');
}
