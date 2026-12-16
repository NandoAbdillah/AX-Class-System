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
				sudah_walkthrough?: boolean;
				walkthrough_pages?: string[];
			} | null;
		}
	}
}

export {};
