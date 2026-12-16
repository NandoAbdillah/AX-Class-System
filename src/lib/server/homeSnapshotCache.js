import { getCampusSnapshot } from './lyfeeax.js';

const FRESH_TTL_MS = 20_000;
const STALE_TTL_MS = 300_000;

/** @param {Awaited<ReturnType<typeof getCampusSnapshot>>} raw */
export function slimHomeSnapshot(raw) {
	return {
		rooms: (raw.rooms ?? []).map((/** @type {Record<string, any>} */ r) => ({
			id_ruang: r.id_ruang,
			kode_ruang: r.kode_ruang,
			nama_ruang: r.nama_ruang,
			lantai: r.lantai,
			kapasitas: r.kapasitas,
			fasilitas: r.fasilitas,
			tipe_ruang: r.tipe_ruang,
			ramah_difabel: r.ramah_difabel,
			tarif_sewa: r.tarif_sewa,
			posisi_x: r.posisi_x,
			status_ruang: r.status_ruang,
			avg_rating: r.avg_rating,
			jumlah_ulasan: r.jumlah_ulasan,
			occupants: (r.occupants ?? []).map((/** @type {Record<string, any>} */ o) => ({
				id_kehadiran: o.id_kehadiran,
				id_pengguna: o.id_pengguna,
				nama_lengkap: o.nama_lengkap,
				peran: o.peran,
				status_pesan: o.status_pesan,
				avatar_config: o.avatar_config
			}))
		})),
		topRatedRooms: (raw.topRatedRooms ?? []).slice(0, 6).map((/** @type {Record<string, any>} */ r) => ({
			id_ruang: r.id_ruang,
			kode_ruang: r.kode_ruang,
			nama_ruang: r.nama_ruang,
			lantai: r.lantai,
			kapasitas: r.kapasitas,
			fasilitas: r.fasilitas,
			tipe_ruang: r.tipe_ruang,
			status_ruang: r.status_ruang,
			avg_rating: r.avg_rating,
			jumlah_ulasan: r.jumlah_ulasan
		})),
		todayBookings: (raw.todayBookings ?? []).slice(0, 8).map((/** @type {Record<string, any>} */ b) => ({
			id_peminjaman: b.id_peminjaman,
			kode_ruang: b.kode_ruang,
			waktu_mulai: b.waktu_mulai,
			waktu_selesai: b.waktu_selesai,
			nama_matkul: b.nama_matkul,
			nama_kelas: b.nama_kelas,
			catatan: b.catatan,
			jenis: b.jenis,
			nama_pemohon: b.nama_pemohon,
			status: b.status
		})),
		feed: (raw.feed ?? []).slice(0, 4).map((/** @type {Record<string, any>} */ f) => ({
			id_post: f.id_post,
			nama_lengkap: f.nama_lengkap,
			kategori: f.kategori,
			kode_ruang: f.kode_ruang,
			isi: f.isi,
			avatar_config: f.avatar_config
		})),
		leaderboard: (raw.leaderboard ?? []).slice(0, 5).map((/** @type {Record<string, any>} */ p) => ({
			id_pengguna: p.id_pengguna,
			nama_lengkap: p.nama_lengkap,
			peran: p.peran,
			xp: p.xp,
			avatar_config: p.avatar_config
		})),
		invoices: /** @type {any[]} */ ([]),
		tickets: /** @type {any[]} */ ([]),
		kelas: /** @type {any[]} */ ([])
	};
}

/** @type {{ freshUntil: number; staleUntil: number; payload: ReturnType<typeof slimHomeSnapshot> } | null} */
let publicSnapshotCache = null;
/** @type {Promise<ReturnType<typeof slimHomeSnapshot>> | null} */
let inflightRefresh = null;

async function refreshPublicHomeSnapshot() {
	if (!inflightRefresh) {
		inflightRefresh = getCampusSnapshot(null, null)
			.then((raw) => {
				const slimmed = slimHomeSnapshot(raw);
				const now = Date.now();
				publicSnapshotCache = {
					freshUntil: now + FRESH_TTL_MS,
					staleUntil: now + STALE_TTL_MS,
					payload: slimmed
				};
				return slimmed;
			})
			.finally(() => {
				inflightRefresh = null;
			});
	}
	return inflightRefresh;
}

export async function getPublicHomeSnapshot() {
	const now = Date.now();
	if (publicSnapshotCache) {
		if (publicSnapshotCache.freshUntil > now) {
			return publicSnapshotCache.payload;
		}
		if (publicSnapshotCache.staleUntil > now) {
			void refreshPublicHomeSnapshot().catch(() => {});
			return publicSnapshotCache.payload;
		}
	}
	return refreshPublicHomeSnapshot();
}

export async function warmPublicHomeSnapshot() {
	try {
		await refreshPublicHomeSnapshot();
	} catch {
		// Ignore warm-up failures during offline tooling or pre-DB startup.
	}
}
