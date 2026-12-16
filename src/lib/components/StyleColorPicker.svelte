<script module lang="ts">
	let openPickers = 0;
	let restorePageScroll: (() => void) | null = null;

	function lockPageScroll(): () => void {
		if (openPickers++ === 0) {
			const root = document.documentElement;
			const body = document.body;
			const scrollY = window.scrollY;
			const previous = {
				rootOverflow: root.style.overflow,
				bodyPosition: body.style.position,
				bodyTop: body.style.top,
				bodyWidth: body.style.width,
				bodyOverflow: body.style.overflow
			};
			root.style.overflow = 'hidden';
			body.style.position = 'fixed';
			body.style.top = `-${scrollY}px`;
			body.style.width = '100%';
			body.style.overflow = 'hidden';
			restorePageScroll = () => {
				root.style.overflow = previous.rootOverflow;
				body.style.position = previous.bodyPosition;
				body.style.top = previous.bodyTop;
				body.style.width = previous.bodyWidth;
				body.style.overflow = previous.bodyOverflow;
				window.scrollTo(0, scrollY);
			};
		}
		return () => {
			if (--openPickers === 0) {
				restorePageScroll?.();
				restorePageScroll = null;
			}
		};
	}
</script>

<script lang="ts">
	import ColorPicker from 'svelte-awesome-color-picker';
	import { locale } from '#lib/client/i18n.js';

	let {
		label,
		value,
		disabled = false,
		onRequestCustom,
		onChange
	} = $props<{
		label: string;
		value: string;
		disabled?: boolean;
		onRequestCustom: () => void;
		onChange: (value: string) => void;
	}>();
	let pickerHex = $derived<string | null>(value);
	let isOpen = $state(false);
	$effect(() => {
		if (!isOpen || disabled || typeof document === 'undefined') return;
		return lockPageScroll();
	});

	function update(hex: string | null) {
		if (!hex || !/^#?[0-9a-f]{6}([0-9a-f]{2})?$/i.test(hex)) return;
		const opaqueHex = `#${hex.replace(/^#/, '').slice(0, 6).toLowerCase()}`;
		pickerHex = opaqueHex;
		if (opaqueHex !== value.toLowerCase()) onChange(opaqueHex);
	}
</script>

<div class="style-color-picker">
	{#if disabled}
		<button
			type="button"
			class="disabled-color"
			aria-label={`${label}: ${value}`}
			aria-haspopup="dialog"
			onclick={onRequestCustom}
		>
			<span class="disabled-swatch" style:background={value} aria-hidden="true"></span>
			<span>{label}</span>
		</button>
	{:else}<ColorPicker
			bind:hex={pickerHex}
			bind:isOpen
			{label}
			isAlpha={false}
			texts={$locale === 'es'
				? {
						label: {
							h: 'tono',
							s: 'saturación',
							v: 'brillo',
							r: 'rojo',
							g: 'verde',
							b: 'azul',
							hex: 'color hexadecimal'
						},
						changeTo: 'cambiar a '
					}
				: undefined}
			onInput={({ hex }) => update(hex)}
		/>{/if}
</div>

<style>
	.style-color-picker {
		min-width: 0;
		--input-size: 2rem;
		--picker-z-index: 30;
		--cp-bg-color: var(--surface);
		--cp-border-color: var(--border);
		--cp-text-color: var(--ink);
		--cp-input-color: var(--soft);
		--cp-button-hover-color: var(--border);
		--focus-color: var(--accent);
		color: var(--ink);
	}
	.style-color-picker :global([role='dialog']) {
		touch-action: none;
		overscroll-behavior: contain;
	}
	.disabled-color {
		display: inline-flex;
		align-items: center;
		gap: 0.5rem;
		min-height: 2rem;
		padding: 0;
		border: 0;
		background: transparent;
		color: inherit;
		text-align: left;
		cursor: pointer;
	}
	.disabled-color:hover {
		color: var(--accent);
	}
	.disabled-swatch {
		width: 2rem;
		height: 2rem;
		flex: none;
		border: 1px solid var(--border);
		border-radius: 50%;
	}
</style>
