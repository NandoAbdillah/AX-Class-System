import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { sql } from './db.js';

export const COOKIE_GOOGLE_OAUTH = 'ax_google_oauth';
export const COOKIE_GOOGLE_PENDING = 'ax_google_pending';

const GOOGLE_AUTH_ENDPOINT = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token';
const GOOGLE_USERINFO_ENDPOINT = 'https://openidconnect.googleapis.com/v1/userinfo';

let envLoaded = false;

/** @param {string} key */
function readEnv(key) {
	const proc = /** @type {{ env?: Record<string, string | undefined>, loadEnvFile?: () => void } | undefined} */ (
		/** @type {any} */ (globalThis).process
	);
	if (!envLoaded && !proc?.env?.GOOGLE_CLIENT_ID) {
		envLoaded = true;
		try {
			proc?.loadEnvFile?.();
		} catch {
			// Abaikan jika .env tidak tersedia di hosting produksi.
		}
	}
	return proc?.env?.[key]?.trim() ?? '';
}

/** @returns {boolean} */
export function isGoogleAuthConfigured() {
	return Boolean(readEnv('GOOGLE_CLIENT_ID') && readEnv('GOOGLE_CLIENT_SECRET'));
}

/** @param {string} origin */
export function getGoogleRedirectUri(origin) {
	return readEnv('GOOGLE_REDIRECT_URI') || `${origin}/auth/google/callback`;
}

export function createOAuthChallenge() {
	const state = randomBytes(24).toString('hex');
	const codeVerifier = randomBytes(32).toString('base64url');
	const codeChallenge = createHash('sha256').update(codeVerifier).digest('base64url');
	return { state, codeVerifier, codeChallenge };
}

/**
 * @param {{ redirectUri: string, state: string, codeChallenge: string }} params
 */
export function buildGoogleAuthUrl({ redirectUri, state, codeChallenge }) {
	const url = new URL(GOOGLE_AUTH_ENDPOINT);
	url.searchParams.set('client_id', readEnv('GOOGLE_CLIENT_ID'));
	url.searchParams.set('redirect_uri', redirectUri);
	url.searchParams.set('response_type', 'code');
	url.searchParams.set('scope', 'openid email profile');
	url.searchParams.set('state', state);
	url.searchParams.set('code_challenge', codeChallenge);
	url.searchParams.set('code_challenge_method', 'S256');
	url.searchParams.set('prompt', 'select_account');
	return url.toString();
}

/**
 * @param {{ code: string, codeVerifier: string, redirectUri: string }} params
 */
export async function exchangeGoogleCode({ code, codeVerifier, redirectUri }) {
	const body = new URLSearchParams({
		code,
		client_id: readEnv('GOOGLE_CLIENT_ID'),
		client_secret: readEnv('GOOGLE_CLIENT_SECRET'),
		redirect_uri: redirectUri,
		grant_type: 'authorization_code',
		code_verifier: codeVerifier
	});

	const response = await fetch(GOOGLE_TOKEN_ENDPOINT, {
		method: 'POST',
		headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
		body
	});

	if (!response.ok) {
		const detail = await response.text().catch(() => '');
		throw new Error(`Token exchange gagal (${response.status}): ${detail.slice(0, 120)}`);
	}

	const data = /** @type {{ access_token?: string }} */ (await response.json());
	if (!data.access_token) {
		throw new Error('Access token Google tidak ditemukan.');
	}
	return data.access_token;
}

/** @param {string} accessToken */
export async function fetchGoogleProfile(accessToken) {
	const response = await fetch(GOOGLE_USERINFO_ENDPOINT, {
		headers: { Authorization: `Bearer ${accessToken}` }
	});

	if (!response.ok) {
		throw new Error(`Gagal membaca profil Google (${response.status}).`);
	}

	return /** @type {{ sub?: string, email?: string, email_verified?: boolean, name?: string }} */ (
		await response.json()
	);
}

/** @param {string} email */
export function isAllowedGoogleDomain(email) {
	const raw = readEnv('GOOGLE_ALLOWED_DOMAINS');
	if (!raw) return true;
	const allowed = raw
		.split(',')
		.map((/** @type {string} */ d) => d.trim().toLowerCase())
		.filter(Boolean);
	if (allowed.length === 0) return true;
	const domain = email.split('@')[1]?.toLowerCase() ?? '';
	return allowed.some((/** @type {string} */ d) => domain === d || domain.endsWith(`.${d}`));
}

/** @param {string} email */
export function isStaffUnesaEmail(email) {
	const domain = email.trim().toLowerCase().split('@')[1] ?? '';
	return domain === 'unesa.ac.id';
}

/**
 * @param {{ googleId: string, email: string, name: string, next: string, exp: number }} payload
 */
export function signPendingGoogleProfile(payload) {
	const secret = readEnv('GOOGLE_CLIENT_SECRET');
	const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
	const sig = createHmac('sha256', secret).update(body).digest('base64url');
	return `${body}.${sig}`;
}

/**
 * @param {string | undefined | null} token
 * @returns {{ googleId: string, email: string, name: string, next: string, exp: number } | null}
 */
export function verifyPendingGoogleProfile(token) {
	if (!token || !token.includes('.')) return null;
	const [body, sig] = token.split('.', 2);
	if (!body || !sig) return null;

	const secret = readEnv('GOOGLE_CLIENT_SECRET');
	if (!secret) return null;

	const expected = createHmac('sha256', secret).update(body).digest();
	const actual = Buffer.from(sig, 'base64url');
	if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
		return null;
	}

	try {
		const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
		if (
			!parsed?.googleId ||
			!parsed?.email ||
			typeof parsed.exp !== 'number' ||
			parsed.exp <= Date.now()
		) {
			return null;
		}
		return parsed;
	} catch {
		return null;
	}
}

/**
 * @param {{ googleId: string, email: string }} profile
 */
export async function findExistingGoogleUser({ googleId, email }) {
	const cleanEmail = email.trim().toLowerCase();

	const [byGoogleId] = await sql`
		SELECT id_pengguna, email, nama_lengkap, peran, prodi, google_id, COALESCE(is_banned, FALSE) AS is_banned
		FROM pengguna
		WHERE google_id = ${googleId}
		LIMIT 1
	`;
	if (byGoogleId) return byGoogleId;

	const [byEmail] = await sql`
		SELECT id_pengguna, email, nama_lengkap, peran, prodi, google_id, COALESCE(is_banned, FALSE) AS is_banned
		FROM pengguna
		WHERE lower(email) = lower(${cleanEmail})
		LIMIT 1
	`;
	if (byEmail) {
		if (!byEmail.google_id) {
			await sql`
				UPDATE pengguna
				SET google_id = ${googleId}
				WHERE id_pengguna = ${byEmail.id_pengguna}
			`;
		}
		return byEmail;
	}

	return null;
}

/**
 * @param {{ googleId: string, email: string, name: string, peran?: string, prodi?: string }} profile
 */
export async function createGoogleUser({
	googleId,
	email,
	name,
	peran = 'mahasiswa',
	prodi = 'Teknik Informatika'
}) {
	const cleanEmail = email.trim().toLowerCase();
	const cleanName = name.trim().slice(0, 80) || cleanEmail.split('@')[0];
	const cleanProdi = prodi.trim().slice(0, 80) || 'Teknik Informatika';

	const safePeran = isStaffUnesaEmail(cleanEmail)
		? peran === 'dosen' || peran === 'admin'
			? peran
			: 'dosen'
		: 'mahasiswa';

	const [created] = await sql`
		INSERT INTO pengguna (email, nama_lengkap, peran, prodi, password_hash, google_id)
		VALUES (${cleanEmail}, ${cleanName}, ${safePeran}, ${cleanProdi}, NULL, ${googleId})
		RETURNING id_pengguna, email, nama_lengkap, peran, prodi, google_id
	`;
	return created;
}

/**
 * @param {{ googleId: string, email: string, name: string }} profile
 */
export async function findOrCreateGoogleUser({ googleId, email, name }) {
	return (
		(await findExistingGoogleUser({ googleId, email })) ??
		(await createGoogleUser({ googleId, email, name, peran: 'mahasiswa' }))
	);
}

/** @param {string | null} code */
export function mapGoogleError(code) {
	switch (code) {
		case 'cancelled':
			return 'Masuk dengan Google dibatalkan.';
		case 'not_configured':
			return 'Login Google belum dikonfigurasi pada server.';
		case 'account_banned':
			return 'Akun Anda sedang diblokir oleh Superadmin.';
		case 'invalid_state':
			return 'Sesi autentikasi Google kedaluwarsa atau tidak valid. Silakan coba lagi.';
		case 'domain_not_allowed':
			return 'Hanya akun Google resmi UNESA (@mhs.unesa.ac.id / @unesa.ac.id) yang dapat masuk.';
		case 'unverified_email':
			return 'Akun Google Anda belum memiliki email terverifikasi.';
		case 'oauth_failed':
			return 'Gagal memproses autentikasi Google. Silakan coba kembali.';
		default:
			return '';
	}
}
