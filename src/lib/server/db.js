import postgres from 'postgres';
import { getDatabaseUrl } from './env.js';

/** @type {import('postgres').Sql<{}> | null} */
let client = null;

/** @returns {import('postgres').Sql<{}>} */
function getClient() {
	if (client) return client;

	const databaseUrl = getDatabaseUrl();
	if (!databaseUrl) {
		throw new Error(
			'DATABASE_URL belum diatur. Pastikan variable DATABASE_URL tersedia di Railway atau file .env lokal.'
		);
	}

	const lower = databaseUrl.toLowerCase();
	const disableSsl =
		lower.includes('localhost') ||
		lower.includes('127.0.0.1') ||
		lower.includes('.railway.internal') ||
		lower.includes('sslmode=disable');

	client = postgres(databaseUrl, {
		ssl: disableSsl ? false : 'require',
		max: 10,
		idle_timeout: 20,
		connect_timeout: 15
	});

	return client;
}

export const sql = /** @type {import('postgres').Sql<{}>} */ (
	/** @type {unknown} */ (
		new Proxy(function () {}, {
			apply(_target, thisArg, args) {
				const instance = getClient();
				return Reflect.apply(instance, thisArg, args);
			},
			get(_target, prop) {
				const instance = getClient();
				const value = Reflect.get(instance, prop, instance);
				return typeof value === 'function' ? value.bind(instance) : value;
			}
		})
	)
);
