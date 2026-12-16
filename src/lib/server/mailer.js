import { getEnv } from './env.js';

/** @param {string} str */
function escapeHtml(str) {
	return str
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;');
}

/**
 * Mengirim email OTP reset password via Google Apps Script Web App (HTTPS port 443),
 * atau mencetak ke log server jika pengirim belum dikonfigurasi.
 * @param {{ to: string; nama?: string; kode: string }} params
 */
export async function kirimEmailOtp({ to, nama = '', kode }) {
	const recipientName = escapeHtml(nama || 'Pengguna LyfeeAX');
	const safeCode = escapeHtml(kode);
	const subject = 'Kode OTP Reset Password LyfeeAX';
	const text = `Halo ${nama || 'Pengguna LyfeeAX'}, kode OTP reset password Anda adalah ${kode}. Kode berlaku selama 10 menit.`;
	const html = `
		<div style="font-family: sans-serif; max-width: 480px; margin: 0 auto; color: #111827;">
			<h2 style="margin-bottom: 8px;">Reset Password Akun LyfeeAX</h2>
			<p>Halo ${recipientName},</p>
			<p>Gunakan kode OTP berikut untuk mengatur ulang password akun Anda:</p>
			<div style="font-size: 28px; font-weight: 700; letter-spacing: 6px; padding: 14px 18px; background: #f3f4f6; border-radius: 8px; text-align: center; margin: 16px 0;">
				${safeCode}
			</div>
			<p style="font-size: 14px; color: #4b5563;">Kode berlaku selama 10 menit dan hanya bisa dipakai satu kali. Abaikan email ini jika Anda tidak meminta reset password.</p>
		</div>
	`;

	const gasUrl = getEnv('GAS_MAIL_URL');
	const gasSecret = getEnv('GAS_MAIL_SECRET');

	if (gasUrl) {
		const response = await fetch(gasUrl, {
			method: 'POST',
			headers: {
				'Content-Type': 'application/json'
			},
			redirect: 'follow',
			body: JSON.stringify({
				secret: gasSecret,
				to,
				subject,
				text,
				html
			})
		});

		const rawText = await response.text().catch(() => '');
		if (!response.ok) {
			throw new Error(`Gagal mengirim email OTP via Apps Script (${response.status}): ${rawText}`);
		}

		try {
			const parsed = JSON.parse(rawText);
			if (parsed && parsed.ok === false) {
				throw new Error(parsed.error || 'Apps Script menolak permintaan kirim OTP.');
			}
		} catch (parseErr) {
			if (parseErr instanceof Error && !parseErr.message.includes('JSON')) {
				throw parseErr;
			}
		}

		return { sent: true, mode: 'gas' };
	}

	console.info(`[LyfeeAX OTP] Reset password untuk ${to}: ${kode}`);
	return { sent: false, mode: 'console' };
}
