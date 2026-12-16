import { fail, redirect } from '@sveltejs/kit';
import {
	ambilAuthPengguna,
	COOKIE_SESI,
	hashPassword,
	ubahNamaPengguna,
	ubahPasswordPengguna,
	verifyPassword
} from '#lib/server/auth.js';

export async function load({ locals }) {
	if (!locals.user) {
		throw redirect(303, '/login');
	}

	const account = await ambilAuthPengguna(locals.user.id_pengguna);
	if (!account) {
		throw redirect(303, '/login');
	}

	return {
		profile: {
			id_pengguna: account.id_pengguna,
			email: account.email,
			nama_lengkap: account.nama_lengkap,
			peran: account.peran,
			prodi: account.prodi,
			xp: account.xp ?? 0,
			avatar_config: account.avatar_config ?? null
		},
		hasPassword: Boolean(account.password_hash)
	};
}

export const actions = {
	updateName: async ({ request, locals }) => {
		if (!locals.user) {
			return fail(401, { section: 'name', error: 'Silakan masuk terlebih dahulu.' });
		}

		const formData = await request.formData();
		const nama_lengkap = String(formData.get('profil-nama') ?? '').trim();

		if (nama_lengkap.length < 2 || nama_lengkap.length > 120) {
			return fail(400, {
				section: 'name',
				error: 'Nama lengkap harus terdiri dari 2 sampai 120 karakter.'
			});
		}

		try {
			const updated = await ubahNamaPengguna(locals.user.id_pengguna, nama_lengkap);
			if (!updated) {
				return fail(404, { section: 'name', error: 'Akun tidak ditemukan.' });
			}
			return {
				section: 'name',
				success: 'Nama profil berhasil diperbarui.'
			};
		} catch (err) {
			console.error('Gagal memperbarui nama profil:', err);
			return fail(500, {
				section: 'name',
				error: 'Gagal memperbarui nama profil saat ini. Silakan coba lagi.'
			});
		}
	},

	updatePassword: async ({ request, locals, cookies }) => {
		if (!locals.user) {
			return fail(401, { section: 'password', error: 'Silakan masuk terlebih dahulu.' });
		}

		const account = await ambilAuthPengguna(locals.user.id_pengguna);
		if (!account) {
			return fail(404, { section: 'password', error: 'Akun tidak ditemukan.' });
		}

		const formData = await request.formData();
		const password_lama = String(formData.get('profil-password-lama') ?? '');
		const password_baru = String(formData.get('profil-password-baru') ?? '');
		const konfirmasi_password = String(formData.get('profil-konfirmasi-password') ?? '');

		if (account.password_hash) {
			if (!verifyPassword(password_lama, account.password_hash)) {
				return fail(400, { section: 'password', error: 'Password saat ini tidak sesuai.' });
			}
			if (password_lama === password_baru) {
				return fail(400, {
					section: 'password',
					error: 'Password baru harus berbeda dari password saat ini.'
				});
			}
		}

		if (password_baru.length < 6 || password_baru.length > 128) {
			return fail(400, {
				section: 'password',
				error: 'Password baru harus terdiri dari 6 sampai 128 karakter.'
			});
		}

		if (password_baru !== konfirmasi_password) {
			return fail(400, {
				section: 'password',
				error: 'Konfirmasi password baru tidak sama.'
			});
		}

		try {
			const nextHash = hashPassword(password_baru);
			await ubahPasswordPengguna(
				locals.user.id_pengguna,
				nextHash,
				cookies.get(COOKIE_SESI) ?? null
			);

			return {
				section: 'password',
				success: account.password_hash
					? 'Password berhasil diperbarui.'
					: 'Password akun berhasil dibuat.'
			};
		} catch (err) {
			console.error('Gagal memperbarui password profil:', err);
			return fail(500, {
				section: 'password',
				error: 'Gagal memperbarui password saat ini. Silakan coba lagi.'
			});
		}
	}
};
