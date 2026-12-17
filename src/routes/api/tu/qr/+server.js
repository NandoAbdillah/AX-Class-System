import { json } from '@sveltejs/kit';
import { isFacilityAdminRole } from '#lib/roles.js';
import { getTuRoomQrList } from '#lib/server/lyfeeax.js';
import { parsePositiveInt } from '#lib/server/validators.js';

/** @type {import('./$types').RequestHandler} */
export async function GET({ url, locals }) {
	if (!locals.user || !isFacilityAdminRole(locals.user.peran)) {
		return json(
			{ error: 'Akses ditolak. Hanya Staff TU atau Superadmin yang dapat melihat QR kelas realtime.' },
			{ status: 403 }
		);
	}

	const rawId = url.searchParams.get('id_ruang');
	const idRuang = rawId ? parsePositiveInt(rawId) : null;
	if (rawId && !idRuang) {
		return json({ error: 'Parameter id_ruang tidak valid.' }, { status: 400 });
	}

	try {
		const payload = await getTuRoomQrList(idRuang);
		return json(payload, {
			headers: {
				'cache-control': 'no-store'
			}
		});
	} catch (err) {
		console.error('GET /api/tu/qr error:', err);
		return json(
			{ error: err instanceof Error ? err.message : 'Gagal memuat QR ruang realtime.' },
			{ status: 500 }
		);
	}
}
