import { json } from '@sveltejs/kit';
import { simpanAvatarPengguna } from '#lib/server/lyfeeax.js';

/** @type {import('./$types').RequestHandler} */
export async function POST({ request, locals }) {
	if (!locals.user) {
		return json({ error: 'Masuk akun diperlukan untuk menyimpan avatar.' }, { status: 401 });
	}

	/** @type {Record<string, unknown> | null} */
	let body = null;
	try {
		body = await request.json();
	} catch {
		return json({ error: 'Format payload JSON avatar tidak valid.' }, { status: 400 });
	}

	try {
		const sanitized = await simpanAvatarPengguna({
			id_pengguna: locals.user.id_pengguna,
			avatar_config: body?.avatar_config
		});

		return json({ ok: true, avatar_config: sanitized });
	} catch (err) {
		const statusCode = /** @type {{ statusCode?: number }} */ (err)?.statusCode;
		const status = statusCode && statusCode >= 400 && statusCode < 500 ? statusCode : 400;
		return json(
			{ error: err instanceof Error ? err.message : 'Gagal menyimpan konfigurasi avatar.' },
			{ status }
		);
	}
}
