/**
 * Single centralized requestAnimationFrame loop.
 * SSR-safe: does nothing outside the browser. Pauses while the tab is hidden.
 */
export type FrameCallback = (dtMs: number, elapsedMs: number) => void;

const MAX_DT_MS = 50;
const FPS_WINDOW_MS = 500;

const subscribers = new Set<FrameCallback>();

let rafId: number | null = null;
let lastTimestamp = 0;
let elapsedMs = 0;
let framesInWindow = 0;
let windowStart = 0;
let fpsValue = 0;
let frameMsValue = 0;
let paused = false;
let visibilityBound = false;

function hasDom(): boolean {
	return typeof window !== 'undefined' && typeof document !== 'undefined';
}

function schedule(): void {
	if (!hasDom() || paused || rafId !== null || subscribers.size === 0) return;
	rafId = window.requestAnimationFrame(tick);
}

function tick(timestamp: number): void {
	rafId = null;
	if (paused || subscribers.size === 0) return;

	const dt = lastTimestamp === 0 ? 0 : Math.min(timestamp - lastTimestamp, MAX_DT_MS);
	lastTimestamp = timestamp;
	elapsedMs += dt;

	const frameStart = performance.now();
	for (const callback of subscribers) {
		try {
			callback(dt, elapsedMs);
		} catch (error) {
			console.error('A10 Studio: frame callback failed', error);
		}
	}
	const cost = performance.now() - frameStart;
	frameMsValue = frameMsValue === 0 ? cost : frameMsValue * 0.9 + cost * 0.1;

	framesInWindow += 1;
	const windowElapsed = timestamp - windowStart;
	if (windowElapsed >= FPS_WINDOW_MS) {
		fpsValue = Math.round((framesInWindow * 1000) / windowElapsed);
		framesInWindow = 0;
		windowStart = timestamp;
	}

	schedule();
}

function stopClock(): void {
	if (rafId !== null && hasDom()) window.cancelAnimationFrame(rafId);
	rafId = null;
	lastTimestamp = 0;
}

function handleVisibility(): void {
	if (document.hidden) {
		paused = true;
		stopClock();
	} else {
		paused = false;
		lastTimestamp = 0;
		schedule();
	}
}

function attachVisibility(): void {
	if (!hasDom() || visibilityBound) return;
	document.addEventListener('visibilitychange', handleVisibility);
	visibilityBound = true;
}

function detachVisibility(): void {
	if (!hasDom() || !visibilityBound) return;
	document.removeEventListener('visibilitychange', handleVisibility);
	visibilityBound = false;
	paused = false;
}

export function subscribeFrame(callback: FrameCallback): () => void {
	const first = subscribers.size === 0;
	subscribers.add(callback);
	if (first) {
		attachVisibility();
		elapsedMs = 0;
		lastTimestamp = 0;
		windowStart = performance.now();
		framesInWindow = 0;
	}
	schedule();

	let active = true;
	return () => {
		if (!active) return;
		active = false;
		subscribers.delete(callback);
		if (subscribers.size === 0) {
			stopClock();
			detachVisibility();
			fpsValue = 0;
			frameMsValue = 0;
		}
	};
}

export function rafStats(): { fps: number; frameMs: number; subscribers: number } {
	return {
		fps: fpsValue,
		frameMs: Math.round(frameMsValue * 10) / 10,
		subscribers: subscribers.size
	};
}
