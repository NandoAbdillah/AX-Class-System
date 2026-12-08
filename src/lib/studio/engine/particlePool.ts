/**
 * Fixed pre-allocated particle pool rendered on one DPR-capped canvas.
 * Zero allocations per frame: particle objects are created once and mutated
 * in place; the loop is cancelled on destroy().
 */
import { subscribeFrame } from './rafLoop';

export type ParticleKind = 'sparkle' | 'star' | 'confetti' | 'dust';

const POOL_SIZE = 256;
const MAX_DPR = 2;
const GRAVITY = 0.0003; // px per ms^2

const KIND_COLORS: Record<ParticleKind, readonly string[]> = {
	sparkle: ['#FACC15', '#F97316', '#9BD8FF'],
	star: ['#FACC15', '#EAB308'],
	confetti: ['#1D63DC', '#F97316', '#FACC15', '#0B2D6B'],
	dust: ['#9BD8FF', '#EDF6FF']
};
const KIND_SPEED: Record<ParticleKind, number> = { sparkle: 0.18, star: 0.14, confetti: 0.22, dust: 0.08 };
const KIND_LIFE: Record<ParticleKind, number> = { sparkle: 600, star: 800, confetti: 1100, dust: 1400 };
const KIND_SIZE: Record<ParticleKind, number> = { sparkle: 3, star: 4, confetti: 4, dust: 2 };
const KIND_UPWARD: Record<ParticleKind, number> = { sparkle: 0.05, star: 0.04, confetti: 0.12, dust: 0.02 };

interface Particle {
	active: boolean;
	x: number;
	y: number;
	vx: number;
	vy: number;
	life: number;
	maxLife: number;
	size: number;
	color: string;
}

const particles: Particle[] = Array.from({ length: POOL_SIZE }, () => ({
	active: false,
	x: 0,
	y: 0,
	vx: 0,
	vy: 0,
	life: 0,
	maxLife: 1,
	size: 1,
	color: '#ffffff'
}));

let cursor = 0;
let canvas: HTMLCanvasElement | null = null;
let context: CanvasRenderingContext2D | null = null;
let width = 0;
let height = 0;
let unsubscribe: (() => void) | null = null;

function resizeInternal(nextWidth: number, nextHeight: number): void {
	if (!canvas || !context) return;
	width = Math.max(1, Math.floor(nextWidth));
	height = Math.max(1, Math.floor(nextHeight));
	const dpr = Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, MAX_DPR);
	canvas.width = Math.floor(width * dpr);
	canvas.height = Math.floor(height * dpr);
	canvas.style.width = `${width}px`;
	canvas.style.height = `${height}px`;
	context.setTransform(dpr, 0, 0, dpr, 0, 0);
	context.imageSmoothingEnabled = false;
}

function ensureCanvas(): boolean {
	if (canvas) return true;
	if (typeof document === 'undefined') return false;

	canvas = document.createElement('canvas');
	canvas.setAttribute('aria-hidden', 'true');
	Object.assign(canvas.style, {
		position: 'fixed',
		inset: '0',
		width: '100%',
		height: '100%',
		pointerEvents: 'none',
		zIndex: '9999',
		imageRendering: 'pixelated'
	});
	document.body.appendChild(canvas);
	context = canvas.getContext('2d');
	if (!context) {
		canvas.remove();
		canvas = null;
		return false;
	}
	resizeInternal(window.innerWidth, window.innerHeight);
	unsubscribe = subscribeFrame(step);
	return true;
}

function step(dt: number): void {
	for (const particle of particles) {
		if (!particle.active) continue;
		particle.life -= dt;
		if (particle.life <= 0) {
			particle.active = false;
			continue;
		}
		particle.x += particle.vx * dt;
		particle.y += particle.vy * dt;
		particle.vy += GRAVITY * dt;
	}
	render();
}

function render(): void {
	if (!context) return;
	context.clearRect(0, 0, width, height);
	for (const particle of particles) {
		if (!particle.active) continue;
		context.globalAlpha = Math.max(0, Math.min(1, particle.life / particle.maxLife));
		context.fillStyle = particle.color;
		context.fillRect(Math.round(particle.x), Math.round(particle.y), particle.size, particle.size);
	}
	context.globalAlpha = 1;
}

export function burst(kind: ParticleKind, x: number, y: number, count: number): void {
	if (!ensureCanvas()) return;
	const colors = KIND_COLORS[kind];
	const spawn = Math.max(1, Math.min(count, POOL_SIZE));
	for (let i = 0; i < spawn; i += 1) {
		const particle = particles[cursor];
		cursor = (cursor + 1) % POOL_SIZE;
		const angle = Math.random() * Math.PI * 2;
		const speed = KIND_SPEED[kind] * (0.5 + Math.random());
		particle.active = true;
		particle.x = x;
		particle.y = y;
		particle.vx = Math.cos(angle) * speed;
		particle.vy = Math.sin(angle) * speed - KIND_UPWARD[kind];
		particle.maxLife = KIND_LIFE[kind] * (0.6 + Math.random() * 0.8);
		particle.life = particle.maxLife;
		particle.size = KIND_SIZE[kind];
		particle.color = colors[(Math.random() * colors.length) | 0];
	}
}

export function resize(nextWidth: number, nextHeight: number): void {
	if (!ensureCanvas()) return;
	resizeInternal(nextWidth, nextHeight);
}

export function destroy(): void {
	if (unsubscribe) {
		unsubscribe();
		unsubscribe = null;
	}
	for (const particle of particles) particle.active = false;
	cursor = 0;
	if (canvas) {
		canvas.remove();
		canvas = null;
	}
	context = null;
	width = 0;
	height = 0;
}
