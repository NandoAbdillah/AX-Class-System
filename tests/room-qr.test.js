import test from 'node:test';
import assert from 'node:assert/strict';

import {
	computeRoomQrCode,
	generateRoomQrState,
	getQrSlot,
	parseSubmittedQr,
	QR_ROTATION_SECONDS,
	verifyRoomQrToken
} from '../src/lib/server/roomQr.js';

const ROOM_A = {
	id_ruang: 101,
	kode_ruang: 'A10.01.02',
	kunci_qr: 'qr_a10_01_02'
};

const ROOM_B = {
	id_ruang: 102,
	kode_ruang: 'A10.01.03',
	kunci_qr: 'qr_a10_01_03'
};

test('roomQr generates distinct per-room tokens that rotate automatically every 30s', () => {
	const t0 = 1_750_000_000_000;
	const stateA = generateRoomQrState(ROOM_A, t0);
	const stateB = generateRoomQrState(ROOM_B, t0);

	assert.equal(stateA.rotationSeconds, QR_ROTATION_SECONDS);
	assert.equal(stateA.token.length, 6);
	assert.match(stateA.qrPayload, /^AXQR\|A10\.01\.02\|[A-Z0-9]{6}$/);
	assert.notEqual(stateA.token, stateB.token, 'Different rooms must have unique tokens');

	const nextSlotTime = t0 + QR_ROTATION_SECONDS * 1000;
	const stateANext = generateRoomQrState(ROOM_A, nextSlotTime);
	assert.notEqual(stateANext.token, stateA.token, 'Token must change on next 30s slot');
});

test('verifyRoomQrToken accepts current slot and 1-slot grace, rejects expired, wrong-room, and static kunci_qr', () => {
	const periodMs = QR_ROTATION_SECONDS * 1000;
	const t0 = Math.floor(1_750_000_000_000 / periodMs) * periodMs + 5000;

	const currentState = generateRoomQrState(ROOM_A, t0);
	const roomBState = generateRoomQrState(ROOM_B, t0);

	// Full scanned payload passes
	assert.deepEqual(verifyRoomQrToken(ROOM_A, currentState.qrPayload, t0), { valid: true });
	// Manual lowercase 6-char code passes
	assert.deepEqual(verifyRoomQrToken(ROOM_A, currentState.token.toLowerCase(), t0), { valid: true });

	// 1-slot grace window passes (t0 + 30s)
	assert.deepEqual(verifyRoomQrToken(ROOM_A, currentState.qrPayload, t0 + periodMs), { valid: true });

	// 2 slots later is expired (t0 + 60s)
	assert.deepEqual(verifyRoomQrToken(ROOM_A, currentState.qrPayload, t0 + periodMs * 2), {
		valid: false,
		reason: 'INVALID_OR_EXPIRED'
	});

	// Wrong room QR rejected with WRONG_ROOM
	assert.deepEqual(verifyRoomQrToken(ROOM_A, roomBState.qrPayload, t0), {
		valid: false,
		reason: 'WRONG_ROOM',
		scannedRoom: 'A10.01.03'
	});

	// Static database kunci_qr rejected
	assert.deepEqual(verifyRoomQrToken(ROOM_A, ROOM_A.kunci_qr, t0), {
		valid: false,
		reason: 'INVALID_OR_EXPIRED'
	});

	// Empty token rejected
	assert.deepEqual(verifyRoomQrToken(ROOM_A, '   ', t0), {
		valid: false,
		reason: 'INVALID_OR_EXPIRED'
	});

	// Secret rotation immediately invalidates prior token
	const rotatedRoomA = { ...ROOM_A, kunci_qr: 'qr_rotated_new_secret_123' };
	assert.deepEqual(verifyRoomQrToken(rotatedRoomA, currentState.qrPayload, t0), {
		valid: false,
		reason: 'INVALID_OR_EXPIRED'
	});
});

test('parseSubmittedQr extracts room code and token cleanly', () => {
	assert.deepEqual(parseSubmittedQr('  axqr|a10.01.02|7k4m9p '), {
		kodeRuang: 'A10.01.02',
		token: '7K4M9P'
	});
	assert.deepEqual(parseSubmittedQr(' 7k4m9p '), {
		kodeRuang: null,
		token: '7K4M9P'
	});
	const { slot } = getQrSlot(1_750_000_000_000);
	assert.equal(computeRoomQrCode(ROOM_A, slot).length, 6);
});
