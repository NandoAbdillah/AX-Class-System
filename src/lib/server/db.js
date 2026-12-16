import postgres from 'postgres';

const nodeProcess = /** @type {{ env?: Record<string, string | undefined>, loadEnvFile?: () => void } | undefined} */ (
	/** @type {any} */ (globalThis).process
);

if (!nodeProcess?.env?.DATABASE_URL) {
	try {
		nodeProcess?.loadEnvFile?.();
	} catch {
		// Abaikan jika .env tidak ada (misalnya saat env diatur di server hosting).
	}
}

const databaseUrl = nodeProcess?.env?.DATABASE_URL;

if (!databaseUrl) {
	throw new Error('DATABASE_URL belum diatur di file .env');
}

export const sql = postgres(databaseUrl, {
	ssl: 'require',
	max: 10,
	idle_timeout: 20,
	connect_timeout: 15
});
