import test from 'node:test';
import assert from 'node:assert/strict';

import { hashPassword, verifyPassword } from '../src/lib/server/auth.js';
import {
	normalizeEmail,
	isValidEmail,
	parsePositiveInt,
	buildWibRange,
	sanitizeAvatarConfig,
	validateFacilityCondition,
	validatePaymentMethod,
	isRoomBookableForClass,
	isRoomRentable
} from '../src/lib/server/validators.js';

test('hashPassword and verifyPassword handle valid, wrong, and malformed hashes safely', () => {
	const hash = hashPassword('rahasia123');
	assert.equal(verifyPassword('rahasia123', hash), true);
	assert.equal(verifyPassword('salah', hash), false);
	assert.equal(verifyPassword('rahasia123', null), false);
	assert.equal(verifyPassword('rahasia123', ''), false);
	assert.equal(verifyPassword('rahasia123', 'tanpa_titik_dua'), false);
	assert.equal(verifyPassword('rahasia123', 'salt:abc'), false);
	assert.equal(verifyPassword('rahasia123', 'salt:zzzz'), false);
	assert.equal(verifyPassword('', hash), false);
});

test('normalizeEmail and isValidEmail trim, lowercase, and reject malformed addresses', () => {
	assert.equal(normalizeEmail('  Budi.Santoso@MHS.UNESA.AC.ID '), 'budi.santoso@mhs.unesa.ac.id');
	assert.equal(isValidEmail('budi@mhs.unesa.ac.id'), true);
	assert.equal(isValidEmail('not-an-email'), false);
	assert.equal(isValidEmail('a@b'), false);
	assert.equal(isValidEmail(''), false);
	assert.equal(isValidEmail(`${'a'.repeat(150)}@unesa.ac.id`), false);
});

test('parsePositiveInt validates positive integers strictly', () => {
	assert.equal(parsePositiveInt(12), 12);
	assert.equal(parsePositiveInt('42'), 42);
	assert.equal(parsePositiveInt(0), null);
	assert.equal(parsePositiveInt(-5), null);
	assert.equal(parsePositiveInt(1.5), null);
	assert.equal(parsePositiveInt(NaN), null);
	assert.equal(parsePositiveInt('abc'), null);
	assert.equal(parsePositiveInt(''), null);
});

test('buildWibRange validates real calendar dates, HH:MM times, and chronological ordering', () => {
	const ok = buildWibRange('2027-05-20', '08:00', '10:30');
	assert.deepEqual(ok, {
		waktu_mulai: '2027-05-20 08:00:00+07',
		waktu_selesai: '2027-05-20 10:30:00+07'
	});

	assert.throws(() => buildWibRange('2027-02-30', '08:00', '10:00'), /tanggal/i);
	assert.throws(() => buildWibRange('20-05-2027', '08:00', '10:00'), /tanggal/i);
	assert.throws(() => buildWibRange('2027-05-20', '25:00', '26:00'), /jam/i);
	assert.throws(() => buildWibRange('2027-05-20', '10:00', '09:00'), /selesai/i);
	assert.throws(() => buildWibRange('2027-05-20', '10:00', '10:00'), /selesai/i);
});

test('sanitizeAvatarConfig accepts valid fields, strips unknown keys, and rejects invalid/oversized payloads', () => {
	const clean = sanitizeAvatarConfig({
		gender: 'female',
		outfit: 'informatics-pdh',
		expression: 'happy',
		hairStyle: 'ponytail',
		hairColor: '#0B2D6B',
		glasses: 'retro',
		accessory: 'lanyard',
		prop: 'laptop',
		viewAngle: 'three-quarter',
		zoom: 3.5,
		rimLight: false,
		maliciousField: 'drop table',
		roleOverride: 'admin'
	});

	assert.equal(clean.gender, 'female');
	assert.equal(clean.outfit, 'informatics-pdh');
	assert.equal(clean.zoom, 1.8);
	assert.equal(clean.rimLight, false);
	assert.equal('maliciousField' in clean, false);
	assert.equal('roleOverride' in clean, false);

	assert.throws(() => sanitizeAvatarConfig(['female']), /tidak valid/i);
	assert.throws(() => sanitizeAvatarConfig(null), /tidak valid/i);
	assert.throws(() => sanitizeAvatarConfig('string'), /tidak valid/i);
	assert.throws(() => sanitizeAvatarConfig({ gender: 'robot' }), /tidak valid/i);
	assert.throws(() => sanitizeAvatarConfig({ hairColor: 'red<script>' }), /tidak valid/i);
	assert.throws(
		() => sanitizeAvatarConfig({ extra: 'x'.repeat(5000) }),
		/terlalu besar|tidak valid/i
	);
});

test('validateFacilityCondition accepts valid UI AC and Projector states and rejects arbitrary values', () => {
	assert.equal(validateFacilityCondition('baik', 'ac'), 'baik');
	assert.equal(validateFacilityCondition('kurang_dingin', 'ac'), 'kurang_dingin');
	assert.equal(validateFacilityCondition('rusak', 'ac'), 'rusak');
	assert.equal(validateFacilityCondition('redup', 'proyektor'), 'redup');
	assert.throws(() => validateFacilityCondition('meledak', 'ac'), /kondisi ac/i);
	assert.throws(() => validateFacilityCondition('kurang_dingin', 'proyektor'), /proyektor/i);
});

test('validatePaymentMethod allows all UI payment options and rejects unknown channels', () => {
	assert.equal(validatePaymentMethod('QRIS'), 'QRIS');
	assert.equal(validatePaymentMethod('VA BNI'), 'VA BNI');
	assert.equal(validatePaymentMethod('VA Mandiri'), 'VA Mandiri');
	assert.equal(validatePaymentMethod('Virtual Account BNI'), 'Virtual Account BNI');
	assert.equal(validatePaymentMethod('Virtual Account Mandiri'), 'Virtual Account Mandiri');
	assert.throws(() => validatePaymentMethod('GRATIS_HACK'), /metode pembayaran/i);
});

test('room eligibility helpers block Lantai 2, dosen, and fasilitas rooms consistently', () => {
	assert.equal(isRoomBookableForClass({ lantai: 1, tipe_ruang: 'kelas' }), true);
	assert.equal(isRoomBookableForClass({ lantai: 3, tipe_ruang: 'lab' }), true);
	assert.equal(isRoomBookableForClass({ lantai: 4, tipe_ruang: 'auditorium' }), true);
	assert.equal(isRoomBookableForClass({ lantai: 2, tipe_ruang: 'kelas' }), false);
	assert.equal(isRoomBookableForClass({ lantai: 2, tipe_ruang: 'dosen' }), false);
	assert.equal(isRoomBookableForClass({ lantai: 1, tipe_ruang: 'fasilitas' }), false);

	assert.equal(isRoomRentable({ lantai: 4, tipe_ruang: 'auditorium', tarif_sewa: 2500000 }), true);
	assert.equal(isRoomRentable({ lantai: 1, tipe_ruang: 'fasilitas', tarif_sewa: 0 }), false);
	assert.equal(isRoomRentable({ lantai: 2, tipe_ruang: 'dosen', tarif_sewa: 0 }), false);
});
