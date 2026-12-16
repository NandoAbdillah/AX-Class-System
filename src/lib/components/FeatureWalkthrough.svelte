<script lang="ts">
	import { tick } from 'svelte';
	import { page } from '$app/state';
	import { campusUi } from '#lib/stores/campusUi.svelte.ts';
	import AxIcon from '#lib/components/AxIcon.svelte';
	import {
		getWalkthroughPageKey,
		getWalkthroughSteps,
		type WalkthroughPageKey,
		type WalkthroughUser
	} from '#lib/walkthroughSteps.ts';

	interface Props {
		user?: (WalkthroughUser & {
			id_pengguna: number;
			sudah_walkthrough?: boolean;
			walkthrough_pages?: string[];
		}) | null;
	}

	interface TargetRect {
		top: number;
		left: number;
		width: number;
		height: number;
	}

	interface PopoverPos {
		left: number;
		top?: number;
		bottom?: number;
		arrowLeft: number;
		placement: 'below' | 'above' | 'inside';
	}

	let { user = null }: Props = $props();

	const GUEST_PAGES_KEY = 'lyfeeax-walkthrough-pages-v1';

	let stepIndex = $state(0);
	let dismissedKeys = $state<string[]>([]);
	let targetRect = $state<TargetRect | null>(null);
	let popoverPos = $state<PopoverPos | null>(null);
	let wasOpen = false;
	let lastPageKey: WalkthroughPageKey | null = null;
	let lastScrolledStep = '';
	let scrollTimer: ReturnType<typeof setTimeout> | null = null;

	const pageKey = $derived(getWalkthroughPageKey(page.url.pathname));
	const steps = $derived(pageKey ? getWalkthroughSteps(pageKey, user) : []);
	const totalSteps = $derived(steps.length);
	const currentStep = $derived(steps[stepIndex] ?? steps[0]);
	const isLastStep = $derived(stepIndex >= totalSteps - 1);

	function sessionKeyFor(pk: WalkthroughPageKey): string {
		return `${user ? `u-${user.id_pengguna}` : 'guest'}:${pk}`;
	}

	function readGuestPages(): string[] {
		try {
			const raw = localStorage.getItem(GUEST_PAGES_KEY);
			if (!raw) return [];
			const parsed = JSON.parse(raw);
			return Array.isArray(parsed) ? parsed.filter((v) => typeof v === 'string') : [];
		} catch {
			return [];
		}
	}

	function saveGuestPage(pk: WalkthroughPageKey) {
		try {
			const current = readGuestPages();
			if (!current.includes(pk)) {
				localStorage.setItem(GUEST_PAGES_KEY, JSON.stringify([...current, pk]));
			}
		} catch {
			// Ignore storage errors in restricted browsing modes.
		}
	}

	function hasSeenPage(pk: WalkthroughPageKey): boolean {
		if (dismissedKeys.includes(sessionKeyFor(pk))) return true;
		if (user) {
			const pages = Array.isArray(user.walkthrough_pages) ? user.walkthrough_pages : [];
			return pages.includes(pk);
		}
		return readGuestPages().includes(pk);
	}

	function measureTarget() {
		if (typeof window === 'undefined' || !campusUi.walkthroughOpen || !currentStep) {
			targetRect = null;
			popoverPos = null;
			return;
		}

		const el = document.querySelector<HTMLElement>(currentStep.selector);
		if (!el) {
			targetRect = null;
			popoverPos = null;
			return;
		}

		const rect = el.getBoundingClientRect();
		if (rect.width <= 0 || rect.height <= 0) {
			targetRect = null;
			popoverPos = null;
			return;
		}

		const stepToken = `${pageKey ?? ''}:${currentStep.id}`;
		if (
			lastScrolledStep !== stepToken &&
			(rect.top < 72 || rect.bottom > window.innerHeight - 20)
		) {
			lastScrolledStep = stepToken;
			el.scrollIntoView({ behavior: 'smooth', block: 'center' });
			if (scrollTimer) clearTimeout(scrollTimer);
			scrollTimer = setTimeout(measureTarget, 260);
		}

		const pad = 6;
		const spotTop = Math.max(4, rect.top - pad);
		const spotLeft = Math.max(4, rect.left - pad);
		const spotWidth = Math.min(window.innerWidth - spotLeft - 4, rect.width + pad * 2);
		const spotHeight = Math.min(window.innerHeight - spotTop - 4, rect.height + pad * 2);

		targetRect = {
			top: spotTop,
			left: spotLeft,
			width: spotWidth,
			height: spotHeight
		};

		const popWidth = Math.min(340, window.innerWidth - 24);
		const estPopHeight = 180;
		const centerX = rect.left + rect.width / 2;
		const left = Math.max(12, Math.min(window.innerWidth - popWidth - 12, centerX - popWidth / 2));
		const arrowLeft = Math.max(18, Math.min(popWidth - 18, centerX - left));
		const spaceBelow = window.innerHeight - (spotTop + spotHeight);

		if (spaceBelow >= estPopHeight) {
			popoverPos = {
				left,
				top: Math.min(window.innerHeight - estPopHeight - 12, spotTop + spotHeight + 14),
				arrowLeft,
				placement: 'below'
			};
		} else if (spotTop >= estPopHeight + 14) {
			popoverPos = {
				left,
				bottom: window.innerHeight - spotTop + 14,
				arrowLeft,
				placement: 'above'
			};
		} else {
			popoverPos = {
				left,
				top: Math.max(84, Math.min(window.innerHeight - estPopHeight - 12, spotTop + 16)),
				arrowLeft,
				placement: 'inside'
			};
		}
	}

	$effect(() => {
		const open = campusUi.walkthroughOpen;
		if ((open && !wasOpen) || pageKey !== lastPageKey) {
			stepIndex = 0;
			lastScrolledStep = '';
		}
		wasOpen = open;
		lastPageKey = pageKey;
	});

	$effect(() => {
		if (typeof window === 'undefined' || !pageKey) {
			campusUi.walkthroughOpen = false;
			return;
		}

		if (!hasSeenPage(pageKey)) {
			campusUi.walkthroughOpen = true;
		}
	});

	$effect(() => {
		if (typeof window === 'undefined') return;
		const open = campusUi.walkthroughOpen;
		const selector = currentStep?.selector;
		if (!open || !selector) {
			targetRect = null;
			popoverPos = null;
			return;
		}

		tick().then(measureTarget);
	});

	function markCompleted() {
		if (!pageKey) return;
		const key = sessionKeyFor(pageKey);
		if (!dismissedKeys.includes(key)) {
			dismissedKeys = [...dismissedKeys, key];
		}

		if (user) {
			fetch('/api/walkthrough', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ page: pageKey })
			}).catch(() => {});
			return;
		}

		saveGuestPage(pageKey);
	}

	function closeWalkthrough() {
		campusUi.walkthroughOpen = false;
		markCompleted();
	}

	function nextStep() {
		if (!isLastStep) {
			stepIndex += 1;
			return;
		}
		closeWalkthrough();
	}

	function handleKeydown(event: KeyboardEvent) {
		if (!campusUi.walkthroughOpen) return;
		if (event.key === 'Escape') {
			event.preventDefault();
			closeWalkthrough();
		} else if (event.key === 'ArrowRight') {
			event.preventDefault();
			nextStep();
		} else if (event.key === 'ArrowLeft' && stepIndex > 0) {
			event.preventDefault();
			stepIndex -= 1;
		}
	}

	function handleLayerClick(event: MouseEvent) {
		if (event.target === event.currentTarget) {
			closeWalkthrough();
		}
	}
</script>

<svelte:window
	onkeydown={handleKeydown}
	onresize={measureTarget}
	onscroll={measureTarget}
/>

{#if campusUi.walkthroughOpen && currentStep}
	<div
		class="wt-layer"
		class:is-dimmed={!targetRect}
		role="presentation"
		onclick={handleLayerClick}
	>
		{#if targetRect}
			<div
				class="wt-spotlight"
				style:top={`${targetRect.top}px`}
				style:left={`${targetRect.left}px`}
				style:width={`${targetRect.width}px`}
				style:height={`${targetRect.height}px`}
				aria-hidden="true"
			></div>
		{/if}

		<div
			class="wt-popover"
			class:is-centered={!popoverPos}
			style:left={popoverPos ? `${popoverPos.left}px` : undefined}
			style:top={popoverPos?.top !== undefined ? `${popoverPos.top}px` : undefined}
			style:bottom={popoverPos?.bottom !== undefined ? `${popoverPos.bottom}px` : undefined}
			role="dialog"
			aria-modal="true"
			aria-labelledby="walkthrough-title"
			tabindex="-1"
		>
			{#if popoverPos && popoverPos.placement !== 'inside'}
				<span
					class="wt-arrow"
					class:is-below={popoverPos.placement === 'below'}
					class:is-above={popoverPos.placement === 'above'}
					style:left={`${popoverPos.arrowLeft}px`}
					aria-hidden="true"
				></span>
			{/if}

			<div class="wt-head">
				<span class="wt-title-wrap">
					<AxIcon name="compass" size={17} class="wt-title-icon" />
					<h2 id="walkthrough-title">{currentStep.title}</h2>
				</span>
				<span class="wt-count font-mono">{stepIndex + 1}/{totalSteps}</span>
			</div>

			<p class="wt-desc">{currentStep.description}</p>

			<div class="wt-actions">
				<button type="button" class="wt-skip" onclick={closeWalkthrough}>
					Lewati
				</button>
				<button type="button" class="btn btn-primary btn-sm wt-ok" onclick={nextStep}>
					{isLastStep ? 'Oke, selesai' : 'Oke'}
				</button>
			</div>
		</div>
	</div>
{/if}

<style>
	.wt-layer {
		position: fixed;
		inset: 0;
		z-index: 120;
	}

	.wt-layer.is-dimmed {
		background-color: rgba(5, 8, 17, 0.72);
	}

	.wt-spotlight {
		position: fixed;
		border-radius: 14px;
		border: 2px solid var(--accent-terracotta);
		box-shadow:
			0 0 0 9999px rgba(5, 8, 17, 0.72),
			0 0 0 4px rgba(242, 124, 56, 0.25);
		pointer-events: none;
		transition:
			top 220ms ease,
			left 220ms ease,
			width 220ms ease,
			height 220ms ease;
	}

	.wt-popover {
		position: fixed;
		width: min(340px, calc(100vw - 24px));
		padding: 16px 18px;
		border-radius: var(--radius-lg);
		background-color: var(--bg-surface);
		border: 1.5px solid color-mix(in srgb, var(--accent-terracotta) 48%, var(--border-strong));
		box-shadow: 0 20px 44px rgba(5, 8, 17, 0.45);
		display: flex;
		flex-direction: column;
		gap: 10px;
	}

	.wt-popover.is-centered {
		top: 50%;
		left: 50%;
		transform: translate(-50%, -50%);
	}

	.wt-arrow {
		position: absolute;
		width: 12px;
		height: 12px;
		background-color: var(--bg-surface);
		border-left: 1.5px solid color-mix(in srgb, var(--accent-terracotta) 48%, var(--border-strong));
		border-top: 1.5px solid color-mix(in srgb, var(--accent-terracotta) 48%, var(--border-strong));
		transform: translateX(-50%) rotate(45deg);
	}

	.wt-arrow.is-below {
		top: -7px;
	}

	.wt-arrow.is-above {
		bottom: -7px;
		transform: translateX(-50%) rotate(225deg);
	}

	.wt-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
	}

	.wt-head h2 {
		font-size: 1rem;
		line-height: 1.3;
		color: var(--text-primary);
	}

	.wt-title-wrap {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		min-width: 0;
		color: var(--accent-terracotta);
	}

	.wt-count {
		flex-shrink: 0;
		padding: 2px 8px;
		border-radius: 999px;
		background-color: var(--accent-terracotta-soft);
		color: var(--accent-terracotta);
		font-size: 0.75rem;
		font-weight: 700;
	}

	.wt-desc {
		font-size: 0.88rem;
		line-height: 1.5;
		color: var(--text-secondary);
	}

	.wt-actions {
		display: flex;
		align-items: center;
		justify-content: flex-end;
		gap: 8px;
		margin-top: 4px;
	}

	.wt-skip {
		min-height: 36px;
		padding: 6px 12px;
		border-radius: var(--radius-sm);
		border: 1px solid transparent;
		background: transparent;
		color: var(--text-muted);
		font-family: inherit;
		font-size: 0.84rem;
		font-weight: 600;
		cursor: pointer;
	}

	.wt-skip:hover {
		background-color: var(--bg-sunken);
		color: var(--text-primary);
	}

	.wt-ok {
		min-width: 84px;
	}

	@media (max-width: 680px) {
		.wt-skip,
		.wt-ok {
			min-height: 44px;
		}
	}
</style>
