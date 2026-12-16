import { fail } from '@sveltejs/kit';
import { hashPassword } from '#lib/server/auth.js';
import { buatPengguna } from '#lib/server/booking.js';
import { isGoogleAuthConfigured } from '#lib/server/googleAuth.js';
import { isValidEmail, normalizeEmail } from '#lib/server/validators.js';

export function load() {
	return {
		googleEnabled: isGoogleAuthConfigured()
	};
}

export const actions = {
	default: async ({ request }) => {
		const formData = await request.formData();
		const nama_lengkap = String(formData.get('reg-nama') ?? '').trim().slice(0, 120);
		const email = normalizeEmail(formData.get('reg-email'));
		const peran = String(formData.get('peran') ?? 'mahasiswa').trim();
		const prodi = String(formData.get('reg-prodi') ?? 'Teknik Informatika').trim().slice(0, 100);
		const password = String(formData.get('reg-password') ?? '');
		const ulangi_password = String(formData.get('reg-ulangi-password') ?? '');

		const peranValid = ['mahasiswa', 'pj', 'dosen', 'admin'];
		if (!nama_lengkap || !isValidEmail(email) || !prodi || !peranValid.includes(peran)) {
			return fail(400, { error: 'Lengkapi seluruh data pendaftaran dengan email kampus yang valid.' });
		}

		const inviteSecret = process.env.MANAGER_INVITE_CODE?.trim();
		if (inviteSecret && (peran === 'dosen' || peran === 'admin')) {
			const kodePengelola = String(formData.get('kode_pengelola') ?? '').trim();
			if (kodePengelola !== inviteSecret) {
				return fail(403, { error: 'Kode otorisasi pengelola tidak sesuai.' });
			}
		}

		if (password.length < 6 || password.length > 128) {
			return fail(400, { error: 'Password harus terdiri dari 6 sampai 128 karakter.' });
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
