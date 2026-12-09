<script lang="ts">
	import Icon from './Icon.svelte';

	let { id, label, clearLabel, value, onChange, placeholder, inputmode, pattern, maxlength } =
		$props<{
			id?: string;
			label: string;
			clearLabel: string;
			value: string;
			onChange: (value: string) => void;
			placeholder?: string;
			inputmode?: 'numeric';
			pattern?: string;
			maxlength?: number;
		}>();
	let input: HTMLInputElement;
	function clear() {
		onChange('');
		input.focus();
	}
</script>

<div class="assistant-metadata-text-input">
	<input
		bind:this={input}
		{id}
		type="text"
		{value}
		{placeholder}
		{inputmode}
		{pattern}
		{maxlength}
		aria-label={label}
		oninput={(event) => onChange(event.currentTarget.value)}
	/>
	{#if value}<button
			type="button"
			aria-label={`${clearLabel} ${label}`}
			title={`${clearLabel} ${label}`}
			onclick={clear}
		>
			<Icon name="close" size={14} />
		</button>{/if}
</div>

<style>
	.assistant-metadata-text-input {
		position: relative;
		min-width: 0;
	}
	input {
		min-width: 0;
		width: 100%;
		max-width: 100%;
		padding-right: 2.25rem;
	}
	button {
		position: absolute;
		top: 50%;
		right: 0.3rem;
		display: grid;
		place-items: center;
		width: 1.65rem;
		height: 1.65rem;
		padding: 0;
		border: 0;
		border-radius: 0.25rem;
		background: transparent;
		color: var(--muted);
		transform: translateY(-50%);
		cursor: pointer;
	}
	button:hover,
	button:focus-visible {
		color: var(--ink);
		background: var(--soft);
	}
</style>
