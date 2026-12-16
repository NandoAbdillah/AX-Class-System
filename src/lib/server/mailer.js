import nodemailer from 'nodemailer';
import { getEnv } from './env.js';

/** @param {string} str */
function escapeHtml(str) {
	return str
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;');
}

/** @param {string} raw */
function extractEmailAddress(raw) {
	const match = raw.match(/<([^>]+)>/);
	return (match ? match[1] : raw).trim();
}

/**
 * Mengirim email OTP reset password via Brevo HTTP API (aman untuk Railway),
 * Gmail SMTP (nodemailer), atau Resend API, atau log server jika pengirim belum dikonfigurasi.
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

	const brevoKey = getEnv('BREVO_API_KEY');
	const brevoSenderEmail =
		getEnv('BREVO_SENDER_EMAIL') ||
		getEnv('SMTP_USER') ||
		extractEmailAddress(getEnv('MAIL_FROM'));
	const brevoSenderName = getEnv('BREVO_SENDER_NAME', 'LyfeeAX UNESA');

	if (brevoKey && brevoSenderEmail) {
		const response = await fetch('https://api.brevo.com/v3/smtp/email', {
			method: 'POST',
			headers: {
				'api-key': brevoKey,
				'Content-Type': 'application/json',
				Accept: 'application/json'
			},
			body: JSON.stringify({
				sender: { name: brevoSenderName, email: brevoSenderEmail },
				to: [{ email: to, name: nama || to }],
				subject,
				htmlContent: html,
				textContent: text
			})
		});

		if (!response.ok) {
			const errText = await response.text().catch(() => '');
			throw new Error(`Gagal mengirim email OTP via Brevo (${response.status}): ${errText}`);
		}

		return { sent: true, mode: 'brevo' };
	}

	const smtpUser = getEnv('SMTP_USER');
	const smtpPass = getEnv('SMTP_PASS').replace(/\s+/g, '').trim();

	if (smtpUser && smtpPass) {
		const host = getEnv('SMTP_HOST', 'smtp.gmail.com');
		const port = Number(getEnv('SMTP_PORT', '465'));
		const secure = port === 465;
		const from = getEnv('MAIL_FROM') || `LyfeeAX UNESA <${smtpUser}>`;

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

	const apiKey = getEnv('RESEND_API_KEY');
	const resendFrom = getEnv('MAIL_FROM', 'LyfeeAX UNESA <onboarding@resend.dev>');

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
