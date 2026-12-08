import { json } from '@sveltejs/kit';
import { getCampusSnapshot } from '#lib/server/lyfeeax.js';

export async function POST({ request, locals }) {
	try {
		const body = await request.json();
		const query = String(body?.query ?? '').trim();
		if (!query) {
			return json({ ok: false, reply: 'Tuliskan pertanyaan ruang yang ingin dicari.' }, { status: 400 });
		}

		const snapshot = await getCampusSnapshot(
			locals.user?.id_pengguna ?? null,
			locals.user?.peran ?? null
		);
		const rooms = snapshot.rooms;
		const q = query.toLowerCase();

		const floorMatch = q.match(/lantai\s*([1-4])/);
		const targetFloor = floorMatch ? Number(floorMatch[1]) : null;
		const wantA11y = q.includes('kursi roda') || q.includes('difabel') || q.includes('akses') || q.includes('inklusi');
		const wantAudit = q.includes('auditorium') || q.includes('seminar') || q.includes('acara') || q.includes('sewa');
		const wantLab = q.includes('lab') || q.includes('komputer') || q.includes('pc');
		const capMatch = q.match(/(\d+)\s*(orang|mhs|mahasiswa|kursi)/);
		const minCap = capMatch ? Number(capMatch[1]) : 0;

		let matches = rooms.filter((r) => r.status_ruang === 'kosong');
		if (targetFloor) matches = matches.filter((r) => Number(r.lantai) === targetFloor);
		if (wantA11y) matches = matches.filter((r) => r.ramah_difabel);
		if (wantAudit) matches = matches.filter((r) => r.tipe_ruang === 'auditorium' || r.tarif_sewa > 0);
		if (wantLab) matches = matches.filter((r) => r.tipe_ruang === 'lab');
		if (minCap > 0) matches = matches.filter((r) => r.kapasitas >= minCap);

		const geminiKey = /** @type {string | undefined} */ (
			(/** @type {any} */ (globalThis).process)?.env?.GEMINI_API_KEY
		);
		if (geminiKey) {
			const contextLines = rooms
				.map(
					(r) =>
						`${r.kode_ruang} (${r.nama_ruang}, Lantai ${r.lantai}, kapasitas ${r.kapasitas}, status: ${r.status_ruang}, difabel: ${r.ramah_difabel ? 'ya' : 'tidak'}, sewa: Rp${r.tarif_sewa})`
				)
				.join('\n');

			const res = await fetch(
				`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${geminiKey}`,
				{
					method: 'POST',
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify({
						contents: [
							{
								parts: [
									{
										text: `Kamu adalah Asisten Ruang LyfeeAX Gedung A10 UNESA. Jawab singkat (maksimal 3 kalimat Bahasa Indonesia, tanpa karakter em dash) berdasarkan data realtime berikut:\n${contextLines}\n\nPertanyaan: ${query}`
									}
								]
							}
						]
					})
				}
			);
			if (res.ok) {
				const data = await res.json();
				const aiText = data?.candidates?.[0]?.content?.parts?.[0]?.text?.replace(/\u2014/g, ', ');
				if (aiText) {
					return json({
						ok: true,
						source: 'gemini',
						reply: aiText.trim(),
						suggestions: matches.slice(0, 3).map((r) => ({
							id_ruang: r.id_ruang,
							kode_ruang: r.kode_ruang,
							nama_ruang: r.nama_ruang,
							lantai: r.lantai,
							kapasitas: r.kapasitas,
							tipe_ruang: r.tipe_ruang
						}))
					});
				}
			}
		}

		let reply = '';
		if (matches.length === 0) {
			const totalOpen = rooms.filter((r) => r.status_ruang === 'kosong').length;
			reply = `Belum ada ruang kosong yang persis cocok dengan filter tersebut. Saat ini ada ${totalOpen} ruang kosong lain di Gedung A10 yang bisa Anda pilih di peta.`;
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
			suggestions: matches.slice(0, 3).map((r) => ({
				id_ruang: r.id_ruang,
				kode_ruang: r.kode_ruang,
				nama_ruang: r.nama_ruang,
				lantai: r.lantai,
				kapasitas: r.kapasitas,
				tipe_ruang: r.tipe_ruang
			}))
		});
	} catch (err) {
		console.error('Asisten ruang gagal memproses:', err);
		return json(
			{ ok: false, reply: 'Gagal memeriksa ketersediaan ruang dari database.' },
			{ status: 500 }
		);
	}
}
