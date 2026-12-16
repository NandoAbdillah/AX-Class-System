import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { sql } from './db.js';

export const COOKIE_SESI = 'ax_sesi';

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
		SELECT u.id_pengguna, u.email, u.nama_lengkap, u.peran, u.prodi, u.xp, u.avatar_config,
		       COALESCE(u.sudah_walkthrough, FALSE) AS sudah_walkthrough,
		       COALESCE(u.walkthrough_pages, '[]'::jsonb) AS walkthrough_pages
		FROM sesi_login s
		JOIN pengguna u ON u.id_pengguna = s.id_pengguna
		WHERE s.id_sesi = ${id_sesi}
		  AND s.berlaku_sampai > now()
		  AND COALESCE(u.is_banned, FALSE) = FALSE
		LIMIT 1
	`;

	return row ?? null;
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
		SELECT id_pengguna, email, nama_lengkap, peran, prodi, xp, avatar_config, password_hash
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

/**
 * @param {number} id_pengguna
 * @param {string} [pageKey]
 */
export async function tandaiWalkthroughSelesai(id_pengguna, pageKey = 'home') {
	const pageJson = JSON.stringify([pageKey]);
	const [row] = await sql`
		UPDATE pengguna
		SET sudah_walkthrough = TRUE,
		    walkthrough_pages = CASE
		        WHEN COALESCE(walkthrough_pages, '[]'::jsonb) @> ${pageJson}::jsonb
		            THEN COALESCE(walkthrough_pages, '[]'::jsonb)
		        ELSE COALESCE(walkthrough_pages, '[]'::jsonb) || ${pageJson}::jsonb
		    END
		WHERE id_pengguna = ${id_pengguna}
		RETURNING id_pengguna, sudah_walkthrough, walkthrough_pages
	`;
	return row ?? null;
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
