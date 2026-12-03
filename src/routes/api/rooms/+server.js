import { json } from '@sveltejs/kit';
import { getDaftarRuang } from '#lib/server/booking.js';

export async function GET() {
	try {
		const rooms = await getDaftarRuang();
		return json({ ok: true, total: rooms.length, rooms });
	} catch (err) {
		console.error('Gagal mengambil data ruang:', err);
		return json({ ok: false, message: 'Gagal memuat data ruang dari database.' }, { status: 500 });
	}
}
