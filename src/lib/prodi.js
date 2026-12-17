export const OFFICIAL_PRODI = /** @type {const} */ ([
	'Teknik Informatika',
	'Sistem Informasi',
	'Pendidikan Teknologi Informasi'
]);

/** @type {Record<string, string>} */
export const PRODI_SHORT = {
	'Teknik Informatika': 'TI',
	'Sistem Informasi': 'SI',
	'Pendidikan Teknologi Informasi': 'PTI'
};

/**
 * Normalize legacy or abbreviated study program strings to one of the 3 official UNESA prodi.
 * Returns empty string if unrecognized.
 * @param {string | null | undefined} value
 * @returns {string}
 */
export function normalizeProdi(value) {
	const cleaned = String(value ?? '')
		.trim()
		.replace(/^s1\s+/i, '')
		.replace(/\s+/g, ' ')
		.toLowerCase();

	if (!cleaned) return '';
	if (cleaned === 'ti' || cleaned === 'teknik informatika' || cleaned === 's1 ti') {
		return 'Teknik Informatika';
	}
	if (cleaned === 'si' || cleaned === 'sistem informasi' || cleaned === 's1 si') {
		return 'Sistem Informasi';
	}
	if (
		cleaned === 'pti' ||
		cleaned === 'pendidikan teknologi informasi' ||
		cleaned === 's1 pti'
	) {
		return 'Pendidikan Teknologi Informasi';
	}
	return '';
}

/**
 * @param {string | null | undefined} value
 * @returns {boolean}
 */
export function isOfficialProdi(value) {
	return normalizeProdi(value) !== '';
}

/**
 * Deduplicate and normalize an array (or CSV/single value) of prodi strings.
 * @param {unknown} values
 * @returns {string[]}
 */
export function normalizeProdiList(values) {
	const list = Array.isArray(values) ? values : values ? [values] : [];
	/** @type {string[]} */
	const result = [];
	for (const item of list) {
		const normalized = normalizeProdi(String(item ?? ''));
		if (normalized && !result.includes(normalized)) {
			result.push(normalized);
		}
	}
	return result;
}

/**
 * Deduplicate and normalize course codes (`kode_matkul`).
 * @param {unknown} values
 * @returns {string[]}
 */
export function normalizeMatkulList(values) {
	const list = Array.isArray(values) ? values : values ? [values] : [];
	/** @type {string[]} */
	const result = [];
	for (const item of list) {
		const code = String(item ?? '').trim().toUpperCase();
		if (code && !result.includes(code)) {
			result.push(code);
		}
	}
	return result;
}

/**
 * Effective prodi taught by a Dosen. When empty/null (testing default), returns all 3 official prodi.
 * @param {{ prodi_ajar?: unknown } | null | undefined} user
 * @returns {string[]}
 */
export function resolveDosenProdiList(user) {
	const normalized = normalizeProdiList(user?.prodi_ajar);
	return normalized.length > 0 ? normalized : [...OFFICIAL_PRODI];
}

/**
 * Effective specific course codes monitored by a Dosen. Empty array means all courses in their taught prodi.
 * @param {{ matkul_ajar?: unknown } | null | undefined} user
 * @returns {string[]}
 */
export function resolveDosenMatkulList(user) {
	return normalizeMatkulList(user?.matkul_ajar);
}

/**
 * Check whether a Mahasiswa/PJ is allowed to book a given class row (`kelas_matkul`).
 * Requires matching normalized prodi and matching `kelas_asal` when set on the user.
 * @param {{ prodi?: string | null; kelas_asal?: string | null } | null | undefined} user
 * @param {{ prodi?: string | null; nama_kelas?: string | null } | null | undefined} kelasRow
 * @returns {boolean}
 */
export function canStudentBookKelas(user, kelasRow) {
	const userProdi = normalizeProdi(user?.prodi);
	const kelasProdi = normalizeProdi(kelasRow?.prodi);
	if (!userProdi || !kelasProdi || userProdi !== kelasProdi) {
		return false;
	}

	const userKelas = String(user?.kelas_asal ?? '').trim().toLowerCase();
	if (userKelas) {
		const rowKelas = String(kelasRow?.nama_kelas ?? '').trim().toLowerCase();
		return rowKelas !== '' && rowKelas === userKelas;
	}
	return true;
}

/**
 * Check whether a Dosen is allowed to view/approve a booking based on their taught prodi & courses.
 * @param {{ peran?: string | null; prodi_ajar?: unknown; matkul_ajar?: unknown } | null | undefined} dosenUser
 * @param {{ prodi_kelas?: string | null; prodi_pemohon?: string | null; kode_matkul?: string | null } | null | undefined} bookingRow
 * @returns {boolean}
 */
export function canDosenMonitorBooking(dosenUser, bookingRow) {
	if (!dosenUser || dosenUser.peran !== 'dosen') {
		return true;
	}

	const allowedProdi = resolveDosenProdiList(dosenUser);
	const allowedMatkul = resolveDosenMatkulList(dosenUser);

	const bookingProdi = normalizeProdi(bookingRow?.prodi_kelas || bookingRow?.prodi_pemohon);
	const bookingMatkul = String(bookingRow?.kode_matkul ?? '').trim().toUpperCase();

	if (bookingProdi && !allowedProdi.includes(bookingProdi)) {
		return false;
	}
	if (allowedMatkul.length > 0) {
		return bookingMatkul !== '' && allowedMatkul.includes(bookingMatkul);
	}
	return true;
}
