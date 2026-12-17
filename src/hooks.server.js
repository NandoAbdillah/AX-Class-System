import { gzipSync } from 'node:zlib';
import { normalizeProdi } from '#lib/prodi.js';
import { ambilUserDariSesi, COOKIE_SESI } from '#lib/server/auth.js';
import { warmPublicHomeSnapshot } from '#lib/server/homeSnapshotCache.js';

export async function init() {
	void warmPublicHomeSnapshot();
}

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
					prodi: normalizeProdi(user.prodi) || user.prodi,
					kelas_asal: user.kelas_asal ?? null,
					prodi_ajar: Array.isArray(user.prodi_ajar) ? user.prodi_ajar : null,
					matkul_ajar: Array.isArray(user.matkul_ajar) ? user.matkul_ajar : null,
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

	const response = await resolve(event);
	const acceptEnc = event.request.headers.get('accept-encoding') || '';
	const contentType = response.headers.get('content-type') || '';

	if (
		response.status === 200 &&
		acceptEnc.includes('gzip') &&
		contentType.includes('text/html') &&
		!response.headers.get('content-encoding')
	) {
		const rawBuf = Buffer.from(await response.arrayBuffer());
		if (rawBuf.length > 1024) {
			const gzBuf = gzipSync(rawBuf, { level: 6 });
			const headers = new Headers(response.headers);
			headers.set('content-encoding', 'gzip');
			headers.set('content-length', String(gzBuf.length));
			headers.append('vary', 'Accept-Encoding');
			return new Response(gzBuf, {
				status: response.status,
				statusText: response.statusText,
				headers
			});
		}
		return new Response(rawBuf, {
			status: response.status,
			statusText: response.statusText,
			headers: response.headers
		});
	}

	return response;
};
