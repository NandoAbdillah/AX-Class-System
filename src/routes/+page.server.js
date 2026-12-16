import { getCampusSnapshot } from '#lib/server/lyfeeax.js';

const PUBLIC_CACHE_TTL_MS = 20_000;

/** @type {{ expiresAt: number; payload: Awaited<ReturnType<typeof getCampusSnapshot>> } | null} */
let publicSnapshotCache = null;

export async function load({ locals, setHeaders }) {
	const isGuest = !locals.user;

	try {
		let snapshot;
		if (isGuest && publicSnapshotCache && publicSnapshotCache.expiresAt > Date.now()) {
			snapshot = publicSnapshotCache.payload;
		} else {
			snapshot = await getCampusSnapshot(
				locals.user?.id_pengguna ?? null,
				locals.user?.peran ?? null
			);
			if (isGuest) {
				publicSnapshotCache = {
					expiresAt: Date.now() + PUBLIC_CACHE_TTL_MS,
					payload: snapshot
				};
			}
		}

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
