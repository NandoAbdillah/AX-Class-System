/**
 * Avatar Studio catalog: single source for UI metadata and resolving an
 * `AvatarConfig` to official chibi PNGs or smooth vector chibi overlays.
 */
import { assetById } from './assetManifest';
import type {
	AccessoryId,
	AssetTag,
	AvatarConfig,
	ExpressionId,
	Gender,
	GlassesId,
	HairStyleId,
	OutfitId,
	PropId,
	ViewAngle
} from '../types';

export interface CatalogItem<T extends string> {
	id: T;
	label: string;
	description: string;
	tags: AssetTag[];
}

export const OUTFIT_ITEMS: CatalogItem<OutfitId>[] = [
	{
		id: 'almamater',
		label: 'Almamater',
		description: 'Jas almamater biru navy UNESA dengan emblem emas.',
		tags: ['OFFICIAL']
	},
	{
		id: 'informatics-pdh',
		label: 'Informatics PDH',
		description: 'Seragam PDH resmi Teknik Informatika UNESA.',
		tags: ['OFFICIAL', 'PDH']
	},
	{
		id: 'casual',
		label: 'White casual',
		description: 'Kemeja putih santai untuk sesi studio harian.',
		tags: ['OFFICIAL', 'CASUAL']
	}
];

export const EXPRESSION_ITEMS: CatalogItem<ExpressionId>[] = [
	{ id: 'neutral', label: 'Neutral', description: 'Ekspresi ramah bawaan.', tags: [] },
	{ id: 'happy', label: 'Happy', description: 'Senyum ceria penuh semangat.', tags: [] },
	{ id: 'thinking', label: 'Thinking', description: 'Sedang memikirkan solusi.', tags: [] },
	{ id: 'surprised', label: 'Surprised', description: 'Reaksi kaget antusias.', tags: ['MODULAR'] },
	{ id: 'talking', label: 'Talking', description: 'Sedang menjelaskan materi.', tags: ['MODULAR'] },
	{ id: 'winking', label: 'Winking', description: 'Kedipan mata ceria.', tags: [] },
	{ id: 'focused', label: 'Focused', description: 'Tatapan fokus ngoding.', tags: [] },
	{ id: 'shy', label: 'Shy', description: 'Senyum malu-malu.', tags: [] },
	{ id: 'sad', label: 'Sad', description: 'Cemas menghadapi deadline.', tags: [] }
];

export const HAIR_ITEMS: CatalogItem<HairStyleId>[] = [
	{ id: 'natural', label: 'Original', description: 'Gaya rambut asli bawaan karakter.', tags: ['OFFICIAL'] },
	{ id: 'spiky', label: 'Spiky', description: 'Potongan dinamis bertekstur.', tags: ['MODULAR'] },
	{ id: 'side-swept', label: 'Side-swept', description: 'Poni belah samping rapi.', tags: ['MODULAR'] },
	{ id: 'bob', label: 'Bob', description: 'Potongan bob sebahu halus.', tags: ['MODULAR'] },
	{ id: 'ponytail', label: 'Ponytail', description: 'Ikat kuda rapi di belakang.', tags: ['MODULAR'] },
	{ id: 'curly', label: 'Curly', description: 'Rambut bergelombang lembut.', tags: ['MODULAR'] }
];

export const GLASSES_ITEMS: CatalogItem<GlassesId>[] = [
	{ id: 'none', label: 'None', description: 'Tanpa kacamata.', tags: [] },
	{ id: 'slim-black', label: 'Slim black', description: 'Frame tipis modern hitam.', tags: ['MODULAR'] },
	{ id: 'retro', label: 'Retro', description: 'Frame amber klasik bulat.', tags: ['MODULAR'] },
	{ id: 'gold', label: 'Gold', description: 'Frame kawat emas elegan.', tags: ['MODULAR'] }
];

export const ACCESSORY_ITEMS: CatalogItem<AccessoryId>[] = [
	{ id: 'none', label: 'None', description: 'Tanpa aksesori.', tags: [] },
	{ id: 'lanyard', label: 'Lanyard', description: 'Lanyard & kartu mahasiswa UNESA.', tags: ['MODULAR'] },
	{ id: 'headset', label: 'Headset', description: 'Headset studio dengan mic.', tags: ['MODULAR'] },
	{ id: 'earring', label: 'Earring', description: 'Anting stud emas & biru.', tags: ['MODULAR'] }
];

export const PROP_ITEMS: CatalogItem<PropId>[] = [
	{ id: 'none', label: 'None', description: 'Tangan kosong.', tags: [] },
	{ id: 'laptop', label: 'Laptop', description: 'Laptop dev siap presentasi.', tags: ['MODULAR'] },
	{ id: 'gamepad', label: 'Gamepad', description: 'Controller game cozy.', tags: ['MODULAR'] },
	{ id: 'coffee', label: 'Coffee', description: 'Mug kopi hangat studio.', tags: ['MODULAR'] }
];

export const ANGLE_ITEMS: { id: ViewAngle; label: string }[] = [
	{ id: 'front', label: 'Front' },
	{ id: 'three-quarter', label: '3/4' },
	{ id: 'side', label: 'Side' },
	{ id: 'back', label: 'Back' }
];

export const HAIR_COLORS = [
	{ value: '#4E3D36', label: 'Chibi brown' },
	{ value: '#1B1F2A', label: 'Ink black' },
	{ value: '#7A4A21', label: 'Chestnut' },
	{ value: '#C98A3D', label: 'Caramel' },
	{ value: '#E8D9A8', label: 'Sand blonde' },
	{ value: '#0B2D6B', label: 'UNESA navy' },
	{ value: '#F97316', label: 'Sunset orange' }
] as const;

export const GENDERS: { id: Gender; label: string }[] = [
	{ id: 'female', label: 'Female' },
	{ id: 'male', label: 'Male' }
];

/** Overlays are front-facing; side/back show clean profile/back silhouettes. */
export function isFrontOverlayAngle(angle: ViewAngle): boolean {
	return angle === 'front' || angle === 'three-quarter';
}

/** True when the current angle hides facial expressions (side/back). */
export function hasFrontOnlyOverlays(config: AvatarConfig): boolean {
	if (isFrontOverlayAngle(config.viewAngle)) return false;
	return config.expression !== 'neutral';
}

export type CatalogSource =
	| { kind: 'image'; src: string; label: string }
	| { kind: 'overlay'; overlayId: string; label: string };

const MANIFEST_OUTFIT: Record<OutfitId, string> = {
	almamater: 'almamater',
	'informatics-pdh': 'pdh',
	casual: 'casual'
};

function usesCustomSideBackHair(hairStyle: HairStyleId): boolean {
	return hairStyle !== 'natural';
}

/**
 * Full-body base for Front uses official full-body chibi renders whenever
 * available so head, sleeves, skirt/shorts, and shoes never clash.
 * Three-quarter, Side & Back views use official female almamater PNGs when
 * supported, or calibrated smooth vector chibi silhouettes paired with the
 * official three-quarter / side / back outfit PNGs.
 */
export function baseSource(
	gender: Gender,
	angle: ViewAngle,
	outfit: OutfitId = 'almamater',
	hairStyle: HairStyleId = 'natural'
): CatalogSource {
	const key = MANIFEST_OUTFIT[outfit];

	if (angle === 'front') {
		if (gender === 'female') {
			if (outfit === 'almamater') {
				const base = assetById('base.front.female');
				if (base) return { kind: 'image', src: base.src, label: base.label };
			} else {
				const fitted = assetById(`outfit.${key}.fitted-preview.female`);
				if (fitted) return { kind: 'image', src: fitted.src, label: fitted.label };
			}
		} else {
			const fitted = assetById(`outfit.${key}.fitted-preview.male`);
			if (fitted) return { kind: 'image', src: fitted.src, label: fitted.label };
		}
	}

	if (angle === 'three-quarter') {
		if (gender === 'female' && outfit === 'almamater') {
			const base = assetById('base.three-quarter.female');
			if (base) return { kind: 'image', src: base.src, label: base.label };
		}
		return {
			kind: 'overlay',
			overlayId: `base-${gender}-three-quarter`,
			label: `${gender} chibi three-quarter silhouette`
		};
	}

	// Side / Back
	if (gender === 'female' && outfit === 'almamater' && !usesCustomSideBackHair(hairStyle)) {
		const base = assetById(`base.${angle}.female`);
		if (base) return { kind: 'image', src: base.src, label: base.label };
	}

	return {
		kind: 'overlay',
		overlayId: `base-${gender}-${angle}`,
		label: `${gender} chibi ${angle} silhouette`
	};
}

/**
 * Separate outfit torso layer is needed on 3/4, Side & Back views where the
 * base is a vector chibi silhouette (front and female 3/4 almamater are full-body renders).
 */
export function outfitSource(
	gender: Gender,
	outfit: OutfitId,
	angle: ViewAngle,
	hairStyle: HairStyleId = 'natural'
): CatalogSource | null {
	if (angle === 'front') return null;
	if (angle === 'three-quarter') {
		if (gender === 'female' && outfit === 'almamater') return null;
		const asset = assetById(`outfit.${MANIFEST_OUTFIT[outfit]}.three-quarter.${gender}`);
		return asset ? { kind: 'image', src: asset.src, label: asset.label } : null;
	}
	if (gender === 'female' && outfit === 'almamater') {
		if (!usesCustomSideBackHair(hairStyle)) return null;
		const blazer = assetById(`outfit.almamater.${angle}.male`);
		return blazer ? { kind: 'image', src: blazer.src, label: blazer.label } : null;
	}
	const asset = assetById(`outfit.${MANIFEST_OUTFIT[outfit]}.${angle}.${gender}`);
	return asset ? { kind: 'image', src: asset.src, label: asset.label } : null;
}

const FEMALE_FACE: Partial<Record<ExpressionId, string>> = {
	happy: 'cheerful',
	thinking: 'thinking',
	focused: 'determined',
	winking: 'playful',
	shy: 'shy',
	sad: 'worried'
};

const MALE_EMOTE: Partial<Record<ExpressionId, string>> = {
	happy: 'happy',
	thinking: 'thinking',
	shy: 'shy',
	sad: 'sad'
};

export function expressionSource(
	_gender: Gender,
	expression: ExpressionId,
	angle: ViewAngle
): CatalogSource | null {
	if (!isFrontOverlayAngle(angle)) return null;
	// Neutral is already baked cleanly into every official full-body chibi render.
	if (expression === 'neutral') return null;

	return {
		kind: 'overlay',
		overlayId: `expression-${expression}`,
		label: `${expression} expression`
	};
}

export function hairOverlayId(style: HairStyleId): string | null {
	return style === 'natural' ? null : `hair-${style}`;
}

export function glassesOverlayId(id: GlassesId): string | null {
	return id === 'none' ? null : `glasses-${id}`;
}

export function accessoryOverlayId(id: AccessoryId): string | null {
	return id === 'none' ? null : `accessory-${id}`;
}

export function propOverlayId(id: PropId): string | null {
	return id === 'none' ? null : `prop-${id}`;
}

export function basePreview(gender: Gender): string | null {
	if (gender === 'female') return assetById('base.front.female')?.src ?? null;
	return assetById('outfit.almamater.fitted-preview.male')?.src ?? null;
}

export function outfitThumb(gender: Gender, outfit: OutfitId): string | null {
	const key = MANIFEST_OUTFIT[outfit];
	return (
		assetById(`outfit.${key}.fitted-preview.${gender}`)?.src ??
		assetById(`outfit.${key}.front.${gender}`)?.src ??
		(gender === 'female' && outfit === 'almamater' ? assetById('base.front.female')?.src ?? null : null)
	);
}

export function expressionThumb(gender: Gender, expression: ExpressionId): string | null {
	if (expression === 'neutral') {
		return gender === 'female'
			? assetById('base.front.female')?.src ?? null
			: assetById('expression.neutral.male')?.src ?? null;
	}
	const mapped = gender === 'female' ? FEMALE_FACE[expression] : MALE_EMOTE[expression];
	if (!mapped) return null;
	const asset = assetById(
		gender === 'female' ? `expression.face.${mapped}.female` : `expression.${mapped}.male`
	);
	return asset?.src ?? null;
}

function pick<T>(list: readonly T[], rng: () => number): T {
	return list[Math.min(list.length - 1, Math.floor(rng() * list.length))];
}

/**
 * Keep gender and camera settings (angle / zoom); randomize wardrobe,
 * expression, hair and accessories. Pure: returns a new config.
 */
export function randomAvatarConfig(config: AvatarConfig, rng: () => number = Math.random): AvatarConfig {
	return {
		...config,
		outfit: pick(OUTFIT_ITEMS, rng).id,
		expression: pick(EXPRESSION_ITEMS, rng).id,
		hairStyle: pick(HAIR_ITEMS, rng).id,
		hairColor: pick(HAIR_COLORS, rng).value,
		glasses: pick(GLASSES_ITEMS, rng).id,
		accessory: pick(ACCESSORY_ITEMS, rng).id,
		prop: pick(PROP_ITEMS, rng).id,
		rimLight: rng() > 0.5
	};
}

export const STAGE_SIZE = { width: 512, height: 768 } as const;

export const ZOOM = { min: 0.6, max: 1.8, step: 0.1, default: 1 } as const;

export interface StageBox {
	x: number;
	y: number;
	w: number;
	h: number;
}

/**
 * Measured boxes in stage units (512×768):
 * - `base`: full portrait PNG.
 * - `faceFemale`: 512×512 head+bust scaled to match full-body head (with collar cropped via clip).
 * - `faceMale`: 512×512 emote head scaled to match male full-body head.
 * - `outfitSide` / `outfitBack`: 512×512 torso cutouts calibrated to side/back chibi silhouettes.
 */
export const LAYER_BOXES = {
	base: { x: 0, y: 0, w: 512, h: 768 },
	faceFemale: { x: 13, y: 18, w: 486, h: 486 },
	faceMale: { x: 28, y: -8, w: 456, h: 456 },
	outfitThreeQuarter: { x: 86, y: 398, w: 312, h: 200 },
	outfitThreeQuarterLong: { x: 78, y: 390, w: 332, h: 214 },
	outfitSide: { x: 118, y: 404, w: 276, h: 174 },
	outfitBack: { x: 96, y: 396, w: 320, h: 204 },
	outfitBackLong: { x: 84, y: 388, w: 344, h: 222 }
} as const satisfies Record<string, StageBox>;
