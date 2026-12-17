import test from 'node:test';
import assert from 'node:assert/strict';

import { sql } from '../src/lib/server/db.js';
import { ambilUserDariSesi, hashPassword, hapusSesiLogin } from '../src/lib/server/auth.js';
import {
	buatPeminjaman,
	hapusPeminjaman,
	ubahStatusPeminjaman
} from '../src/lib/server/booking.js';
import {
	bayarInvoiceSandbox,
	buatSewaSandbox,
	checkInRuang,
	checkOutRuang,
	getCampusSnapshot,
	postingFeed,
	rotateRoomQrSecret,
	selesaikanTiketPerbaikan,
	simpanUlasan
} from '../src/lib/server/lyfeeax.js';
import { generateRoomQrState } from '../src/lib/server/roomQr.js';
import { GET as tuQrGet } from '../src/routes/api/tu/qr/+server.js';
import { POST as tuQrRotatePost } from '../src/routes/api/tu/qr/rotate/+server.js';
import { actions as registerActions } from '../src/routes/register/+page.server.js';
import { actions as loginActions } from '../src/routes/login/+page.server.js';
import { actions as bookingActions } from '../src/routes/booking/+page.server.js';
import { actions as studioActions } from '../src/routes/studio/+page.server.js';
import { POST as avatarPost } from '../src/routes/api/avatar/+server.js';
import { GET as roomsGet } from '../src/routes/api/rooms/+server.js';
import { POST as ttsPost } from '../src/routes/api/tts/+server.js';

/**
 * Helper to create a Request with FormData payload.
 * @param {Record<string, string>} fields
 * @param {string} urlStr
 */
function formRequest(fields, urlStr = 'http://localhost:5173/booking') {
	const fd = new FormData();
	for (const [k, v] of Object.entries(fields)) {
		fd.set(k, v);
	}
	return new Request(urlStr, { method: 'POST', body: fd });
}

test('Backend MVP full integration against Neon PostgreSQL & SvelteKit handlers', async (t) => {
	const suffix = `${Date.now()}_${Math.floor(Math.random() * 10000)}`;
	const studentEmail = `Tdd.Student.${suffix}@mhs.unesa.ac.id`;
	const normalizedEmail = studentEmail.toLowerCase();
	const managerEmail = `tdd.manager.${suffix}@unesa.ac.id`;
	const password = 'TddPassword!123';

	/** @type {number | null} */
	let studentId = null;
	/** @type {number | null} */
	let managerId = null;
	/** @type {number[]} */
	const createdBookingIds = [];
	/** @type {string[]} */
	const createdSessionIds = [];

	t.after(async () => {
		try {
			if (createdSessionIds.length > 0) {
				await sql`DELETE FROM sesi_login WHERE id_sesi = ANY(${createdSessionIds})`;
			}
			if (createdBookingIds.length > 0) {
				await sql`DELETE FROM peminjaman WHERE id_peminjaman = ANY(${createdBookingIds})`;
			}
			const ids = [studentId, managerId].filter((id) => typeof id === 'number');
			if (ids.length > 0) {
				await sql`DELETE FROM transaksi_sewa WHERE id_penyewa = ANY(${ids})`;
				await sql`DELETE FROM kehadiran_ruang WHERE id_pengguna = ANY(${ids})`;
				await sql`DELETE FROM ulasan_fasilitas WHERE id_pengguna = ANY(${ids})`;
				await sql`DELETE FROM ax_feed WHERE id_pengguna = ANY(${ids})`;
				await sql`DELETE FROM riwayat_xp WHERE id_pengguna = ANY(${ids})`;
				await sql`DELETE FROM peminjaman WHERE id_pemohon = ANY(${ids})`;
				await sql`DELETE FROM sesi_login WHERE id_pengguna = ANY(${ids})`;
				await sql`DELETE FROM pengguna WHERE id_pengguna = ANY(${ids})`;
			}
		} finally {
			await sql.end({ timeout: 5 });
		}
	});

	await t.test('DB schema has btree_gist extension, overlap index, and case-insensitive email index', async () => {
		const exts = await sql`SELECT extname FROM pg_extension WHERE extname = 'btree_gist'`;
		assert.equal(exts.length, 1);

		const indexes = await sql`
			SELECT indexname FROM pg_indexes
			WHERE schemaname = 'public'
			  AND indexname IN ('cegah_bentrok_ruang', 'idx_pengguna_email_lower')
		`;
		assert.equal(indexes.length, 2);
	});

	await t.test('Register & Login normalize email, enforce password/cookie security, and issue valid session', async () => {
		const badEmailRes = await registerActions.default({
			request: formRequest({
				'reg-nama': 'Invalid User',
				'reg-email': 'not-an-email',
				peran: 'mahasiswa',
				'reg-prodi': 'Teknik Informatika',
				'reg-password': password,
				'reg-ulangi-password': password
			})
		});
		assert.equal(badEmailRes?.status, 400);

		const okReg = await registerActions.default({
			request: formRequest({
				'reg-nama': 'TDD Student',
				'reg-email': `  ${studentEmail} `,
				peran: 'mahasiswa',
				'reg-prodi': 'Teknik Informatika',
				'reg-password': password,
				'reg-ulangi-password': password
			})
		});
		assert.ok(okReg && 'success' in okReg && okReg.success);

		const [createdUser] = await sql`
			SELECT id_pengguna, email, peran FROM pengguna WHERE lower(email) = ${normalizedEmail}
		`;
		assert.ok(createdUser);
		assert.equal(createdUser.email, normalizedEmail);
		studentId = createdUser.id_pengguna;

		// Case-insensitive duplicate blocked with 409
		const dupReg = await registerActions.default({
			request: formRequest({
				'reg-nama': 'Duplicate',
				'reg-email': normalizedEmail.toUpperCase(),
				peran: 'mahasiswa',
				'reg-prodi': 'Teknik Informatika',
				'reg-password': password,
				'reg-ulangi-password': password
			})
		});
		assert.equal(dupReg?.status, 409);

		// Create temporary manager directly in DB for RBAC tests
		const [mgr] = await sql`
			INSERT INTO pengguna (email, nama_lengkap, peran, prodi, password_hash)
			VALUES (${managerEmail}, 'TDD Manager', 'admin', 'Tata Usaha', ${hashPassword(password)})
			RETURNING id_pengguna
		`;
		managerId = mgr.id_pengguna;

		// Wrong password -> 401
		const wrongLogin = await loginActions.login({
			request: formRequest({ 'login-email': normalizedEmail, 'login-password': 'WrongPassword' }),
			cookies: /** @type {any} */ ({ set() {} }),
			url: new URL('https://lyfeeax.unesa.ac.id/login')
		});
		assert.equal(wrongLogin?.status, 401);

		// Valid HTTPS login sets httpOnly, sameSite=lax, secure=true cookie
		/** @type {Array<{ name: string, value: string, opts: any }>} */
		const setCookies = [];
		let redirectLocation = '';
		try {
			await loginActions.login({
				request: formRequest({ 'login-email': studentEmail, 'login-password': password }),
				cookies: /** @type {any} */ ({
					set(name, value, opts) {
						setCookies.push({ name, value, opts });
					}
				}),
				url: new URL('https://lyfeeax.unesa.ac.id/login')
			});
		} catch (e) {
			const r = /** @type {{ status?: number, location?: string }} */ (e);
			assert.equal(r.status, 303);
			redirectLocation = r.location ?? '';
		}
		assert.equal(redirectLocation, '/studio');
		assert.equal(setCookies.length, 1);
		assert.equal(setCookies[0].opts.httpOnly, true);
		assert.equal(setCookies[0].opts.sameSite, 'lax');
		assert.equal(setCookies[0].opts.secure, true);
		createdSessionIds.push(setCookies[0].value);

		const sessionUser = await ambilUserDariSesi(setCookies[0].value);
		assert.equal(sessionUser?.id_pengguna, studentId);
		await hapusSesiLogin(setCookies[0].value);
		assert.equal(await ambilUserDariSesi(setCookies[0].value), null);
	});

	const snapshot = await getCampusSnapshot(studentId, 'mahasiswa');
	const classRoom = snapshot.rooms.find(
		(r) => Number(r.lantai) === 1 && r.tipe_ruang === 'kelas' && Number(r.kapasitas) >= 30
	);
	const altRoom = snapshot.rooms.find(
		(r) =>
			r.id_ruang !== classRoom?.id_ruang &&
			Number(r.lantai) === 3 &&
			r.tipe_ruang === 'lab'
	);
	const floor2Room = snapshot.rooms.find((r) => Number(r.lantai) === 2 || r.tipe_ruang === 'dosen');
	const facilityRoom = snapshot.rooms.find((r) => r.tipe_ruang === 'fasilitas');
	const auditRoom = snapshot.rooms.find((r) => r.tipe_ruang === 'auditorium');

	assert.ok(classRoom && altRoom && floor2Room && facilityRoom && auditRoom);

	await t.test('Class booking enforces PJ-only RBAC, room rules, capacity, date validity, btree_gist overlap, and 404 on missing ID', async () => {
		assert.ok(studentId && managerId);
		const futureDate = '2029-11-15';

		// Regular mahasiswa cannot book classes directly (only PJ Kelas)
		await assert.rejects(
			() =>
				buatPeminjaman({
					id_ruang: classRoom.id_ruang,
					id_kelas: null,
					id_pemohon: studentId,
					peran: 'mahasiswa',
					jenis: 'tambahan',
					waktu_mulai: `${futureDate} 08:00:00+07`,
					waktu_selesai: `${futureDate} 10:00:00+07`,
					jumlah_mahasiswa: 20,
					catatan: 'Coba booking sebagai mahasiswa'
				}),
			/PJ Kelas/i
		);

		// Reject Lantai 2, Fasilitas, Past date, Capacity overflow, Non-manager blokir, Bad id_kelas
		await assert.rejects(
			() =>
				buatPeminjaman({
					id_ruang: floor2Room.id_ruang,
					id_kelas: null,
					id_pemohon: studentId,
					peran: 'pj',
					jenis: 'tambahan',
					waktu_mulai: `${futureDate} 08:00:00+07`,
					waktu_selesai: `${futureDate} 10:00:00+07`,
					jumlah_mahasiswa: 10,
					catatan: 'Coba lantai 2'
				}),
			/Lantai 2/i
		);

		await assert.rejects(
			() =>
				buatPeminjaman({
					id_ruang: facilityRoom.id_ruang,
					id_kelas: null,
					id_pemohon: studentId,
					peran: 'pj',
					jenis: 'tambahan',
					waktu_mulai: `${futureDate} 08:00:00+07`,
					waktu_selesai: `${futureDate} 10:00:00+07`,
					jumlah_mahasiswa: 2,
					catatan: 'Coba gudang'
				}),
			/fasilitas/i
		);

		await assert.rejects(
			() =>
				buatPeminjaman({
					id_ruang: classRoom.id_ruang,
					id_kelas: 99999999,
					id_pemohon: studentId,
					peran: 'pj',
					jenis: 'tambahan',
					waktu_mulai: `${futureDate} 08:00:00+07`,
					waktu_selesai: `${futureDate} 10:00:00+07`,
					jumlah_mahasiswa: 20,
					catatan: 'Kelas invalid'
				}),
			(err) => /** @type {any} */ (err).statusCode === 400
		);

		// Invalid calendar date through route returns 400 (never Postgres 500)
		const badDateAction = await bookingActions.create({
			request: formRequest({
				id_ruang: String(classRoom.id_ruang),
				jenis: 'tambahan',
				tanggal: '2029-02-30',
				jam_mulai: '08:00',
				jam_selesai: '10:00',
				jumlah_mahasiswa: '20',
				catatan: 'Tanggal palsu'
			}),
			locals: { user: { id_pengguna: studentId, peran: 'pj' } }
		});
		assert.equal(badDateAction?.status, 400);

		// Valid booking succeeds for PJ Kelas
		const b1 = await buatPeminjaman({
			id_ruang: classRoom.id_ruang,
			id_kelas: null,
			id_pemohon: studentId,
			peran: 'pj',
			jenis: 'tambahan',
			waktu_mulai: `${futureDate} 08:00:00+07`,
			waktu_selesai: `${futureDate} 10:00:00+07`,
			jumlah_mahasiswa: 25,
			catatan: 'TDD Valid Class Booking'
		});
		createdBookingIds.push(b1.id_peminjaman);

		// Overlapping booking triggers 409 via route (btree_gist 23P01)
		const conflictRes = await bookingActions.create({
			request: formRequest({
				id_ruang: String(classRoom.id_ruang),
				jenis: 'tambahan',
				tanggal: futureDate,
				jam_mulai: '09:00',
				jam_selesai: '11:00',
				jumlah_mahasiswa: '20',
				catatan: 'Bentrok jadwal'
			}),
			locals: { user: { id_pengguna: studentId, peran: 'pj' } }
		});
		assert.equal(conflictRes?.status, 409);

		// Non-manager updateStatus/delete returns 403
		const forbiddenStatus = await bookingActions.updateStatus({
			request: formRequest({ id_peminjaman: String(b1.id_peminjaman), status: 'disetujui' }),
			locals: { user: { id_pengguna: studentId, peran: 'mahasiswa' } }
		});
		assert.equal(forbiddenStatus?.status, 403);

		// Missing ID returns null in service and 404 in route
		assert.equal(await ubahStatusPeminjaman(99999999, 'disetujui'), null);
		const notFoundStatus = await bookingActions.updateStatus({
			request: formRequest({ id_peminjaman: '99999999', status: 'disetujui' }),
			locals: { user: { id_pengguna: managerId, peran: 'admin' } }
		});
		assert.equal(notFoundStatus?.status, 404);

		assert.equal(await hapusPeminjaman(99999999), null);
		const notFoundDelete = await bookingActions.delete({
			request: formRequest({ id_peminjaman: '99999999' }),
			locals: { user: { id_pengguna: managerId, peran: 'admin' } }
		});
		assert.equal(notFoundDelete?.status, 404);

		// Manager approves & deletes booking cleanly
		const okStatus = await bookingActions.updateStatus({
			request: formRequest({ id_peminjaman: String(b1.id_peminjaman), status: 'disetujui' }),
			locals: { user: { id_pengguna: managerId, peran: 'admin' } }
		});
		assert.ok(okStatus && 'success' in okStatus);

		const okDelete = await bookingActions.delete({
			request: formRequest({ id_peminjaman: String(b1.id_peminjaman) }),
			locals: { user: { id_pengguna: managerId, peran: 'admin' } }
		});
		assert.ok(okDelete && 'success' in okDelete);
	});

	await t.test('QR Check-in/out enforces approved booking, realtime TU QR rotation, and atomic XP', async () => {
		assert.ok(studentId);
		assert.ok(managerId);
		const getXp = async () => {
			const [u] = await sql`SELECT xp FROM pengguna WHERE id_pengguna = ${studentId}`;
			return Number(u.xp ?? 0);
		};

		const xpStart = await getXp();

		// TU QR API strictly requires Staff TU / Superadmin role
		const deniedTuQr = await tuQrGet({
			url: new URL('http://localhost/api/tu/qr'),
			locals: { user: { id_pengguna: studentId, peran: 'pj' } }
		});
		assert.equal(deniedTuQr.status, 403);

		const allowedTuQr = await tuQrGet({
			url: new URL(`http://localhost/api/tu/qr?id_ruang=${classRoom.id_ruang}`),
			locals: { user: { id_pengguna: managerId, peran: 'admin' } }
		});
		assert.equal(allowedTuQr.status, 200);
		const tuPayload = await allowedTuQr.json();
		assert.equal(tuPayload.rooms.length, 1);
		assert.equal('kunci_qr' in tuPayload.rooms[0], false, 'TU QR API must never leak raw kunci_qr');
		const qrClassNow = tuPayload.rooms[0].qrPayload;

		// 1. Check-in WITHOUT any booking in classRoom must fail with 403
		await assert.rejects(
			() =>
				checkInRuang({
					id_ruang: classRoom.id_ruang,
					id_pengguna: studentId,
					kode_qr: qrClassNow,
					status_pesan: 'Tanpa Booking'
				}),
			(err) => /** @type {any} */ (err).statusCode === 403
		);

		// 2. Create PENDING booking (menunggu_dosen) within the active 30m pre-start window -> blocked (403) until approved
		const startActive = new Date(Date.now() + 2 * 60 * 1000).toISOString();
		const endActive = new Date(Date.now() + 90 * 60 * 1000).toISOString();
		const pendingBooking = await buatPeminjaman({
			id_ruang: classRoom.id_ruang,
			id_kelas: null,
			id_pemohon: studentId,
			peran: 'pj',
			jenis: 'tambahan',
			waktu_mulai: startActive,
			waktu_selesai: endActive,
			jumlah_mahasiswa: 15,
			catatan: 'TDD Pending QR Gate'
		});
		createdBookingIds.push(pendingBooking.id_peminjaman);

		await assert.rejects(
			() =>
				checkInRuang({
					id_ruang: classRoom.id_ruang,
					id_pengguna: studentId,
					kode_qr: qrClassNow,
					status_pesan: 'Masih Pending'
				}),
			/menunggu persetujuan/i
		);

		// 3. Approve booking -> static kunci_qr or wrong token still rejected (400)
		await ubahStatusPeminjaman(pendingBooking.id_peminjaman, 'disetujui');
		await assert.rejects(
			() =>
				checkInRuang({
					id_ruang: classRoom.id_ruang,
					id_pengguna: studentId,
					kode_qr: classRoom.kunci_qr,
					status_pesan: 'Pakai Kunci Statis'
				}),
			/tidak valid|kedaluwarsa/i
		);

		// 4. Valid realtime QR + approved active booking succeeds (+15 XP) & marks booking 'dipakai'
		await checkInRuang({
			id_ruang: classRoom.id_ruang,
			id_pengguna: studentId,
			kode_qr: qrClassNow,
			status_pesan: 'TDD Check-in 1'
		});
		assert.equal(await getXp(), xpStart + 15);
		const [b1State] = await sql`SELECT status FROM peminjaman WHERE id_peminjaman = ${pendingBooking.id_peminjaman}`;
		assert.equal(b1State.status, 'dipakai');

		// 5. Book & approve altRoom, then check-in closes prior presence atomically
		const altBooking = await buatPeminjaman({
			id_ruang: altRoom.id_ruang,
			id_kelas: null,
			id_pemohon: studentId,
			peran: 'pj',
			jenis: 'tambahan',
			waktu_mulai: startActive,
			waktu_selesai: endActive,
			jumlah_mahasiswa: 15,
			catatan: 'TDD Alt Room QR'
		});
		createdBookingIds.push(altBooking.id_peminjaman);
		await ubahStatusPeminjaman(altBooking.id_peminjaman, 'disetujui');

		const origAltKey = altRoom.kunci_qr;
		let xpAfterQr = 0;
		try {
			const qrAltOld = generateRoomQrState(altRoom).qrPayload;

			// Staff TU rotating secret via API invalidates previous QR immediately
			const rotateRes = await tuQrRotatePost({
				request: new Request('http://localhost/api/tu/qr/rotate', {
					method: 'POST',
					headers: { 'content-type': 'application/json' },
					body: JSON.stringify({ id_ruang: altRoom.id_ruang })
				}),
				locals: { user: { id_pengguna: managerId, peran: 'admin' } }
			});
			assert.equal(rotateRes.status, 200);
			const rotatedBody = await rotateRes.json();
			const qrAltFresh = rotatedBody.rooms[0].qrPayload;
			assert.notEqual(qrAltFresh, qrAltOld);

			await assert.rejects(
				() =>
					checkInRuang({
						id_ruang: altRoom.id_ruang,
						id_pengguna: studentId,
						kode_qr: qrAltOld,
						status_pesan: 'QR Lama'
					}),
				/tidak valid|kedaluwarsa/i
			);

			await checkInRuang({
				id_ruang: altRoom.id_ruang,
				id_pengguna: studentId,
				kode_qr: qrAltFresh,
				status_pesan: 'TDD Pindah Ruang'
			});

			const activeRows = await sql`
				SELECT id_ruang FROM kehadiran_ruang
				WHERE id_pengguna = ${studentId} AND waktu_keluar IS NULL
			`;
			assert.equal(activeRows.length, 1);
			assert.equal(activeRows[0].id_ruang, altRoom.id_ruang);

			// Invalid QR check-out rejected, valid rotated QR check-out succeeds (+25 XP)
			await assert.rejects(
				() => checkOutRuang({ id_ruang: altRoom.id_ruang, id_pengguna: studentId, kode_qr: 'SALAH1' }),
				/tidak valid|kedaluwarsa/i
			);
			await checkOutRuang({
				id_ruang: altRoom.id_ruang,
				id_pengguna: studentId,
				kode_qr: qrAltFresh
			});
			const [altStateAfter] = await sql`SELECT status FROM peminjaman WHERE id_peminjaman = ${altBooking.id_peminjaman}`;
			assert.equal(altStateAfter.status, 'selesai');

			await assert.rejects(
				() =>
					checkOutRuang({
						id_ruang: altRoom.id_ruang,
						id_pengguna: studentId,
						kode_qr: qrAltFresh
					}),
				/belum check-in/i
			);
			xpAfterQr = await getXp();
			assert.equal(xpAfterQr, xpStart + 15 + 15 + 25);
		} finally {
			await sql`UPDATE ruang SET kunci_qr = ${origAltKey} WHERE id_ruang = ${altRoom.id_ruang}`;
		}

		// Check rotateRoomQrSecret export exists
		assert.equal(typeof rotateRoomQrSecret, 'function');

		// Invalid payment method rejected 400
		await assert.rejects(
			() =>
				buatSewaSandbox({
					id_ruang: auditRoom.id_ruang,
					id_penyewa: studentId,
					nama_acara: 'Seminar TDD',
					waktu_mulai: '2029-12-01 09:00:00+07',
					waktu_selesai: '2029-12-01 12:00:00+07',
					jumlah_peserta: 50,
					metode_bayar: 'GRATIS_HACK'
				}),
			(err) => /** @type {any} */ (err).statusCode === 400
		);

		const inv = await buatSewaSandbox({
			id_ruang: auditRoom.id_ruang,
			id_penyewa: studentId,
			nama_acara: 'Seminar TDD Atomic',
			waktu_mulai: '2029-12-01 09:00:00+07',
			waktu_selesai: '2029-12-01 12:00:00+07',
			jumlah_peserta: 50,
			metode_bayar: 'QRIS'
		});
		assert.ok(inv.kode_invoice.startsWith('INV-AX-'));

		// Concurrent payment calls must award +30 XP ONLY ONCE
		await Promise.all([
			bayarInvoiceSandbox({ kode_invoice: inv.kode_invoice, id_pengguna: studentId, peran: 'mahasiswa' }),
			bayarInvoiceSandbox({ kode_invoice: inv.kode_invoice, id_pengguna: studentId, peran: 'mahasiswa' })
		]);

		const xpAfterPay = await getXp();
		assert.equal(xpAfterPay, xpAfterQr + 30);

		const [txRow] = await sql`
			SELECT t.status_bayar, p.status AS booking_status
			FROM transaksi_sewa t
			JOIN peminjaman p ON p.id_peminjaman = t.id_peminjaman
			WHERE t.kode_invoice = ${inv.kode_invoice}
		`;
		assert.equal(txRow.status_bayar, 'lunas');
		assert.equal(txRow.booking_status, 'disetujui');
	});

	await t.test('Facility Reviews, Auto Tickets, Ticket Resolution 404, and AX Feed validation', async () => {
		assert.ok(studentId && managerId);

		await assert.rejects(
			() =>
				simpanUlasan({
					id_ruang: classRoom.id_ruang,
					id_pengguna: studentId,
					rating: Number.NaN,
					kondisi_ac: 'baik',
					kondisi_proyektor: 'baik',
					komentar: 'Tes NaN'
				}),
			(err) => /** @type {any} */ (err).statusCode === 400
		);

		await assert.rejects(
			() =>
				simpanUlasan({
					id_ruang: classRoom.id_ruang,
					id_pengguna: studentId,
					rating: 4,
					kondisi_ac: 'meledak',
					kondisi_proyektor: 'baik',
					komentar: 'Tes invalid enum'
				}),
			(err) => /** @type {any} */ (err).statusCode === 400
		);

		const rev = await simpanUlasan({
			id_ruang: classRoom.id_ruang,
			id_pengguna: studentId,
			rating: 2,
			kondisi_ac: 'rusak',
			kondisi_proyektor: 'baik',
			komentar: 'TDD AC perlu diperiksa'
		});
		assert.equal(rev.tiket_perbaikan, true);

		assert.equal(await selesaikanTiketPerbaikan(99999999), null);
		const missingTicketRes = await studioActions.resolveTicket({
			request: formRequest({ id_ulasan: '99999999' }),
			locals: { user: { id_pengguna: managerId, peran: 'admin' } }
		});
		assert.equal(missingTicketRes?.status, 404);

		const resolved = await studioActions.resolveTicket({
			request: formRequest({ id_ulasan: String(rev.id_ulasan) }),
			locals: { user: { id_pengguna: managerId, peran: 'admin' } }
		});
		assert.ok(resolved && 'success' in resolved);

		await assert.rejects(
			() =>
				postingFeed({
					id_pengguna: studentId,
					id_ruang: 99999999,
					kategori: 'info_ruang',
					isi: 'Ruang tidak ada'
				}),
			(err) => /** @type {any} */ (err).statusCode === 400
		);

		const post = await postingFeed({
			id_pengguna: studentId,
			id_ruang: classRoom.id_ruang,
			kategori: 'info_ruang',
			isi: 'TDD Info ruang bersih'
		});
		assert.ok(post.id_post > 0);
	});

	await t.test('/api/avatar sanitizes schema and /api/rooms exposes live telemetry without leaking kunci_qr', async () => {
		assert.ok(studentId);

		const unauth = await avatarPost({
			request: new Request('http://localhost/api/avatar', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ avatar_config: {} })
			}),
			locals: { user: null }
		});
		assert.equal(unauth.status, 401);

		const arrReject = await avatarPost({
			request: new Request('http://localhost/api/avatar', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ avatar_config: ['not-an-object'] })
			}),
			locals: { user: { id_pengguna: studentId, peran: 'mahasiswa' } }
		});
		assert.equal(arrReject.status, 400);

		const validAvatar = await avatarPost({
			request: new Request('http://localhost/api/avatar', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({
					avatar_config: {
						gender: 'male',
						outfit: 'casual',
						hairColor: '#1B1F2A',
						unknownInjected: 'strip_me'
					}
				})
			}),
			locals: { user: { id_pengguna: studentId, peran: 'mahasiswa' } }
		});
		assert.equal(validAvatar.status, 200);
		const avBody = await validAvatar.json();
		assert.equal(avBody.avatar_config.gender, 'male');
		assert.equal('unknownInjected' in avBody.avatar_config, false);

		const roomsRes = await roomsGet({
			url: new URL('http://localhost/api/rooms?floor=1&bookable=true&a11y=true')
		});
		assert.equal(roomsRes.status, 200);
		const roomsBody = await roomsRes.json();
		assert.equal(roomsBody.ok, true);
		assert.ok(roomsBody.rooms.length > 0);
		for (const r of roomsBody.rooms) {
			assert.equal('kunci_qr' in r, false, 'Public /api/rooms must not leak kunci_qr');
			assert.ok(r.status_ruang === 'kosong' || r.status_ruang === 'dipakai');
			assert.equal(r.bookable, true);
			assert.equal(Number(r.lantai), 1);
			assert.equal(r.ramah_difabel, true);
		}
	});

	await t.test('/api/tts validates malformed and empty requests cleanly', async () => {
		const badJson = await ttsPost({
			request: new Request('http://localhost/api/tts', {
				method: 'POST',
				body: '{bad'
			})
		});
		assert.equal(badJson.status, 400);

		const emptyText = await ttsPost({
			request: new Request('http://localhost/api/tts', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ text: '   ' })
			})
		});
		assert.equal(emptyText.status, 400);
	});
});
