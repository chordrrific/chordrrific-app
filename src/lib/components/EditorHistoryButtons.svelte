<script lang="ts">
	import { locale } from '#lib/client/i18n.js';
	import Icon from './Icon.svelte';
	let { canUndo, canRedo, onUndo, onRedo } = $props<{
		canUndo: boolean;
		canRedo: boolean;
		onUndo: () => void;
		onRedo: () => void;
	}>();
	let labels = $derived(
		$locale === 'es' ? { undo: 'Deshacer', redo: 'Rehacer' } : { undo: 'Undo', redo: 'Redo' }
	);
</script>

<div
	class="editor-history-buttons"
	role="group"
	aria-label={$locale === 'es' ? 'Historial' : 'History'}
>
	<button
		type="button"
		disabled={!canUndo}
		title={labels.undo}
		aria-label={labels.undo}
		onclick={onUndo}
	>
		<Icon name="undo" size={19} />
	</button>
	<button
		type="button"
		disabled={!canRedo}
		title={labels.redo}
		aria-label={labels.redo}
		onclick={onRedo}
	>
		<Icon name="redo" size={19} />
	</button>
</div>

<style>
	.editor-history-buttons {
		display: flex;
		align-items: center;
		gap: 0.1rem;
	}
	button {
		display: grid;
		place-items: center;
		flex: none;
		width: 2rem;
		height: 2rem;
		padding: 0;
		border: 1px solid transparent;
		background: transparent;
		color: var(--ink);
	}
	button:hover:not(:disabled) {
		background: var(--soft);
		color: var(--accent);
	}
	button:disabled {
		opacity: 0.4;
		cursor: not-allowed;
	}
</style>
