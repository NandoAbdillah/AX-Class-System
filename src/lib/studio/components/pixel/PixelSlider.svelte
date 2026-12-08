<script lang="ts">
	interface Props {
		label: string;
		value: number;
		min?: number;
		max?: number;
		step?: number;
		unit?: string;
		disabled?: boolean;
		onchange?: (value: number) => void;
	}

	let {
		label,
		value,
		min = 0,
		max = 100,
		step = 1,
		unit = '',
		disabled = false,
		onchange
	}: Props = $props();

	const inputId = $props.id();

	let percent = $derived(max > min ? ((value - min) / (max - min)) * 100 : 0);

	function handleInput(event: Event): void {
		const target = event.currentTarget as HTMLInputElement;
		onchange?.(Number(target.value));
	}
</script>

<label class="pixel-slider" for={inputId}>
	<span class="pixel-slider__label">
		<span>{label}</span>
		<output for={inputId}>{value}{unit}</output>
	</span>
	<input
		id={inputId}
		type="range"
		{min}
		{max}
		{step}
		{value}
		{disabled}
		style:--slider-pct={`${percent}%`}
		oninput={handleInput}
	/>
</label>
