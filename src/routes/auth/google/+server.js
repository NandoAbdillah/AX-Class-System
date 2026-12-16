import { redirect } from '@sveltejs/kit';
import {
	buildGoogleAuthUrl,
	COOKIE_GOOGLE_OAUTH,
	createOAuthChallenge,
	getGoogleRedirectUri,
	isGoogleAuthConfigured
} from '#lib/server/googleAuth.js';

/** @param {string | null} raw */
function sanitizeNextPath(raw) {
	if (!raw || !raw.startsWith('/') || raw.startsWith('//')) return '/studio';
	return raw;
}

/** @type {import('./$types').RequestHandler} */
export async function GET({ url, cookies }) {
	if (!isGoogleAuthConfigured()) {
		throw redirect(302, '/login?error=not_configured');
	}

	const next = sanitizeNextPath(url.searchParams.get('next'));
	const { state, codeVerifier, codeChallenge } = createOAuthChallenge();

	cookies.set(COOKIE_GOOGLE_OAUTH, JSON.stringify({ state, codeVerifier, next }), {
		path: '/',
		httpOnly: true,
		sameSite: 'lax',
		secure: url.protocol === 'https:',
		maxAge: 600
	});

	const authUrl = buildGoogleAuthUrl({
		redirectUri: getGoogleRedirectUri(url.origin),
		state,
		codeChallenge
	});

	throw redirect(302, authUrl, { external: true });
}
