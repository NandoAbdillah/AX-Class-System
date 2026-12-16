import { fail, redirect } from '@sveltejs/kit';
import {
	buatSesiLogin,
	COOKIE_SESI,
	hapusSesiLogin,
	verifyPassword
} from '#lib/server/auth.js';
import { cariPenggunaByEmail } from '#lib/server/booking.js';
import { isGoogleAuthConfigured, mapGoogleError } from '#lib/server/googleAuth.js';
import { defaultHomeForRole } from '#lib/roles.js';

export function load({ url }) {
	return {
		googleEnabled: isGoogleAuthConfigured(),
		oauthError: mapGoogleError(url.searchParams.get('error'))
	};
}

export const actions = {
	login: async ({ request, cookies }) => {
		const formData = await request.formData();
		const email = String(formData.get('login-email') ?? '').trim();
		const password = String(formData.get('login-password') ?? '');

		if (!email || !password) {
			return fail(400, { error: 'Email dan password wajib diisi.' });
		}

		let redirectTarget = '/studio';
		try {
			const user = await cariPenggunaByEmail(email);

			if (!user || !verifyPassword(password, user.password_hash)) {
				return fail(401, { error: 'Email atau password salah.' });
			}

			if (user.is_banned) {
				return fail(403, {
					error: user.alasan_banned
						? `Akun Anda diblokir: ${user.alasan_banned}`
						: 'Akun Anda sedang diblokir oleh Superadmin.'
				});
			}

			redirectTarget = defaultHomeForRole(user.peran);
			const { id_sesi, berlaku_sampai } = await buatSesiLogin(user.id_pengguna);

			cookies.set(COOKIE_SESI, id_sesi, {
				path: '/',
				httpOnly: true,
				sameSite: 'lax',
				expires: berlaku_sampai
			});
		} catch (err) {
			const pgErr = /** @type {{ code?: string }} */ (err);
			if (pgErr?.code === '42703') {
				return fail(500, {
					error: 'Skema akun belum lengkap. Hubungi pengelola sistem.'
				});
			}

			console.error('Gagal memproses login:', err);
			return fail(500, { error: 'Gagal memeriksa akun saat ini. Silakan coba lagi.' });
		}

		throw redirect(303, redirectTarget);
	},

	logout: async ({ cookies }) => {
		const idSesi = cookies.get(COOKIE_SESI);

		if (idSesi) {
			try {
				await hapusSesiLogin(idSesi);
			} catch (err) {
				console.error('Gagal menghapus sesi:', err);
			}
			cookies.delete(COOKIE_SESI, { path: '/' });
		}

		throw redirect(303, '/login');
	}
};
