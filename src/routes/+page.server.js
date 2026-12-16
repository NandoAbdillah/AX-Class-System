import { getCampusSnapshot } from '#lib/server/lyfeeax.js';
import { getPublicHomeSnapshot, slimHomeSnapshot } from '#lib/server/homeSnapshotCache.js';

export async function load({ locals, setHeaders }) {
	const isGuest = !locals.user;

	try {
		const snapshot = isGuest
			? await getPublicHomeSnapshot()
			: slimHomeSnapshot(
					await getCampusSnapshot(locals.user?.id_pengguna ?? null, locals.user?.peran ?? null)
				);

		if (isGuest) {
			setHeaders({
				'cache-control': 'public, max-age=15, stale-while-revalidate=60'
			});
		}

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
