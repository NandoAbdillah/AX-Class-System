import { fail, redirect } from '@sveltejs/kit';
import {
	ambilUserDariTokenReset,
	COOKIE_RESET,
	hashPassword,
	simpanPasswordDariTokenReset
} from '#lib/server/auth.js';

export async function load({ cookies }) {
	const token = cookies.get(COOKIE_RESET);
	const record = await ambilUserDariTokenReset(token);
	if (!record) {
		cookies.delete(COOKIE_RESET, { path: '/lupa-password' });
		throw redirect(303, '/lupa-password?expired=1');
	}

	return {
		email: record.email
	};
}

export const actions = {
	savePassword: async ({ request, cookies }) => {
		const token = cookies.get(COOKIE_RESET);
		const formData = await request.formData();
		const passwordBaru = String(formData.get('reset-password-baru') ?? '');
		const konfirmasiPassword = String(formData.get('reset-konfirmasi-password') ?? '');

		if (passwordBaru.length < 6 || passwordBaru.length > 128) {
			return fail(400, {
				error: 'Password baru harus terdiri dari 6 sampai 128 karakter.'
			});
		}

		if (passwordBaru !== konfirmasiPassword) {
			return fail(400, {
				error: 'Konfirmasi password baru tidak sama.'
			});
		}

		const result = await simpanPasswordDariTokenReset({
			token,
			password_hash: hashPassword(passwordBaru)
		});

		if (!result.ok) {
			cookies.delete(COOKIE_RESET, { path: '/lupa-password' });
			return fail(400, { error: result.error });
		}

		cookies.delete(COOKIE_RESET, { path: '/lupa-password' });
		throw redirect(303, '/login?reset=1');
	}
};
