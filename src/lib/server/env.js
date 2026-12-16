let envFileAttempted = false;

/**
 * @returns {{ env?: Record<string, string | undefined>; loadEnvFile?: (path?: string) => void } | undefined}
 */
function getNodeProcess() {
	return /** @type {{ env?: Record<string, string | undefined>; loadEnvFile?: (path?: string) => void } | undefined} */ (
		/** @type {any} */ (globalThis).process
	);
}

function tryLoadLocalEnvFile() {
	if (envFileAttempted) return;
	envFileAttempted = true;
	const proc = getNodeProcess();
	try {
		proc?.loadEnvFile?.();
	} catch {
		// Abaikan jika file .env tidak ada (misalnya saat env diatur di Railway / hosting).
	}
}

/**
 * Mengambil variabel environment dari Railway / host runtime terlebih dahulu,
 * lalu fallback ke file .env lokal jika belum tersedia.
 * @param {string} key
 * @param {string} [fallback]
 */
export function getEnv(key, fallback = '') {
	const proc = getNodeProcess();
	const current = proc?.env?.[key];
	if (typeof current === 'string' && current.trim() !== '') {
		return current.trim();
	}

	tryLoadLocalEnvFile();

	const afterLoad = proc?.env?.[key];
	if (typeof afterLoad === 'string' && afterLoad.trim() !== '') {
		return afterLoad.trim();
	}

	return fallback;
}

/** @returns {string} */
export function getDatabaseUrl() {
	return (
		getEnv('DATABASE_URL') ||
		getEnv('DATABASE_PRIVATE_URL') ||
		getEnv('DATABASE_PUBLIC_URL') ||
		getEnv('POSTGRES_URL')
	);
}
