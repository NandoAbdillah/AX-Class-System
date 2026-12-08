/**
 * Image preloader with an in-memory cache. Browser-only: SSR callers get a
 * rejected promise instead of a crash.
 */
const imageCache = new Map<string, HTMLImageElement>();
const pendingLoads = new Map<string, Promise<HTMLImageElement>>();

export function preloadImage(src: string): Promise<HTMLImageElement> {
	const cached = imageCache.get(src);
	if (cached) return Promise.resolve(cached);

	const pending = pendingLoads.get(src);
	if (pending) return pending;

	if (typeof Image === 'undefined') {
		return Promise.reject(new Error(`A10 Studio: cannot preload "${src}" outside the browser`));
	}

	const img = new Image();
	img.decoding = 'async';

	let settled = false;
	const load = new Promise<HTMLImageElement>((resolve, reject) => {
		const finish = (): void => {
			if (settled) return;
			settled = true;
			imageCache.set(src, img);
			pendingLoads.delete(src);
			resolve(img);
		};
		const fail = (): void => {
			if (settled) return;
			settled = true;
			pendingLoads.delete(src);
			reject(new Error(`A10 Studio: failed to load image "${src}"`));
		};

		img.onload = () => {
			// decode() is a hint for smoother first paint; the load event already
			// proves the bytes arrived, so a decode rejection still resolves.
			if (typeof img.decode === 'function') img.decode().then(finish, finish);
			else finish();
		};
		img.onerror = fail;
		img.src = src;
	});

	pendingLoads.set(src, load);
	return load;
}

export function cachedImage(src: string): HTMLImageElement | undefined {
	return imageCache.get(src);
}

export function assetCacheSize(): number {
	return imageCache.size;
}
