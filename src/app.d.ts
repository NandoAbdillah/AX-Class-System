declare global {
	namespace App {
		interface Locals {
			user: {
				id_pengguna: number;
				email: string;
				nama_lengkap: string;
				peran: string;
				prodi: string;
				xp?: number;
				avatar_config?: Record<string, unknown> | null;
			} | null;
		}
	}
}

export {};
