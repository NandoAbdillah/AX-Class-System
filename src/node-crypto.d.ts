declare module 'node:crypto' {
	export function randomBytes(size: number): Uint8Array & { toString(encoding?: string): string };
	export function scryptSync(
		password: string,
		salt: string,
		keylen: number
	): Uint8Array & { toString(encoding?: string): string };
	export function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean;
}
