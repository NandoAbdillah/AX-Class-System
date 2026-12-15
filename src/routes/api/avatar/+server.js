import { json } from '@sveltejs/kit';
import { simpanAvatarPengguna } from '#lib/server/lyfeeax.js';

/** @type {import('./$types').RequestHandler} */
export async function POST({ request, locals }) {
	if (!locals.user) {
		return json({ error: 'Masuk akun diperlukan untuk menyimpan avatar.' }, { status: 401 });
	}

	try {
		const body = await request.json();
		const avatarConfig = body?.avatar_config;
		if (!avatarConfig || typeof avatarConfig !== 'object') {
			return json({ error: 'Format konfigurasi avatar tidak valid.' }, { status: 400 });
		}

		await simpanAvatarPengguna({
			id_pengguna: locals.user.id_pengguna,
			avatar_config: avatarConfig
		});

		return json({ ok: true, avatar_config: avatarConfig });
	} catch {
		return json({ error: 'Gagal menyimpan konfigurasi avatar.' }, { status: 400 });
	}
}
