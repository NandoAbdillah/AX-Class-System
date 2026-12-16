const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;
const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;

const VALID_GENDERS = new Set(['male', 'female']);
const VALID_OUTFITS = new Set(['almamater', 'informatics-pdh', 'casual']);
const VALID_EXPRESSIONS = new Set([
	'neutral',
	'happy',
	'thinking',
	'surprised',
	'talking',
	'winking',
	'focused',
	'shy',
	'sad'
]);
const VALID_HAIR_STYLES = new Set(['natural', 'spiky', 'side-swept', 'bob', 'ponytail', 'curly']);
const VALID_GLASSES = new Set(['none', 'slim-black', 'retro', 'gold']);
const VALID_ACCESSORIES = new Set(['none', 'lanyard', 'headset', 'earring']);
const VALID_PROPS = new Set(['none', 'laptop', 'gamepad', 'coffee']);
const VALID_VIEW_ANGLES = new Set(['front', 'three-quarter', 'side', 'back']);

const DEFAULT_AVATAR_CONFIG = {
	gender: 'female',
	outfit: 'almamater',
	expression: 'neutral',
	hairStyle: 'natural',
	hairColor: '#4E3D36',
	glasses: 'none',
	accessory: 'none',
	prop: 'none',
	viewAngle: 'front',
	zoom: 1,
	rimLight: true
};

const VALID_AC_CONDITIONS = new Set(['baik', 'kurang_dingin', 'rusak']);
const VALID_PROJECTOR_CONDITIONS = new Set(['baik', 'redup', 'rusak']);
const VALID_PAYMENT_METHODS = new Set([
	'QRIS',
	'VA BNI',
	'VA Mandiri',
	'Virtual Account BNI',
	'Virtual Account Mandiri'
]);

/**
 * Create an Error carrying an HTTP statusCode for clean route error mapping.
 * @param {number} statusCode
 * @param {string} message
 * @returns {Error & { statusCode: number }}
 */
export function createHttpError(statusCode, message) {
	return Object.assign(new Error(message), { statusCode });
}

/**
 * @param {unknown} value
 * @returns {string}
 */
export function normalizeEmail(value) {
	return String(value ?? '').trim().toLowerCase();
}

/**
 * @param {unknown} value
 * @returns {boolean}
 */
export function isValidEmail(value) {
	const normalized = normalizeEmail(value);
	return normalized.length > 0 && normalized.length <= 160 && EMAIL_REGEX.test(normalized);
}

/**
 * @param {unknown} value
 * @returns {number | null}
 */
export function parsePositiveInt(value) {
	if (typeof value === 'number') {
		return Number.isSafeInteger(value) && value > 0 ? value : null;
	}
	if (typeof value === 'string') {
		const trimmed = value.trim();
		if (!/^\d+$/.test(trimmed)) return null;
		const parsed = Number(trimmed);
		return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
	}
	return null;
}

/**
 * Validate calendar date (YYYY-MM-DD) and HH:MM WIB range.
 * @param {string} tanggal
 * @param {string} jam_mulai
 * @param {string} jam_selesai
 * @returns {{ waktu_mulai: string, waktu_selesai: string }}
 */
export function buildWibRange(tanggal, jam_mulai, jam_selesai) {
	const dStr = String(tanggal ?? '').trim();
	const sStr = String(jam_mulai ?? '').trim();
	const eStr = String(jam_selesai ?? '').trim();

	const dateMatch = DATE_REGEX.exec(dStr);
	if (!dateMatch) {
		throw createHttpError(400, 'Format tanggal tidak valid (gunakan YYYY-MM-DD).');
	}
	const year = Number(dateMatch[1]);
	const month = Number(dateMatch[2]);
	const day = Number(dateMatch[3]);
	const checkDate = new Date(Date.UTC(year, month - 1, day));
	if (
		checkDate.getUTCFullYear() !== year ||
		checkDate.getUTCMonth() !== month - 1 ||
		checkDate.getUTCDate() !== day
	) {
		throw createHttpError(400, 'Tanggal kalender tidak valid.');
	}

	if (!TIME_REGEX.test(sStr) || !TIME_REGEX.test(eStr)) {
		throw createHttpError(400, 'Format jam mulai dan jam selesai tidak valid (HH:MM).');
	}
	if (eStr <= sStr) {
		throw createHttpError(400, 'Jam selesai harus lebih akhir daripada jam mulai.');
	}

	return {
		waktu_mulai: `${dStr} ${sStr}:00+07`,
		waktu_selesai: `${dStr} ${eStr}:00+07`
	};
}

/**
 * Validate and sanitize incoming avatar JSONB configuration.
 * @param {unknown} raw
 */
export function sanitizeAvatarConfig(raw) {
	if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
		throw createHttpError(400, 'Format konfigurasi avatar tidak valid.');
	}

	let serialized = '';
	try {
		serialized = JSON.stringify(raw);
	} catch {
		throw createHttpError(400, 'Format konfigurasi avatar tidak valid.');
	}
	if (serialized.length > 4096) {
		throw createHttpError(400, 'Ukuran konfigurasi avatar terlalu besar.');
	}

	const input = /** @type {Record<string, unknown>} */ (raw);
	const out = { ...DEFAULT_AVATAR_CONFIG };

	if (input.gender !== undefined) {
		if (typeof input.gender !== 'string' || !VALID_GENDERS.has(input.gender)) {
			throw createHttpError(400, 'Konfigurasi gender avatar tidak valid.');
		}
		out.gender = input.gender;
	}
	if (input.outfit !== undefined) {
		if (typeof input.outfit !== 'string' || !VALID_OUTFITS.has(input.outfit)) {
			throw createHttpError(400, 'Konfigurasi seragam avatar tidak valid.');
		}
		out.outfit = input.outfit;
	}
	if (input.expression !== undefined) {
		if (typeof input.expression !== 'string' || !VALID_EXPRESSIONS.has(input.expression)) {
			throw createHttpError(400, 'Konfigurasi ekspresi avatar tidak valid.');
		}
		out.expression = input.expression;
	}
	if (input.hairStyle !== undefined) {
		if (typeof input.hairStyle !== 'string' || !VALID_HAIR_STYLES.has(input.hairStyle)) {
			throw createHttpError(400, 'Konfigurasi gaya rambut avatar tidak valid.');
		}
		out.hairStyle = input.hairStyle;
	}
	if (input.hairColor !== undefined) {
		if (typeof input.hairColor !== 'string' || !HEX_COLOR_REGEX.test(input.hairColor)) {
			throw createHttpError(400, 'Kode warna rambut avatar tidak valid.');
		}
		out.hairColor = input.hairColor;
	}
	if (input.glasses !== undefined) {
		if (typeof input.glasses !== 'string' || !VALID_GLASSES.has(input.glasses)) {
			throw createHttpError(400, 'Konfigurasi kacamata avatar tidak valid.');
		}
		out.glasses = input.glasses;
	}
	if (input.accessory !== undefined) {
		if (typeof input.accessory !== 'string' || !VALID_ACCESSORIES.has(input.accessory)) {
			throw createHttpError(400, 'Konfigurasi aksesori avatar tidak valid.');
		}
		out.accessory = input.accessory;
	}
	if (input.prop !== undefined) {
		if (typeof input.prop !== 'string' || !VALID_PROPS.has(input.prop)) {
			throw createHttpError(400, 'Konfigurasi properti avatar tidak valid.');
		}
		out.prop = input.prop;
	}
	if (input.viewAngle !== undefined) {
		if (typeof input.viewAngle !== 'string' || !VALID_VIEW_ANGLES.has(input.viewAngle)) {
			throw createHttpError(400, 'Sudut pandang avatar tidak valid.');
		}
		out.viewAngle = input.viewAngle;
	}
	if (input.zoom !== undefined) {
		const z = Number(input.zoom);
		if (!Number.isFinite(z)) {
			throw createHttpError(400, 'Nilai zoom avatar tidak valid.');
		}
		out.zoom = Math.round(Math.min(1.8, Math.max(0.6, z)) * 100) / 100;
	}
	if (input.rimLight !== undefined) {
		if (typeof input.rimLight !== 'boolean') {
			throw createHttpError(400, 'Nilai pencahayaan avatar tidak valid.');
		}
		out.rimLight = input.rimLight;
	}

	return out;
}

/**
 * @param {unknown} value
 * @param {'ac' | 'proyektor'} kind
 * @returns {string}
 */
export function validateFacilityCondition(value, kind) {
	const raw = String(value ?? '').trim();
	if (kind === 'ac') {
		if (!VALID_AC_CONDITIONS.has(raw)) {
			throw createHttpError(400, 'Pilihan kondisi AC tidak valid.');
		}
		return raw;
	}
	if (!VALID_PROJECTOR_CONDITIONS.has(raw)) {
		throw createHttpError(400, 'Pilihan kondisi proyektor tidak valid.');
	}
	return raw;
}

/**
 * @param {unknown} value
 * @returns {string}
 */
export function validatePaymentMethod(value) {
	const raw = String(value ?? '').trim();
	if (!VALID_PAYMENT_METHODS.has(raw)) {
		throw createHttpError(400, 'Metode pembayaran tidak tersedia.');
	}
	return raw;
}

/**
 * @param {{ lantai?: number | string, tipe_ruang?: string } | null | undefined} room
 * @returns {boolean}
 */
export function isRoomBookableForClass(room) {
	if (!room) return false;
	return Number(room.lantai) !== 2 && room.tipe_ruang !== 'dosen' && room.tipe_ruang !== 'fasilitas';
}

/**
 * @param {{ lantai?: number | string, tipe_ruang?: string } | null | undefined} room
 * @returns {boolean}
 */
export function isRoomRentable(room) {
	return isRoomBookableForClass(room);
}
