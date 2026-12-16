import { fail, redirect } from '@sveltejs/kit';
import { defaultHomeForRole } from '#lib/roles.js';
import { buatSesiLogin, COOKIE_SESI } from '#lib/server/auth.js';
import {
	COOKIE_GOOGLE_PENDING,
	createGoogleUser,
	findExistingGoogleUser,
	isStaffUnesaEmail,
	verifyPendingGoogleProfile
} from '#lib/server/googleAuth.js';

/** @type {import('./$types').PageServerLoad} */
export function load({ cookies }) {
	const raw = cookies.get(COOKIE_GOOGLE_PENDING);
	const pending = verifyPendingGoogleProfile(raw);
	if (!pending || !isStaffUnesaEmail(pending.email)) {
		cookies.delete(COOKIE_GOOGLE_PENDING, { path: '/' });
		throw redirect(302, '/login?error=invalid_state');
	}

	return {
		email: pending.email,
		name: pending.name
	};
}

export const actions = {
	default: async ({ request, cookies, url }) => {
		const raw = cookies.get(COOKIE_GOOGLE_PENDING);
		const pending = verifyPendingGoogleProfile(raw);
		if (!pending || !isStaffUnesaEmail(pending.email)) {
			cookies.delete(COOKIE_GOOGLE_PENDING, { path: '/' });
			throw redirect(302, '/login?error=invalid_state');
		}

		const fd = await request.formData();
		const peran = String(fd.get('peran') ?? '').trim();
		const prodi = String(fd.get('prodi') ?? 'Teknik Informatika').trim() || 'Teknik Informatika';

		if (peran !== 'dosen' && peran !== 'admin') {
			return fail(400, { error: 'Pilih role sebagai Dosen atau Admin Staff Tata Usaha.' });
		}

		let user;
		try {
			user =
				(await findExistingGoogleUser({ googleId: pending.googleId, email: pending.email })) ??
				(await createGoogleUser({
					googleId: pending.googleId,
					email: pending.email,
					name: pending.name,
					peran,
					prodi
				}));
		} catch (err) {
			console.error('Gagal membuat akun staff UNESA:', err);
			return fail(500, { error: 'Gagal menyimpan akun. Silakan coba lagi.' });
		}

		cookies.delete(COOKIE_GOOGLE_PENDING, { path: '/' });

		const { id_sesi, berlaku_sampai } = await buatSesiLogin(user.id_pengguna);
		cookies.set(COOKIE_SESI, id_sesi, {
			path: '/',
			httpOnly: true,
			sameSite: 'lax',
			secure: url.protocol === 'https:',
			expires: berlaku_sampai
		});

		const nextPath =
			pending.next && pending.next.startsWith('/') && !pending.next.startsWith('//')
				? pending.next
				: defaultHomeForRole(user.peran);
		throw redirect(303, nextPath);
	}
};
