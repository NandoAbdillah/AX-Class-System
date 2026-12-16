import { fail, redirect } from '@sveltejs/kit';
import {
	buatOtpResetPassword,
	COOKIE_RESET,
	verifikasiOtpResetPassword
} from '#lib/server/auth.js';
import { cariPenggunaByEmail } from '#lib/server/booking.js';
import { kirimEmailOtp } from '#lib/server/mailer.js';
import { isValidEmail, normalizeEmail } from '#lib/server/validators.js';

export function load({ url }) {
	const rawEmail = normalizeEmail(url.searchParams.get('email'));
	return {
		initialEmail: isValidEmail(rawEmail) ? rawEmail : '',
		expired: url.searchParams.get('expired') === '1'
	};
}

export const actions = {
	requestOtp: async ({ request }) => {
		const formData = await request.formData();
		const email = normalizeEmail(formData.get('reset-email'));

		if (!isValidEmail(email)) {
			return fail(400, {
				step: 'request',
				email,
				error: 'Masukkan alamat email kampus yang valid.'
			});
		}

		try {
			const user = await cariPenggunaByEmail(email);
			let devOtp = null;

			if (user && !user.is_banned) {
				const { kode, cooldownSeconds } = await buatOtpResetPassword(user.id_pengguna);
				if (cooldownSeconds > 0) {
					return fail(429, {
						step: 'verify',
						email,
						cooldownSeconds,
						error: `Tunggu ${cooldownSeconds} detik sebelum meminta kode OTP baru.`
					});
				}

				if (kode) {
					const mailRes = await kirimEmailOtp({
						to: user.email,
						nama: user.nama_lengkap,
						kode
					});
					if (mailRes.mode === 'console' && process.env.NODE_ENV !== 'production') {
						devOtp = kode;
					}
				}
			}

			return {
				step: 'verify',
				email,
				cooldownSeconds: 60,
				devOtp,
				success: 'Jika email terdaftar, kode OTP 6 digit telah dikirim dan berlaku 10 menit.'
			};
		} catch (err) {
			console.error('Gagal mengirim OTP reset password:', err);
			return fail(500, {
				step: 'request',
				email,
				error: 'Gagal mengirim kode OTP saat ini. Silakan coba lagi.'
			});
		}
	},

	verifyOtp: async ({ request, cookies }) => {
		const formData = await request.formData();
		const email = normalizeEmail(formData.get('reset-email'));
		const kode = String(formData.get('reset-otp') ?? '').replace(/\s+/g, '');

		if (!isValidEmail(email)) {
			return fail(400, {
				step: 'request',
				email,
				error: 'Alamat email tidak valid.'
			});
		}

		if (!/^\d{6}$/.test(kode)) {
			return fail(400, {
				step: 'verify',
				email,
				error: 'Masukkan kode OTP tepat 6 digit angka.'
			});
		}

		const user = await cariPenggunaByEmail(email);
		if (!user || user.is_banned) {
			return fail(400, {
				step: 'verify',
				email,
				error: 'Kode OTP tidak valid atau sudah kedaluwarsa.'
			});
		}

		const result = await verifikasiOtpResetPassword({
			id_pengguna: user.id_pengguna,
			kode
		});

		if (!result.ok || !result.token) {
			return fail(400, {
				step: 'verify',
				email,
				error: result.error ?? 'Verifikasi OTP gagal.'
			});
		}

		cookies.set(COOKIE_RESET, result.token, {
			path: '/lupa-password',
			httpOnly: true,
			sameSite: 'lax',
			secure: process.env.NODE_ENV === 'production',
			maxAge: 600
		});

		throw redirect(303, '/lupa-password/reset');
	}
};
