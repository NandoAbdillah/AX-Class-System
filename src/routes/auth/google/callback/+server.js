import { isRedirect, redirect } from '@sveltejs/kit';
import { defaultHomeForRole } from '#lib/roles.js';
import { buatSesiLogin, COOKIE_SESI } from '#lib/server/auth.js';
import {
	COOKIE_GOOGLE_OAUTH,
	COOKIE_GOOGLE_PENDING,
	createGoogleUser,
	exchangeGoogleCode,
	fetchGoogleProfile,
	findExistingGoogleUser,
	getGoogleRedirectUri,
	isAllowedGoogleDomain,
	isGoogleAuthConfigured,
	isStaffUnesaEmail,
	signPendingGoogleProfile
} from '#lib/server/googleAuth.js';

/** @type {import('./$types').RequestHandler} */
export async function GET({ url, cookies }) {
	if (!isGoogleAuthConfigured()) {
		throw redirect(302, '/login?error=not_configured');
	}

	const rawCookie = cookies.get(COOKIE_GOOGLE_OAUTH);
	cookies.delete(COOKIE_GOOGLE_OAUTH, { path: '/' });

	if (url.searchParams.get('error')) {
		throw redirect(302, '/login?error=cancelled');
	}

	const code = url.searchParams.get('code');
	const state = url.searchParams.get('state');
	if (!code || !state || !rawCookie) {
		throw redirect(302, '/login?error=invalid_state');
	}

	/** @type {{ state?: string, codeVerifier?: string, next?: string }} */
	let saved;
	try {
		saved = JSON.parse(rawCookie);
	} catch {
		throw redirect(302, '/login?error=invalid_state');
	}

	if (!saved.state || !saved.codeVerifier || saved.state !== state) {
		throw redirect(302, '/login?error=invalid_state');
	}

	try {
		const accessToken = await exchangeGoogleCode({
			code,
			codeVerifier: saved.codeVerifier,
			redirectUri: getGoogleRedirectUri(url.origin)
		});
		const profile = await fetchGoogleProfile(accessToken);

		if (!profile.sub || !profile.email || !profile.email_verified) {
			throw redirect(302, '/login?error=unverified_email');
		}

		if (!isAllowedGoogleDomain(profile.email)) {
			throw redirect(302, '/login?error=domain_not_allowed');
		}

		const explicitNext =
			saved.next && saved.next.startsWith('/') && !saved.next.startsWith('//')
				? saved.next
				: '';

		const displayName = profile.name || profile.email.split('@')[0];
		let user = await findExistingGoogleUser({
			googleId: profile.sub,
			email: profile.email
		});

		if (!user) {
			if (isStaffUnesaEmail(profile.email)) {
				const pendingToken = signPendingGoogleProfile({
					googleId: profile.sub,
					email: profile.email,
					name: displayName,
					next: explicitNext,
					exp: Date.now() + 10 * 60 * 1000
				});
				cookies.set(COOKIE_GOOGLE_PENDING, pendingToken, {
					path: '/',
					httpOnly: true,
					sameSite: 'lax',
					secure: url.protocol === 'https:',
					maxAge: 600
				});
				throw redirect(303, '/auth/google/role');
			}

			user = await createGoogleUser({
				googleId: profile.sub,
				email: profile.email,
				name: displayName,
				peran: 'mahasiswa'
			});
		}

		if (user.is_banned) {
			throw redirect(302, '/login?error=account_banned');
		}

		const { id_sesi, berlaku_sampai } = await buatSesiLogin(user.id_pengguna);
		cookies.set(COOKIE_SESI, id_sesi, {
			path: '/',
			httpOnly: true,
			sameSite: 'lax',
			secure: url.protocol === 'https:',
			expires: berlaku_sampai
		});

		const finalNext = explicitNext || defaultHomeForRole(user.peran);
		throw redirect(303, finalNext);
	} catch (err) {
		if (isRedirect(err)) throw err;
		console.error('Google OAuth callback error:', err);
		throw redirect(302, '/login?error=oauth_failed');
	}
}
