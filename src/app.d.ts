declare global {
	namespace App {
		interface Locals {
			user: {
				id_pengguna: number;
				email: string;
				nama_lengkap: string;
				peran: string;
				prodi: string;
				kelas_asal?: string | null;
				prodi_ajar?: string[] | null;
				matkul_ajar?: string[] | null;
				xp?: number;
				avatar_config?: Record<string, unknown> | null;
				sudah_walkthrough?: boolean;
				walkthrough_pages?: string[];
			} | null;
		}
	}
}

export {};
