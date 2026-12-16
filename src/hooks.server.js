import { ambilUserDariSesi, COOKIE_SESI } from '#lib/server/auth.js';

/** @type {import('@sveltejs/kit/hooks').Handle} */
export const handle = async ({ event, resolve }) => {
	const idSesi = event.cookies.get(COOKIE_SESI);
	event.locals.user = null;

	if (idSesi) {
		try {
			const user = await ambilUserDariSesi(idSesi);
			if (user) {
				event.locals.user = {
					id_pengguna: user.id_pengguna,
					email: user.email,
					nama_lengkap: user.nama_lengkap,
					peran: user.peran,
					prodi: user.prodi,
					xp: user.xp ?? 0,
					avatar_config: user.avatar_config ?? null,
					sudah_walkthrough: Boolean(user.sudah_walkthrough),
					walkthrough_pages: Array.isArray(user.walkthrough_pages) ? user.walkthrough_pages : []
				};
			} else {
				event.cookies.delete(COOKIE_SESI, { path: '/' });
			}
		} catch (err) {
			console.error('Gagal memeriksa sesi login:', err);
		}
	}

	return resolve(event);
};
