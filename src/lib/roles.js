export const ALL_ROLES = ['mahasiswa', 'pj', 'dosen', 'admin', 'superadmin'];

/** @type {Record<string, string>} */
export const ROLE_LABELS = {
	mahasiswa: 'Mahasiswa',
	pj: 'PJ Kelas',
	dosen: 'Dosen',
	admin: 'Staff TU',
	superadmin: 'Superadmin'
};

/** @param {string | null | undefined} peran */
export function roleLabel(peran) {
	if (!peran) return 'Tamu';
	return ROLE_LABELS[peran] ?? peran;
}

/** @param {string | null | undefined} peran */
export function isManagerRole(peran) {
	return peran === 'dosen' || peran === 'admin' || peran === 'superadmin';
}

/** @param {string | null | undefined} peran */
export function isFacilityAdminRole(peran) {
	return peran === 'admin' || peran === 'superadmin';
}

/** @param {string | null | undefined} peran */
export function isSuperadmin(peran) {
	return peran === 'superadmin';
}

/** @param {string | null | undefined} peran */
export function canBookClass(peran) {
	return peran === 'pj';
}

/** @param {string | null | undefined} peran */
export function defaultHomeForRole(peran) {
	return isManagerRole(peran) ? '/dashboard' : '/studio';
}

/** @param {string | null | undefined} peran */
export function dashboardLabelForRole(peran) {
	if (peran === 'superadmin') return 'Panel Superadmin';
	if (peran === 'admin') return 'Panel Staff TU';
	if (peran === 'dosen') return 'Panel Dosen';
	return 'Dashboard';
}
