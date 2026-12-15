import { getCampusSnapshot } from '#lib/server/lyfeeax.js';

export async function load({ locals }) {
	try {
		const snapshot = await getCampusSnapshot(
			locals.user?.id_pengguna ?? null,
			locals.user?.peran ?? null
		);
		return {
			...snapshot,
			dbError: ''
		};
	} catch (err) {
		console.error('Gagal memuat ringkasan kampus LyfeeAX:', err);
		return {
			rooms: [],
			feed: [],
			leaderboard: [],
			topRatedRooms: [],
			todayBookings: [],
			invoices: [],
			tickets: [],
			kelas: [],
			dbError: 'Tidak dapat memuat data ruangan saat ini. Silakan coba beberapa saat lagi.'
		};
	}
}
