<script lang="ts">
	import type { Snippet } from 'svelte';
	import PixelIcon from './PixelIcon.svelte';

	interface Props {
		open?: boolean;
		title?: string;
		onclose?: () => void;
		footer?: Snippet;
		children?: Snippet;
	}

	let { open = false, title, onclose, footer, children }: Props = $props();

	const uid = $props.id();
	const titleId = `${uid}-title`;

	let dialog = $state<HTMLDialogElement>();

	$effect(() => {
		const el = dialog;
		if (!el) return;
		if (open && !el.open) {
			el.showModal();
			el.focus();
		} else if (!open && el.open) {
			el.close();
		}
	});

	function handleClose(): void {
		onclose?.();
	}

	function handleDialogClick(event: MouseEvent): void {
		const el = dialog;
		if (!el || event.target !== el) return;
		const rect = el.getBoundingClientRect();
		const outside =
			event.clientX < rect.left ||
			event.clientX > rect.right ||
			event.clientY < rect.top ||
			event.clientY > rect.bottom;
		if (outside) el.close();
	}
</script>

<dialog
	bind:this={dialog}
	class="pixel-modal"
	aria-labelledby={title ? titleId : undefined}
	aria-label={title ? undefined : 'Dialog'}
	tabindex="-1"
	onclick={handleDialogClick}
	onclose={handleClose}
>
	<header class="pixel-modal__head">
		{#if title}
			<h2 id={titleId} class="pixel-modal__title font-ui">{title}</h2>
		{/if}
		<button
			type="button"
			class="pixel-modal__close"
			aria-label="Close dialog"
			onclick={() => dialog?.close()}
		>
			<PixelIcon name="cross" size={14} />
		</button>
	</header>

	<div class="pixel-modal__body pixel-scroll">
		{@render children?.()}
	</div>

	{#if footer}
		<footer class="pixel-modal__footer">
			{@render footer()}
		</footer>
	{/if}
</dialog>

<style>
	.pixel-modal {
		width: min(560px, calc(100vw - 32px));
		max-height: min(80vh, 640px);
		padding: 0;
		border: 2px solid var(--ti-navy);
		border-radius: var(--radius-lg);
		overflow: hidden;
		background: var(--ti-surface);
		color: var(--ti-text);
		font-family: var(--font-body);
		box-shadow: 0 12px 32px rgb(7 27 63 / 0.35);
	}

	/* Opaque dithered backdrop: no blur, no translucent glass. */
	.pixel-modal::backdrop {
		background-color: rgb(7 27 63 / 0.72);
	}

	.pixel-modal__head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
		padding: var(--space-3) var(--space-4);
		background: var(--ti-navy);
		color: var(--ti-surface);
		box-shadow: inset 0 -4px 0 0 var(--ti-navy-deep);
	}

	.pixel-modal__title {
		margin: 0;
		font-size: 0.75rem;
		letter-spacing: 0.05em;
		text-transform: uppercase;
	}

	.pixel-modal__close {
		display: inline-grid;
		place-items: center;
		width: 26px;
		height: 26px;
		padding: 0;
		border: 0;
		background: var(--ti-orange);
		color: var(--ti-ink);
		cursor: pointer;
		box-shadow:
			inset 0 -3px 0 0 var(--ti-orange-deep),
			0 0 0 2px var(--ti-ink);
		transition: transform 90ms steps(2);
	}

	.pixel-modal__close:hover {
		transform: translateY(-2px);
	}

	.pixel-modal__close:active {
		transform: translate(2px, 2px);
	}

	.pixel-modal__body {
		max-height: calc(80vh - 120px);
		padding: var(--space-4);
	}

	.pixel-modal__footer {
		display: flex;
		flex-wrap: wrap;
		justify-content: flex-end;
		gap: var(--space-2);
		padding: var(--space-3) var(--space-4);
		border-top: 3px solid var(--ti-surface-alt);
	}
</style>
