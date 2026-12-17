import { createHmac, timingSafeEqual } from 'node:crypto';

export const QR_ROTATION_SECONDS = 30;
const QR_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

/**
 * Resolve server-side HMAC key for realtime room QR generation.
 * Never exposed to client payloads.
 */
function getQrSigningKey() {
	return (
		process.env.QR_SIGNING_SECRET ||
		process.env.SESSION_SECRET ||
		'lyfeeax-a10-dynamic-qr-v1'
	);
}

/**
 * Compute current 30-second rotation slot and remaining countdown seconds.
 * @param {number} [nowMs]
 */
export function getQrSlot(nowMs = Date.now()) {
	const periodMs = QR_ROTATION_SECONDS * 1000;
	const slot = Math.floor(nowMs / periodMs);
	const nextRotationAt = (slot + 1) * periodMs;
	const remainingSeconds = Math.max(1, Math.ceil((nextRotationAt - nowMs) / 1000));
	return { slot, nextRotationAt, remainingSeconds };
}

/**
 * Derive a 6-character unambiguous uppercase code for a room & time slot.
 * @param {{ id_ruang: number, kode_ruang: string, kunci_qr: string }} room
 * @param {number} slot
 */
export function computeRoomQrCode(room, slot) {
	const secret = String(room?.kunci_qr ?? '').trim();
	const roomId = Number(room?.id_ruang ?? 0);
	const digest = createHmac('sha256', getQrSigningKey())
		.update(`${roomId}:${secret}:${slot}`)
		.digest();

	let code = '';
	for (let i = 0; i < 6; i++) {
		code += QR_ALPHABET[digest[i] % QR_ALPHABET.length];
	}
	return code;
}

/**
 * Generate realtime QR payload and metadata for Staff TU screen & Kiosk mode.
 * @param {{ id_ruang: number, kode_ruang: string, kunci_qr: string }} room
 * @param {number} [nowMs]
 */
export function generateRoomQrState(room, nowMs = Date.now()) {
	const { slot, nextRotationAt, remainingSeconds } = getQrSlot(nowMs);
	const token = computeRoomQrCode(room, slot);
	const roomCode = String(room.kode_ruang ?? '').trim().toUpperCase();
	return {
		token,
		qrPayload: `AXQR|${roomCode}|${token}`,
		slot,
		rotationSeconds: QR_ROTATION_SECONDS,
		nextRotationAt,
		remainingSeconds
	};
}

/**
 * Parse either full scanned QR payload ("AXQR|A10.01.02|7K4M9P") or 6-char manual token.
 * @param {string} rawInput
 */
export function parseSubmittedQr(rawInput) {
	const cleaned = String(rawInput ?? '').trim().toUpperCase();
	if (!cleaned) {
		return { kodeRuang: null, token: '' };
	}
	if (cleaned.startsWith('AXQR|')) {
		const parts = cleaned.split('|');
		const kodeRuang = String(parts[1] ?? '').trim() || null;
		const token = String(parts[2] ?? '').trim();
		return { kodeRuang, token };
	}
	return { kodeRuang: null, token: cleaned };
}

/**
 * Constant-time token comparison.
 * @param {string} submitted
 * @param {string} expected
 */
function safeTokenEqual(submitted, expected) {
	const a = Buffer.from(submitted, 'utf8');
	const b = Buffer.from(expected, 'utf8');
	if (a.length === 0 || a.length !== b.length) return false;
	return timingSafeEqual(a, b);
}

/**
 * Verify submitted QR against current 30s slot or immediate previous slot (grace window).
 * Rejects empty strings, mismatched rooms, and static database kunci_qr values.
 * @param {{ id_ruang: number, kode_ruang: string, kunci_qr: string }} room
 * @param {string} rawInput
 * @param {number} [nowMs]
 */
export function verifyRoomQrToken(room, rawInput, nowMs = Date.now()) {
	const cleanedRaw = String(rawInput ?? '').trim();
	if (!cleanedRaw) {
		return { valid: false, reason: 'INVALID_OR_EXPIRED' };
	}

	const staticKey = String(room?.kunci_qr ?? '').trim().toUpperCase();
	const parsed = parseSubmittedQr(cleanedRaw);
	if (!parsed.token || (staticKey && parsed.token === staticKey)) {
		return { valid: false, reason: 'INVALID_OR_EXPIRED' };
	}

	const expectedRoomCode = String(room?.kode_ruang ?? '').trim().toUpperCase();
	if (parsed.kodeRuang && parsed.kodeRuang !== expectedRoomCode) {
		return {
			valid: false,
			reason: 'WRONG_ROOM',
			scannedRoom: parsed.kodeRuang
		};
	}

	const { slot } = getQrSlot(nowMs);
	const currentCode = computeRoomQrCode(room, slot);
	const prevCode = computeRoomQrCode(room, slot - 1);

	if (safeTokenEqual(parsed.token, currentCode) || safeTokenEqual(parsed.token, prevCode)) {
		return { valid: true };
	}

	return { valid: false, reason: 'INVALID_OR_EXPIRED' };
}
