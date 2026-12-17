import { json } from '@sveltejs/kit';
import { isFacilityAdminRole } from '#lib/roles.js';
import { getTuRoomQrList, rotateRoomQrSecret } from '#lib/server/lyfeeax.js';
import { parsePositiveInt } from '#lib/server/validators.js';

/** @type {import('./$types').RequestHandler} */
export async function POST({ request, locals }) {
	if (!locals.user || !isFacilityAdminRole(locals.user.peran)) {
		return json(
			{ error: 'Akses ditolak. Hanya Staff TU atau Superadmin yang dapat memutar QR kelas.' },
			{ status: 403 }
		);
	}

	/** @type {{ all?: boolean, id_ruang?: unknown }} */
	let body = {};
	try {
		body = await request.json();
	} catch {
		body = {};
	}

	const rotateAll = Boolean(body?.all);
	const idRuang = rotateAll ? null : parsePositiveInt(body?.id_ruang);
	if (!rotateAll && !idRuang) {
		return json({ error: 'Pilih ruangan atau aktifkan rotasi semua ruangan.' }, { status: 400 });
	}

	try {
		const rotated = await rotateRoomQrSecret(idRuang);
		const payload = await getTuRoomQrList(idRuang);
		return json(
			{
				...payload,
				rotatedCount: rotated.rotatedCount
			},
			{
				headers: {
					'cache-control': 'no-store'
				}
			}
		);
	} catch (err) {
		const status = /** @type {{ statusCode?: number }} */ (err)?.statusCode || 500;
		return json(
			{ error: err instanceof Error ? err.message : 'Gagal memutar kunci QR ruangan.' },
			{ status }
		);
	}
}
