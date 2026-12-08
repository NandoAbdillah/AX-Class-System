<script lang="ts">
	interface Props {
		checked: boolean;
		label: string;
		disabled?: boolean;
		onchange?: (checked: boolean) => void;
	}

	let { checked, label, disabled = false, onchange }: Props = $props();

	function toggle(): void {
		if (disabled) return;
		onchange?.(!checked);
	}
</script>

<button
	type="button"
	class="pixel-toggle"
	role="switch"
	aria-checked={checked}
	{disabled}
	onclick={toggle}
>
	<span class="pixel-toggle__track" aria-hidden="true">
		<span class="pixel-toggle__thumb"></span>
	</span>
	<span class="pixel-toggle__label font-ui">{label}</span>
</button>

<style>
	.pixel-toggle {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		padding: 2px;
		border: 0;
		background: transparent;
		color: inherit;
		font: inherit;
		cursor: pointer;
	}

	.pixel-toggle:disabled {
		opacity: 0.55;
		cursor: not-allowed;
	}

	.pixel-toggle__track {
		position: relative;
		display: inline-block;
		width: 38px;
		height: 20px;
		border: 2px solid var(--ti-navy);
		border-radius: 999px;
		background: var(--ti-surface-sunken);
		overflow: hidden;
	}

	/* Opacity indicator instead of a background-color transition. */
	.pixel-toggle__track::before {
		content: '';
		position: absolute;
		inset: 0;
		background: var(--ti-blue);
		opacity: 0;
		transition: opacity 140ms ease;
	}

	.pixel-toggle__thumb {
		position: absolute;
		top: 2px;
		left: 2px;
		width: 12px;
		height: 12px;
		border: 1.5px solid var(--ti-navy);
		border-radius: 50%;
		background: var(--ti-surface);
		transform: translateX(0);
		transition: transform 140ms cubic-bezier(0.22, 1, 0.36, 1);
	}

	.pixel-toggle[aria-checked='true'] .pixel-toggle__track::before {
		opacity: 1;
	}

	.pixel-toggle[aria-checked='true'] .pixel-toggle__thumb {
		background: var(--ti-yellow);
		transform: translateX(18px);
	}

	.pixel-toggle__label {
		font-size: 0.72rem;
		font-weight: 700;
		letter-spacing: 0.02em;
		white-space: nowrap;
	}
</style>
