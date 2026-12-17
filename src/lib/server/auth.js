import { createHash, randomBytes, randomInt, scryptSync, timingSafeEqual } from 'node:crypto';
import { sql } from './db.js';

export const COOKIE_SESI = 'ax_sesi';
export const COOKIE_RESET = 'ax_reset_token';

/** @param {string} hex */
function hexToBytes(hex) {
	const bytes = new Uint8Array(hex.length / 2);
	for (let i = 0; i < bytes.length; i++) {
		bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
	}
	return bytes;
}

/** @param {string} password */
export function hashPassword(password) {
	const salt = randomBytes(16).toString('hex');
	const hash = scryptSync(password, salt, 64).toString('hex');
	return `${salt}:${hash}`;
}

const HEX_REGEX = /^[0-9a-fA-F]+$/;

/**
 * @param {string} password
 * @param {string | null | undefined} storedHash
 */
export function verifyPassword(password, storedHash) {
	if (typeof password !== 'string' || !password || typeof storedHash !== 'string' || !storedHash) {
		return false;
	}

	const parts = storedHash.split(':');
	if (parts.length !== 2) return false;
	const [salt, key] = parts;
	if (!salt || !key || key.length !== 128 || !HEX_REGEX.test(key)) return false;

	const derived = scryptSync(password, salt, 64);
	const keyBuf = hexToBytes(key);
	return keyBuf.length === derived.length && timingSafeEqual(keyBuf, derived);
}

/** @param {number} id_pengguna */
export async function buatSesiLogin(id_pengguna) {
	const id_sesi = `s_${randomBytes(16).toString('hex')}`;
	const berlaku_sampai = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

	await sql`
		DELETE FROM sesi_login
		WHERE id_pengguna = ${id_pengguna}
		  AND berlaku_sampai <= now()
	`;

	await sql`
		INSERT INTO sesi_login (id_sesi, id_pengguna, berlaku_sampai)
		VALUES (${id_sesi}, ${id_pengguna}, ${berlaku_sampai})
	`;

	return { id_sesi, berlaku_sampai };
}

/** @param {string} id_sesi */
export async function ambilUserDariSesi(id_sesi) {
	const [row] = await sql`
		SELECT u.id_pengguna, u.email, u.nama_lengkap, u.peran, u.prodi,
		       u.kelas_asal, u.prodi_ajar, u.matkul_ajar, u.xp, u.avatar_config,
		       COALESCE(u.sudah_walkthrough, FALSE) AS sudah_walkthrough,
		       COALESCE(u.walkthrough_pages, '[]'::jsonb) AS walkthrough_pages
		FROM sesi_login s
		JOIN pengguna u ON u.id_pengguna = s.id_pengguna
		WHERE s.id_sesi = ${id_sesi}
		  AND s.berlaku_sampai > now()
		  AND COALESCE(u.is_banned, FALSE) = FALSE
		LIMIT 1
	`;

	if (!row) return null;
	row.walkthrough_pages = parseWalkthroughPages(row.walkthrough_pages);
	return row;
}

/** @param {string} id_sesi */
export async function hapusSesiLogin(id_sesi) {
	await sql`
		DELETE FROM sesi_login
		WHERE id_sesi = ${id_sesi}
	`;
}

/** @param {number} id_pengguna */
export async function ambilAuthPengguna(id_pengguna) {
	const [row] = await sql`
		SELECT id_pengguna, email, nama_lengkap, peran, prodi, kelas_asal, prodi_ajar, matkul_ajar,
		       xp, avatar_config, password_hash
		FROM pengguna
		WHERE id_pengguna = ${id_pengguna}
		LIMIT 1
	`;
	return row ?? null;
}

/**
 * @param {number} id_pengguna
 * @param {string} nama_lengkap
 */
export async function ubahNamaPengguna(id_pengguna, nama_lengkap) {
	const [row] = await sql`
		UPDATE pengguna
		SET nama_lengkap = ${nama_lengkap}
		WHERE id_pengguna = ${id_pengguna}
		RETURNING id_pengguna, email, nama_lengkap, peran, prodi
	`;
	return row ?? null;
}

/**
 * @param {number} id_pengguna
 * @param {string} password_hash
 * @param {string | null} [keepSessionId]
 */
export async function ubahPasswordPengguna(id_pengguna, password_hash, keepSessionId = null) {
	await sql`
		UPDATE pengguna
		SET password_hash = ${password_hash}
		WHERE id_pengguna = ${id_pengguna}
	`;

	if (keepSessionId) {
		await sql`
			DELETE FROM sesi_login
			WHERE id_pengguna = ${id_pengguna}
			  AND id_sesi <> ${keepSessionId}
		`;
	}
}

const ALL_WALKTHROUGH_PAGES = ['home', 'studio', 'booking', 'dashboard', 'profil'];

/**
 * Normalizes array, JSON-stringified array, or nested legacy JSONB strings into a flat string[].
 * @param {unknown} raw
 * @returns {string[]}
 */
function parseWalkthroughPages(raw) {
	if (!raw) return [];
	if (typeof raw === 'string') {
		const trimmed = raw.trim();
		if (!trimmed) return [];
		if (trimmed.startsWith('[')) {
			try {
				return parseWalkthroughPages(JSON.parse(trimmed));
			} catch {
				return [];
			}
		}
		return [trimmed];
	}
	if (Array.isArray(raw)) {
		/** @type {string[]} */
		const result = [];
		for (const item of raw) {
			for (const val of parseWalkthroughPages(item)) {
				if (!result.includes(val)) result.push(val);
			}
		}
		return result;
	}
	return [];
}

/**
 * @param {number} id_pengguna
 * @param {string} [pageKey]
 */
export async function tandaiWalkthroughSelesai(id_pengguna, pageKey = 'home') {
	const [current] = await sql`
		SELECT COALESCE(walkthrough_pages, '[]'::jsonb) AS walkthrough_pages
		FROM pengguna
		WHERE id_pengguna = ${id_pengguna}
		LIMIT 1
	`;
	if (!current) return null;

	const existing = parseWalkthroughPages(current.walkthrough_pages);
	const pagesToAdd = pageKey === 'all' ? ALL_WALKTHROUGH_PAGES : [pageKey];
	const merged = Array.from(new Set([...existing, ...pagesToAdd]));

	const [row] = await sql`
		UPDATE pengguna
		SET sudah_walkthrough = TRUE,
		    walkthrough_pages = ${sql.json(/** @type {any} */ (merged))}
		WHERE id_pengguna = ${id_pengguna}
		RETURNING id_pengguna, sudah_walkthrough, walkthrough_pages
	`;
	if (!row) return null;
	row.walkthrough_pages = parseWalkthroughPages(row.walkthrough_pages);
	return row;
}

/** @param {number} id_pengguna */
export async function hapusAkunPengguna(id_pengguna) {
	const deleted = await sql.begin(async (tx) => {
		const q = /** @type {typeof sql} */ (/** @type {unknown} */ (tx));
		await q`DELETE FROM persetujuan WHERE id_penyetuju = ${id_pengguna}`;
		await q`UPDATE kelas_matkul SET id_dosen = NULL WHERE id_dosen = ${id_pengguna}`;
		const [row] = await q`
			DELETE FROM pengguna
			WHERE id_pengguna = ${id_pengguna}
			RETURNING id_pengguna, email
		`;
		return row ?? null;
	});

	return deleted;
}

/**
 * @param {number} id_pengguna
 * @param {string} kode
 */
function hashOtp(id_pengguna, kode) {
	return createHash('sha256').update(`${id_pengguna}:${kode}`).digest('hex');
}

/** @param {number} id_pengguna */
export async function buatOtpResetPassword(id_pengguna) {
	const [latest] = await sql`
		SELECT dibuat_pada
		FROM kode_otp
		WHERE id_pengguna = ${id_pengguna}
		  AND tujuan = 'reset_password'
		  AND digunakan_pada IS NULL
		ORDER BY dibuat_pada DESC
		LIMIT 1
	`;

	if (latest?.dibuat_pada) {
		const elapsedSec = (Date.now() - new Date(latest.dibuat_pada).getTime()) / 1000;
		if (elapsedSec < 60) {
			return { kode: null, cooldownSeconds: Math.ceil(60 - elapsedSec) };
		}
	}

	const kode = String(randomInt(100000, 1000000));
	const kodeHash = hashOtp(id_pengguna, kode);
	const berlakuSampai = new Date(Date.now() + 10 * 60 * 1000);

	await sql.begin(async (tx) => {
		const q = /** @type {typeof sql} */ (/** @type {unknown} */ (tx));
		await q`
			UPDATE kode_otp
			SET digunakan_pada = now()
			WHERE id_pengguna = ${id_pengguna}
			  AND tujuan = 'reset_password'
			  AND digunakan_pada IS NULL
		`;
		await q`
			INSERT INTO kode_otp (id_pengguna, tujuan, kode_hash, berlaku_sampai)
			VALUES (${id_pengguna}, 'reset_password', ${kodeHash}, ${berlakuSampai})
		`;
	});

	return { kode, cooldownSeconds: 0 };
}

/** @param {string} raw */
function hashToken(raw) {
	return createHash('sha256').update(raw).digest('hex');
}

/**
 * @param {{ id_pengguna: number; kode: string }} params
 */
export async function verifikasiOtpResetPassword({ id_pengguna, kode }) {
	const [otp] = await sql`
		SELECT id_otp, kode_hash, jumlah_percobaan
		FROM kode_otp
		WHERE id_pengguna = ${id_pengguna}
		  AND tujuan = 'reset_password'
		  AND digunakan_pada IS NULL
		  AND berlaku_sampai > now()
		ORDER BY dibuat_pada DESC
		LIMIT 1
	`;

	if (!otp || otp.jumlah_percobaan >= 5) {
		return {
			ok: false,
			error: 'Kode OTP tidak valid atau sudah kedaluwarsa. Silakan minta kode baru.'
		};
	}

	const expectedHash = hashOtp(id_pengguna, kode);
	const storedBuf = Buffer.from(String(otp.kode_hash), 'hex');
	const computedBuf = Buffer.from(expectedHash, 'hex');
	const matched = storedBuf.length === computedBuf.length && timingSafeEqual(storedBuf, computedBuf);

	if (!matched) {
		await sql`
			UPDATE kode_otp
			SET jumlah_percobaan = jumlah_percobaan + 1
			WHERE id_otp = ${otp.id_otp}
		`;
		return {
			ok: false,
			error: 'Kode OTP salah. Periksa kembali 6 digit kode Anda.'
		};
	}

	const token = randomBytes(24).toString('hex');
	const tokenHash = hashToken(token);
	const berlakuSampai = new Date(Date.now() + 10 * 60 * 1000);

	await sql.begin(async (tx) => {
		const q = /** @type {typeof sql} */ (/** @type {unknown} */ (tx));
		await q`
			UPDATE kode_otp
			SET digunakan_pada = now()
			WHERE id_otp = ${otp.id_otp}
			   OR (id_pengguna = ${id_pengguna} AND tujuan = 'reset_token' AND digunakan_pada IS NULL)
		`;
		await q`
			INSERT INTO kode_otp (id_pengguna, tujuan, kode_hash, berlaku_sampai)
			VALUES (${id_pengguna}, 'reset_token', ${tokenHash}, ${berlakuSampai})
		`;
	});

	return { ok: true, token };
}

/** @param {string | undefined | null} token */
export async function ambilUserDariTokenReset(token) {
	if (!token) return null;
	const tokenHash = hashToken(token);
	const [row] = await sql`
		SELECT o.id_otp, u.id_pengguna, u.email, u.nama_lengkap
		FROM kode_otp o
		JOIN pengguna u ON u.id_pengguna = o.id_pengguna
		WHERE o.tujuan = 'reset_token'
		  AND o.kode_hash = ${tokenHash}
		  AND o.digunakan_pada IS NULL
		  AND o.berlaku_sampai > now()
		  AND COALESCE(u.is_banned, FALSE) = FALSE
		ORDER BY o.dibuat_pada DESC
		LIMIT 1
	`;
	return row ?? null;
}

/**
 * @param {{ token: string | undefined | null; password_hash: string }} params
 */
export async function simpanPasswordDariTokenReset({ token, password_hash }) {
	const record = await ambilUserDariTokenReset(token);
	if (!record) {
		return {
			ok: false,
			error: 'Sesi reset password sudah kedaluwarsa. Silakan ulangi verifikasi OTP.'
		};
	}

	await sql.begin(async (tx) => {
		const q = /** @type {typeof sql} */ (/** @type {unknown} */ (tx));
		await q`
			UPDATE kode_otp
			SET digunakan_pada = now()
			WHERE id_otp = ${record.id_otp}
		`;
		await q`
			UPDATE pengguna
			SET password_hash = ${password_hash}
			WHERE id_pengguna = ${record.id_pengguna}
		`;
		await q`
			DELETE FROM sesi_login
			WHERE id_pengguna = ${record.id_pengguna}
		`;
	});

	return { ok: true };
}
