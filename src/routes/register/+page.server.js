import { fail } from '@sveltejs/kit';
import { OFFICIAL_PRODI, normalizeProdi, normalizeProdiList } from '#lib/prodi.js';
import { hashPassword } from '#lib/server/auth.js';
import { buatPengguna, getKatalogKelasDanMatkul } from '#lib/server/booking.js';
import { isGoogleAuthConfigured } from '#lib/server/googleAuth.js';
import { isValidEmail, normalizeEmail } from '#lib/server/validators.js';

export async function load() {
	try {
		const { kelasOptions } = await getKatalogKelasDanMatkul();
		return {
			googleEnabled: isGoogleAuthConfigured(),
			kelasOptions
		};
	} catch {
		return {
			googleEnabled: isGoogleAuthConfigured(),
			kelasOptions: []
		};
	}
}

export const actions = {
	default: async ({ request }) => {
		const formData = await request.formData();
		const nama_lengkap = String(formData.get('reg-nama') ?? '').trim().slice(0, 120);
		const email = normalizeEmail(formData.get('reg-email'));
		const peran = String(formData.get('peran') ?? 'mahasiswa').trim();
		const rawProdi = String(formData.get('reg-prodi') ?? '').trim();
		const rawKelasAsal = String(formData.get('reg-kelas-asal') ?? '').trim().slice(0, 40);
		const rawProdiAjar = formData.getAll('reg-prodi-ajar');
		const password = String(formData.get('reg-password') ?? '');
		const ulangi_password = String(formData.get('reg-ulangi-password') ?? '');

		const peranValid = ['mahasiswa', 'pj', 'dosen', 'admin'];
		if (!nama_lengkap || !isValidEmail(email) || !peranValid.includes(peran)) {
			return fail(400, { error: 'Lengkapi seluruh data pendaftaran dengan email kampus yang valid.' });
		}

		let prodi = normalizeProdi(rawProdi);
		/** @type {string | null} */
		let kelas_asal = null;
		/** @type {string[] | null} */
		let prodi_ajar = null;

		if (peran === 'dosen') {
			const parsedList = normalizeProdiList(rawProdiAjar);
			prodi_ajar = parsedList.length > 0 ? parsedList : [...OFFICIAL_PRODI];
			prodi = prodi_ajar[0];
		} else {
			if (!prodi) {
				return fail(400, {
					error: 'Pilih salah satu dari 3 program studi resmi: Teknik Informatika, Sistem Informasi, atau Pendidikan Teknologi Informasi.'
				});
			}
			if (peran === 'mahasiswa' || peran === 'pj') {
				if (!rawKelasAsal) {
					return fail(400, { error: `Pilih kelas Anda pada program studi ${prodi}.` });
				}
				const { kelasOptions } = await getKatalogKelasDanMatkul();
				const matchedKelas = kelasOptions.find(
					(k) =>
						normalizeProdi(k.prodi) === prodi &&
						k.nama_kelas.toLowerCase() === rawKelasAsal.toLowerCase()
				);
				if (!matchedKelas) {
					return fail(400, {
						error: `Kelas ${rawKelasAsal} tidak terdaftar pada prodi ${prodi}.`
					});
				}
				kelas_asal = matchedKelas.nama_kelas;
			}
		}

		const inviteSecret = process.env.MANAGER_INVITE_CODE?.trim();
		if (inviteSecret && (peran === 'dosen' || peran === 'admin')) {
			const kodePengelola = String(formData.get('kode_pengelola') ?? '').trim();
			if (kodePengelola !== inviteSecret) {
				return fail(403, { error: 'Kode otorisasi pengelola tidak sesuai.' });
			}
		}

		if (password.length < 6 || password.length > 128) {
			return fail(400, { error: 'Password harus terdiri dari 6 sampai 128 karakter.' });
		}

		if (password !== ulangi_password) {
			return fail(400, { error: 'Konfirmasi password tidak sama.' });
		}

		try {
			const password_hash = hashPassword(password);
			const user = await buatPengguna({
				email,
				nama_lengkap,
				peran,
				prodi,
				kelas_asal,
				prodi_ajar,
				matkul_ajar: null,
				password_hash
			});

			return {
				success: `Akun ${user.nama_lengkap} (${user.email}) berhasil dibuat. Silakan masuk di halaman Login.`
			};
		} catch (err) {
			const pgErr = /** @type {{ code?: string }} */ (err);
			if (pgErr?.code === '23505') {
				return fail(409, { error: 'Email tersebut sudah terdaftar.' });
			}
			if (pgErr?.code === '42703') {
				return fail(500, {
					error: 'Skema akun belum lengkap. Hubungi pengelola sistem.'
				});
			}

			console.error('Gagal mendaftar akun:', err);
			return fail(500, { error: 'Gagal menyimpan akun saat ini. Silakan coba lagi.' });
		}
	}
};
