<script lang="ts">
	import { locale } from '#lib/client/i18n.js';
	import type { AssistantTextInteractionMode } from '#lib/client/chordpro-codemirror.js';
	let { mode, onChange } = $props<{
		mode: AssistantTextInteractionMode;
		onChange: (mode: AssistantTextInteractionMode) => void;
	}>();
	let labels = $derived(
		$locale === 'es'
			? { text: 'Escribir texto', select: 'Seleccionar y mover' }
			: { text: 'Write text', select: 'Select and move' }
	);
</script>

<div
	class="text-editor-mode-switch"
	role="group"
	aria-label={$locale === 'es' ? 'Modo de edición' : 'Editing mode'}
>
	<button
		type="button"
		class:active={mode === 'text'}
		title={labels.text}
		aria-label={labels.text}
		aria-pressed={mode === 'text'}
		onclick={() => onChange('text')}
	>
		<svg viewBox="0 0 24 24" aria-hidden="true">
			<path d="M5 2h10l4 4v16H5zM15 2v4h4M8 11h8m-4 0v8m-3 0h6" />
		</svg>
	</button>
	<button
		type="button"
		data-tour="text-selection-mode"
		class:active={mode === 'select'}
		title={labels.select}
		aria-label={labels.select}
		aria-pressed={mode === 'select'}
		onclick={() => onChange('select')}
	>
		<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 2v18l5-5 3 6 3-1.5-3-6 7-1z" /></svg>
	</button>
</div>

<style>
	.text-editor-mode-switch {
		display: flex;
		gap: 0.2rem;
	}
	button {
		display: grid;
		place-items: center;
		width: 2rem;
		height: 2rem;
		padding: 0.2rem;
		border: 1px solid transparent;
		background: transparent;
		color: var(--ink);
	}
	button.active {
		border-color: var(--accent);
		background: var(--soft);
		color: var(--accent);
	}
	svg {
		width: 1.15rem;
		height: 1.15rem;
		fill: none;
		stroke: currentColor;
		stroke-width: 1.7;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
</style>
