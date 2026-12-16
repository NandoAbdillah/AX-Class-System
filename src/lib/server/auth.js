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

/**
 * @param {string} password
 * @param {string | null | undefined} storedHash
 */
export function verifyPassword(password, storedHash) {
	if (!storedHash) return false;

	const [salt, key] = storedHash.split(':');
	if (!salt || !key || key.length % 2 !== 0) return false;

	const derived = scryptSync(password, salt, 64);
	const keyBuf = hexToBytes(key);
	return keyBuf.length === derived.length && timingSafeEqual(keyBuf, derived);
}

/** @param {number} id_pengguna */
export async function buatSesiLogin(id_pengguna) {
	const id_sesi = `s_${randomBytes(16).toString('hex')}`;
	const berlaku_sampai = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

	await sql`
		INSERT INTO sesi_login (id_sesi, id_pengguna, berlaku_sampai)
		VALUES (${id_sesi}, ${id_pengguna}, ${berlaku_sampai})
	`;

	return { id_sesi, berlaku_sampai };
}

/** @param {string} id_sesi */
export async function ambilUserDariSesi(id_sesi) {
	const [row] = await sql`
		SELECT u.id_pengguna, u.email, u.nama_lengkap, u.peran, u.prodi, u.xp, u.avatar_config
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
