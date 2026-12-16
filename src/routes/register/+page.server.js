import { fail } from '@sveltejs/kit';
import { hashPassword } from '#lib/server/auth.js';
import { buatPengguna } from '#lib/server/booking.js';
import { isGoogleAuthConfigured } from '#lib/server/googleAuth.js';

export function load() {
	return {
		googleEnabled: isGoogleAuthConfigured()
	};
}

export const actions = {
	default: async ({ request }) => {
		const formData = await request.formData();
		const nama_lengkap = String(formData.get('reg-nama') ?? '').trim();
		const email = String(formData.get('reg-email') ?? '').trim();
		const peran = String(formData.get('peran') ?? 'mahasiswa');
		const prodi = String(formData.get('reg-prodi') ?? 'Teknik Informatika').trim();
		const password = String(formData.get('reg-password') ?? '');
		const ulangi_password = String(formData.get('reg-ulangi-password') ?? '');

		const peranValid = ['mahasiswa', 'pj', 'dosen', 'admin'];
		if (!nama_lengkap || !email || !prodi || !peranValid.includes(peran)) {
			return fail(400, { error: 'Lengkapi seluruh data pendaftaran dengan benar.' });
		}

		if (password.length < 6) {
			return fail(400, { error: 'Password minimal 6 karakter.' });
		}

		if (password !== ulangi_password) {
			return fail(400, { error: 'Konfirmasi password tidak sama.' });
		}

		try {
			const password_hash = hashPassword(password);
			const user = await buatPengguna({ email, nama_lengkap, peran, prodi, password_hash });

			return {
				success: `Akun ${user.nama_lengkap} (${user.email}) berhasil dibuat. Silakan masuk di halaman Login.`
			};
		} catch (err) {
			const pgErr = /** @type {{ code?: string }} */ (err);
			if (pgErr?.code === '23505') {
				return fail(409, { error: 'Email tersebut sudah terdaftar.' });
			}
			if (pgErr?.code === '42703') {
				return fail(500, {
					error: 'Skema akun belum lengkap. Hubungi pengelola sistem.'
				});
			}

			console.error('Gagal mendaftar akun:', err);
			return fail(500, { error: 'Gagal menyimpan akun saat ini. Silakan coba lagi.' });
		}
	}
};
