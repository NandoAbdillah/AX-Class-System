import { json } from '@sveltejs/kit';
import { getDefaultGeminiClient } from '#lib/server/gemini.js';
import { getCampusSnapshot } from '#lib/server/lyfeeax.js';
import {
	buildSystemInstruction,
	cleanSpokenReply,
	filterAssistantRooms,
	inferInteractiveIntent,
	sanitizeHistory
} from '#lib/server/assistantHelpers.js';

const MAX_QUERY_CHARS = 500;

export async function POST({ request, locals }) {
	try {
		/** @type {Record<string, any> | null} */
		let body = null;
		try {
			body = await request.json();
		} catch {
			return json({ ok: false, reply: 'Format permintaan tidak valid.' }, { status: 400 });
		}

		const query = typeof body?.query === 'string' ? body.query.trim().slice(0, MAX_QUERY_CHARS) : '';
		if (!query) {
			return json({ ok: false, reply: 'Tuliskan pertanyaan ruang yang ingin dicari.' }, { status: 400 });
		}

		const history = sanitizeHistory(body?.history);
		const persona = body?.persona === 'male' ? 'male' : 'female';

		const snapshot = await getCampusSnapshot(
			locals.user?.id_pengguna ?? null,
			locals.user?.peran ?? null
		);
		const rooms = snapshot.rooms;
		const q = query.toLowerCase();

		const { matches, targetFloor, wantA11y, wantAudit, wantTopRated } = filterAssistantRooms(
			rooms,
			query
		);

		const suggestions = matches.slice(0, 3).map((r) => ({
			id_ruang: r.id_ruang,
			kode_ruang: r.kode_ruang,
			nama_ruang: r.nama_ruang,
			lantai: r.lantai,
			kapasitas: r.kapasitas,
			tipe_ruang: r.tipe_ruang,
			avg_rating: Number(r.avg_rating ?? 0),
			jumlah_ulasan: Number(r.jumlah_ulasan ?? 0)
		}));

		const intent = inferInteractiveIntent(q, targetFloor, wantA11y, wantAudit, suggestions);
		const systemInstruction = buildSystemInstruction(rooms, snapshot.todayBookings ?? [], {
			persona,
			user: locals.user ?? null,
			invoices: snapshot.invoices ?? [],
			tickets: snapshot.tickets ?? []
		});

		const aiResult = await getDefaultGeminiClient().generateReply({
			systemInstruction,
			query,
			history
		});

		if (aiResult.ok && aiResult.text) {
			const cleanReply = cleanSpokenReply(aiResult.text);
			if (cleanReply) {
				return json({
					ok: true,
					source: 'gemini',
					reply: cleanReply,
					suggestions,
					emotion: intent.emotion,
					action: intent.action,
					meta: {
						model: aiResult.model,
						keySlot: aiResult.keySlot,
						persona
					}
				});
			}
		}

		let reply = '';
		if (matches.length === 0) {
			const totalOpen = rooms.filter((r) => r.status_ruang === 'kosong').length;
			reply = `Belum ada ruang kosong yang persis cocok dengan filter tersebut. Saat ini ada ${totalOpen} ruang kosong lain di Gedung A10 yang bisa Anda pilih di peta.`;
		} else if (wantTopRated) {
			const top = matches[0];
			const ratingLabel =
				Number(top.jumlah_ulasan ?? 0) > 0
					? `rating ${top.avg_rating}/5 dari ${top.jumlah_ulasan} ulasan`
					: 'fasilitas lengkap dan siap dipakai';
			reply = `Rekomendasi terbaik saat ini adalah ${top.kode_ruang} (${top.nama_ruang}, Lt.${top.lantai}) dengan ${ratingLabel}. Klik kartu ruang di bawah untuk melihat detailnya.`;
		} else {
			const listText = matches
				.slice(0, 3)
				.map((r) => `${r.kode_ruang} (${r.nama_ruang}, Lt.${r.lantai}, ${r.kapasitas} kursi)`)
				.join(', ');
			reply = `Ditemukan ${matches.length} ruang kosong yang sesuai dari database Gedung A10: ${listText}. Klik kartu ruang di bawah untuk membukanya langsung di denah.`;
		}

		return json({
			ok: true,
			source: 'database',
			reply,
			suggestions,
			emotion: intent.emotion,
			action: intent.action
		});
	} catch (err) {
		console.error('Asisten ruang gagal memproses:', err);
		return json(
			{ ok: false, reply: 'Gagal memeriksa ketersediaan ruang dari database.' },
			{ status: 500 }
		);
	}
}
