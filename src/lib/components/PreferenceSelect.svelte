<script lang="ts" generics="Value extends string">
	import { tick } from 'svelte';

	let {
		id,
		label,
		labelVisible = true,
		value,
		options,
		open,
		onOpenChange,
		onChange
	} = $props<{
		id: string;
		label: string;
		labelVisible?: boolean;
		value: Value;
		options: { value: Value; label: string }[];
		open: boolean;
		onOpenChange: (open: boolean) => void;
		onChange: (value: Value) => void;
	}>();

	let menu = $state<HTMLDivElement>();
	let trigger = $state<HTMLButtonElement>();
	let selectedLabel = $derived(
		options.find((option: { value: Value; label: string }) => option.value === value)?.label ??
			value
	);

	async function toggle() {
		const next = !open;
		onOpenChange(next);
		if (next) {
			await tick();
			menu?.querySelector<HTMLButtonElement>('[aria-checked="true"]')?.focus();
		}
	}
	function choose(option: Value) {
		onChange(option);
		onOpenChange(false);
		trigger?.focus();
	}
	function menuKeydown(event: KeyboardEvent) {
		if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
		event.preventDefault();
		const items = Array.from(
			menu?.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]') ?? []
		);
		const index = items.indexOf(document.activeElement as HTMLButtonElement);
		let next = index;
		if (event.key === 'ArrowDown') next = (index + 1) % items.length;
		if (event.key === 'ArrowUp') next = (index - 1 + items.length) % items.length;
		if (event.key === 'Home') next = 0;
		if (event.key === 'End') next = items.length - 1;
		items[next]?.focus();
	}
</script>

<div
	class="preference-select"
	class:hide-label={!labelVisible}
	onfocusout={(event) => {
		if (
			open &&
			!(event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget))
		)
			onOpenChange(false);
	}}
>
	<span id={`${id}-label`} class="preference-select-label">{label}</span>
	<button
		bind:this={trigger}
		id={`${id}-trigger`}
		type="button"
		class="preference-select-trigger"
		aria-labelledby={`${id}-label ${id}-trigger`}
		aria-haspopup="menu"
		aria-expanded={open}
		onclick={toggle}
		onkeydown={(event) => {
			if (!open && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
				event.preventDefault();
				void toggle();
			}
		}}
	>
		<span>{selectedLabel}</span>
		<svg aria-hidden="true" viewBox="0 0 20 20" fill="none">
			<path
				d="m5 7 5 5 5-5"
				stroke="currentColor"
				stroke-width="1.7"
				stroke-linecap="round"
				stroke-linejoin="round"
			/>
		</svg>
	</button>
	{#if open}
		<div
			bind:this={menu}
			class="preference-select-menu"
			role="menu"
			tabindex="-1"
			aria-label={label}
			onkeydown={menuKeydown}
		>
			{#each options as option (option.value)}
				<button
					type="button"
					role="menuitemradio"
					aria-checked={option.value === value}
					class:active={option.value === value}
					onclick={() => choose(option.value)}
				>
					{option.label}
				</button>
			{/each}
		</div>
	{/if}
</div>

<style>
	.preference-select {
		position: relative;
		display: grid;
		gap: 0.3rem;
		min-width: 0;
		max-width: 28rem;
	}
	.preference-select-label {
		font-weight: 600;
	}
	.preference-select.hide-label .preference-select-label {
		position: absolute;
		width: 1px;
		height: 1px;
		padding: 0;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}
	.preference-select-trigger {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
		width: 100%;
		min-width: 0;
		border-color: var(--border);
		background: var(--surface);
		color: var(--ink);
		text-align: left;
	}
	.preference-select-trigger:hover,
	.preference-select-trigger[aria-expanded='true'] {
		background: var(--soft);
	}
	.preference-select-trigger svg {
		flex: none;
		width: 1.15rem;
		height: 1.15rem;
	}
	.preference-select-menu {
		position: absolute;
		z-index: 20;
		top: calc(100% + 0.35rem);
		left: 0;
		width: 100%;
		max-height: min(19rem, 50dvh);
		overflow-y: auto;
		padding: 0.35rem;
		border: 1px solid var(--border);
		border-radius: 0.65rem;
		background: var(--surface);
		box-shadow: 0 12px 35px #0003;
		overscroll-behavior: contain;
	}
	.preference-select-menu button {
		display: block;
		width: 100%;
		padding: 0.5rem 0.65rem;
		border: 0;
		border-radius: 0.35rem;
		background: transparent;
		color: var(--ink);
		text-align: left;
	}
	.preference-select-menu button:hover,
	.preference-select-menu button.active {
		background: var(--soft);
		color: var(--accent);
	}
</style>
