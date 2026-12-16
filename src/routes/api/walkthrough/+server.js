import { json } from '@sveltejs/kit';
import { tandaiWalkthroughSelesai } from '#lib/server/auth.js';

const VALID_PAGES = new Set(['home', 'studio', 'booking', 'dashboard', 'profil', 'all']);

/** @type {import('./$types').RequestHandler} */
export async function POST({ request, locals }) {
	if (!locals.user) {
		return json({ error: 'Masuk akun diperlukan.' }, { status: 401 });
	}

	let pageKey = 'home';
	try {
		const body = await request.json();
		if (body && typeof body.page === 'string' && VALID_PAGES.has(body.page)) {
			pageKey = body.page;
		}
	} catch {
		// Default to 'home' when no JSON body is provided.
	}

	const row = await tandaiWalkthroughSelesai(locals.user.id_pengguna, pageKey);
	return json({
		ok: true,
		page: pageKey,
		walkthrough_pages: row?.walkthrough_pages ?? [pageKey]
	});
}
