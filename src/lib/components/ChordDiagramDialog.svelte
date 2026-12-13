<script lang="ts">
	import type { ChordDiagramShape } from '#lib/client/chord-diagram-types.js';
	import { appBackDialog } from '#lib/client/app-back.js';
	import { locale, t } from '#lib/client/i18n.js';
	import ChordDiagram from './ChordDiagram.svelte';
	import Icon from './Icon.svelte';

	let {
		label,
		symbol,
		shapes,
		loading = false,
		onClose
	}: {
		label: string;
		symbol: string;
		shapes: readonly ChordDiagramShape[];
		loading?: boolean;
		onClose: () => void;
	} = $props();
	let position = $state(0);
	let pointerStart: { id: number; x: number; y: number } | null = null;
	let shape = $derived(shapes[position] ?? null);

	function openDialog(node: HTMLDialogElement) {
		node.showModal();
		node.querySelector<HTMLButtonElement>('.chord-diagram-close')?.focus();
		return {
			destroy() {
				if (node.open) node.close();
			}
		};
	}
	function movePosition(delta: number) {
		if (shapes.length < 2) return;
		position = Math.max(0, Math.min(shapes.length - 1, position + delta));
	}
	function startSwipe(event: PointerEvent) {
		if (event.pointerType === 'mouse' && event.button !== 0) return;
		const target = event.target;
		if (target instanceof Element && target.closest('button, a, input, textarea, select')) return;
		pointerStart = { id: event.pointerId, x: event.clientX, y: event.clientY };
		(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
	}
	function endSwipe(event: PointerEvent) {
		if (pointerStart?.id !== event.pointerId) return;
		const dx = event.clientX - pointerStart.x;
		const dy = event.clientY - pointerStart.y;
		pointerStart = null;
		if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.2) movePosition(dx < 0 ? 1 : -1);
	}
</script>

<dialog
	class="chord-diagram-dialog"
	data-dialog-layer
	use:openDialog
	use:appBackDialog={onClose}
	aria-label={`${t($locale, 'chordDiagram')}: ${label}`}
	onpointerdown={startSwipe}
	onpointerup={endSwipe}
	onpointercancel={() => (pointerStart = null)}
	onclick={(event) => {
		if (event.target !== event.currentTarget) return;
		const bounds = event.currentTarget.getBoundingClientRect();
		if (
			event.clientX < bounds.left ||
			event.clientX > bounds.right ||
			event.clientY < bounds.top ||
			event.clientY > bounds.bottom
		)
			onClose();
	}}
	oncancel={(event) => {
		event.preventDefault();
		onClose();
	}}
	onkeydown={(event) => {
		event.stopPropagation();
		if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
			event.preventDefault();
			onClose();
			return;
		}
		if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
			event.preventDefault();
			movePosition(event.key === 'ArrowRight' ? 1 : -1);
		}
	}}
>
	<div class="chord-diagram-header">
		<div>
			<strong>{label}</strong>
			{#if label !== symbol}<span>{symbol}</span>{/if}
		</div>
		<button
			type="button"
			class="icon-button chord-diagram-close"
			aria-label={t($locale, 'close')}
			onclick={onClose}
		>
			<Icon name="close" size={18} />
		</button>
	</div>
	{#if shape}
		<div
			class="chord-diagram-swipe"
			role="group"
			aria-label={`${t($locale, 'chordShape')} ${position + 1}/${shapes.length}`}
		>
			<ChordDiagram
				{shape}
				ariaLabel={`${label}, ${t($locale, 'chordShape')} ${position + 1}/${shapes.length}`}
			/>
		</div>
		{#if shapes.length > 1}
			<div class="chord-diagram-pages" role="group" aria-label={t($locale, 'chordShapes')}>
				{#each shapes.keys() as index (index)}
					<button
						type="button"
						class:active={position === index}
						aria-label={`${t($locale, 'chordShape')} ${index + 1}/${shapes.length}`}
						aria-current={position === index ? 'true' : undefined}
						onclick={() => (position = index)}
					></button>
				{/each}
			</div>
		{/if}
	{:else if loading}
		<p class="chord-diagram-empty">{t($locale, 'loading')}</p>
	{:else}
		<p class="chord-diagram-empty">{t($locale, 'chordDiagramUnavailable')}</p>
	{/if}
</dialog>
