<script>
	let {
		id,
		name = undefined,
		label,
		type = 'text',
		autocomplete = undefined,
		value = $bindable(''),
		placeholder = '',
		required = false,
		error = ''
	} = $props();
</script>

<div class="field">
	<label for={id}>{label}</label>
	<input
		{id}
		name={name ?? id}
		{type}
		{autocomplete}
		bind:value
		{placeholder}
		{required}
		spellcheck={type === 'email' || type === 'password' ? false : undefined}
		aria-invalid={error ? 'true' : undefined}
		aria-describedby={error ? `${id}-error` : undefined}
	/>
	{#if error}
		<p id="{id}-error" class="field-error" role="alert">{error}</p>
	{/if}
	
</div>

<style>
	.field {
		display: flex;
		flex-direction: column;
		gap: 6px;
		width: 100%;
	}

	label {
		font-size: 0.88rem;
		font-weight: 500;
		color: var(--color-text);
	}

	input {
		width: 100%;
		min-height: 44px;
		padding: 10px 14px;
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-sm);
		background-color: var(--bg-surface);
		font-family: inherit;
		font-size: 0.92rem;
		color: var(--text-primary);
	}

	input:focus {
		border-color: var(--color-primary);
	}

	input[aria-invalid='true'] {
		border-color: var(--color-error);
	}

	.field-error {
		font-size: 0.82rem;
		color: var(--color-error);
	}
</style>
