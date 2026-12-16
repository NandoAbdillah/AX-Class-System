import nodemailer from 'nodemailer';

/** @param {string} str */
function escapeHtml(str) {
	return str
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;');
}

/**
 * Mengirim email OTP reset password via Gmail SMTP (nodemailer) atau Resend API,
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

	const smtpUser = process.env.SMTP_USER?.trim();
	const smtpPass = process.env.SMTP_PASS?.replace(/\s+/g, '').trim();

	if (smtpUser && smtpPass) {
		const host = process.env.SMTP_HOST?.trim() || 'smtp.gmail.com';
		const port = Number(process.env.SMTP_PORT || 465);
		const secure = port === 465;
		const from = process.env.MAIL_FROM?.trim() || `LyfeeAX UNESA <${smtpUser}>`;

		const transporter = nodemailer.createTransport({
			host,
			port,
			secure,
			auth: {
				user: smtpUser,
				pass: smtpPass
			}
		});

		await transporter.sendMail({ from, to, subject, text, html });
		return { sent: true, mode: 'smtp' };
	}

	const apiKey = process.env.RESEND_API_KEY?.trim();
	const resendFrom = process.env.MAIL_FROM?.trim() || 'LyfeeAX UNESA <onboarding@resend.dev>';

	if (apiKey) {
		const response = await fetch('https://api.resend.com/emails', {
			method: 'POST',
			headers: {
				Authorization: `Bearer ${apiKey}`,
				'Content-Type': 'application/json'
			},
			body: JSON.stringify({
				from: resendFrom,
				to: [to],
				subject,
				html,
				text
			})
		});

		if (!response.ok) {
			const errText = await response.text().catch(() => '');
			throw new Error(`Gagal mengirim email OTP (${response.status}): ${errText}`);
		}

		return { sent: true, mode: 'resend' };
	}

	console.info(`[LyfeeAX OTP] Reset password untuk ${to}: ${kode}`);
	return { sent: false, mode: 'console' };
}
