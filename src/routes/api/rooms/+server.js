import { json } from '@sveltejs/kit';
import { getCampusSnapshot } from '#lib/server/lyfeeax.js';
import { isRoomBookableForClass, parsePositiveInt } from '#lib/server/validators.js';

/**
 * Expose live room availability, accessibility, ratings, and occupancy telemetry
 * synchronized with Studio 3D and AI Assistant without leaking door QR tokens.
 * @param {{ url: URL }} event
 */
export async function GET({ url }) {
	try {
		const snapshot = await getCampusSnapshot(null, null);
		const floorParam = url.searchParams.get('floor');
		const statusParam = url.searchParams.get('status');
		const a11yParam = url.searchParams.get('a11y');
		const tipeParam = url.searchParams.get('tipe');
		const bookableParam = url.searchParams.get('bookable');
		const minCap = parsePositiveInt(url.searchParams.get('minCapacity'));

		let rooms = snapshot.rooms.map((r) => ({
			id_ruang: r.id_ruang,
			gedung: r.gedung,
			kode_ruang: r.kode_ruang,
			nama_ruang: r.nama_ruang,
			lantai: r.lantai,
			kapasitas: r.kapasitas,
			fasilitas: r.fasilitas,
			tipe_ruang: r.tipe_ruang,
			ramah_difabel: Boolean(r.ramah_difabel),
			tarif_sewa: Number(r.tarif_sewa ?? 0),
			posisi_x: r.posisi_x,
			posisi_y: r.posisi_y,
			status_ruang: r.status_ruang,
			bookable: isRoomBookableForClass(r),
			occupant_count: Array.isArray(r.occupants) ? r.occupants.length : 0,
			avg_rating: Number(r.avg_rating ?? 0),
			jumlah_ulasan: Number(r.jumlah_ulasan ?? 0)
		}));

		if (floorParam) {
			const floorNum = parsePositiveInt(floorParam);
			if (floorNum) {
				rooms = rooms.filter((r) => Number(r.lantai) === floorNum);
			}
		}
		if (statusParam === 'kosong' || statusParam === 'dipakai') {
			rooms = rooms.filter((r) => r.status_ruang === statusParam);
		}
		if (a11yParam === 'true' || a11yParam === '1') {
			rooms = rooms.filter((r) => r.ramah_difabel);
		}
		if (tipeParam) {
			rooms = rooms.filter((r) => r.tipe_ruang === tipeParam);
		}
		if (bookableParam === 'true' || bookableParam === '1') {
			rooms = rooms.filter((r) => r.bookable);
		}
		if (minCap) {
			rooms = rooms.filter((r) => Number(r.kapasitas) >= minCap);
		}

		return json({ ok: true, total: rooms.length, rooms });
	} catch (err) {
		console.error('Gagal mengambil data ruang:', err);
		return json({ ok: false, message: 'Gagal memuat data ruang dari database.' }, { status: 500 });
	}
}
