<script module lang="ts">
	import { writable } from 'svelte/store';

	export type ToastTone = 'info' | 'success' | 'warn' | 'error';

	export interface ToastItem {
		id: number;
		message: string;
		tone: ToastTone;
		duration: number;
	}

	/** Global toast queue. Render items with <PixelToast> and dismiss on ondismiss. */
	export const toasts = writable<ToastItem[]>([]);

	let nextToastId = 1;

	export function pushToast(message: string, tone: ToastTone = 'info', duration = 4000): number {
		const id = nextToastId++;
		toasts.update((items) => [...items, { id, message, tone, duration }]);
		return id;
	}

	export function dismissToast(id: number): void {
		toasts.update((items) => items.filter((item) => item.id !== id));
	}
</script>

<script lang="ts">
	import type { IconName } from './icons';
	import PixelIcon from './PixelIcon.svelte';

	interface Props {
		message: string;
		tone?: ToastTone;
		duration?: number;
		ondismiss?: () => void;
	}

	let { message, tone = 'info', duration = 4000, ondismiss }: Props = $props();

	const TONE_ICON: Record<ToastTone, IconName> = {
		info: 'sparkle',
		success: 'check',
		warn: 'star',
		error: 'cross'
	};

	let icon = $derived(TONE_ICON[tone]);

	$effect(() => {
		if (!ondismiss || duration <= 0) return;
		const timer = setTimeout(ondismiss, duration);
		return () => clearTimeout(timer);
	});
</script>

<div
	class="pixel-toast pixel-toast--{tone}"
	role={tone === 'error' ? 'alert' : 'status'}
	aria-live={tone === 'error' ? 'assertive' : 'polite'}
>
	<span class="pixel-toast__icon" aria-hidden="true">
		<PixelIcon name={icon} size={14} />
	</span>
	<p class="pixel-toast__message">{message}</p>
	{#if ondismiss}
		<button
			type="button"
			class="pixel-toast__close"
			aria-label="Dismiss notification"
			onclick={ondismiss}
		>
			<PixelIcon name="cross" size={10} />
		</button>
	{/if}
</div>

<style>
	.pixel-toast {
		--toast-bg: var(--ti-surface-alt);
		--toast-line: var(--ti-navy);
		display: flex;
		align-items: flex-start;
		gap: var(--space-2);
		min-width: 0;
		padding: 10px 14px;
		border: 2px solid var(--toast-line);
		border-radius: var(--radius-md);
		background: var(--toast-bg);
		color: var(--ti-ink);
		font-family: var(--font-ui);
		font-size: 0.75rem;
		line-height: 1.4;
		box-shadow: 0 4px 0 0 var(--ti-shadow);
		animation: pixel-slide-in 200ms cubic-bezier(0.22, 1, 0.36, 1) both;
	}

	.pixel-toast--info {
		--toast-bg: var(--ti-sky-pale);
	}

	.pixel-toast--success {
		--toast-bg: var(--ti-yellow-soft);
	}

	.pixel-toast--warn {
		--toast-bg: var(--ti-orange-soft);
	}

	.pixel-toast--error {
		--toast-bg: var(--ti-orange-deep);
		--toast-line: var(--ti-ink);
		color: var(--ti-surface);
	}

	.pixel-toast__icon {
		display: inline-flex;
		flex-shrink: 0;
		margin-top: 2px;
	}

	.pixel-toast__message {
		flex: 1;
		min-width: 0;
		margin: 0;
		overflow-wrap: anywhere;
	}

	.pixel-toast__close {
		display: inline-grid;
		flex-shrink: 0;
		place-items: center;
		width: 18px;
		height: 18px;
		padding: 0;
		border: 0;
		background: transparent;
		color: inherit;
		cursor: pointer;
	}

	.pixel-toast__close:hover {
		background: rgb(11 45 107 / 0.12);
	}
</style>
