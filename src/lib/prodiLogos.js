import { normalizeProdi } from './prodi.js';
import unesaLogo from './assets/logos/unesa.webp';
import jtifLogo from './assets/logos/jtif.webp';
import prodiTiLogo from './assets/logos/prodi-ti.webp';
import prodiSiLogo from './assets/logos/prodi-si.webp';
import prodiPtiLogo from './assets/logos/prodi-pti.webp';

export const UNESA_LOGO = unesaLogo;
export const JTIF_LOGO = jtifLogo;

/** @type {Record<string, string>} */
export const PRODI_LOGOS = {
	'Teknik Informatika': prodiTiLogo,
	'Sistem Informasi': prodiSiLogo,
	'Pendidikan Teknologi Informasi': prodiPtiLogo
};

/**
 * Resolve the official HMP / Prodi crest for any canonical or legacy prodi string.
 * @param {string | null | undefined} prodi
 * @returns {string | null}
 */
export function getProdiLogo(prodi) {
	const canonical = normalizeProdi(prodi);
	return canonical ? PRODI_LOGOS[canonical] ?? null : null;
}
