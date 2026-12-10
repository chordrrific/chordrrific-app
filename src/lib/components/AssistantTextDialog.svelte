<script lang="ts">
	import { tick } from 'svelte';
	import ChordProEditor from './ChordProEditor.svelte';
	import RadialChordPicker from './RadialChordPicker.svelte';
	import AppDialog from './AppDialog.svelte';
	import UnsavedChangesDialog from './UnsavedChangesDialog.svelte';
	import Icon from './Icon.svelte';
	import TextZoomPopover from './TextZoomPopover.svelte';
	import DynamicChordRow from './DynamicChordRow.svelte';
	import type {
		AssistantTextInteractionMode,
		AssistantTokenDragState,
		ChordProEditorController
	} from '#lib/client/chordpro-codemirror.js';
	import {
		defaultChordCompletionConfig,
		type ChordCompletionConfig
	} from '#lib/client/chord-completion.js';
	import { locale, t } from '#lib/client/i18n.js';
	import type { Notation } from '#lib/core/viewer-preferences.js';
	import {
		defaultMajorChordExtensions,
		defaultMinorChordExtensions
	} from '#lib/core/chord-extensions.js';
	let {
		value,
		songContent = '',
		onSave,
		onCancel,
		zoom = 100,
		onZoomChange,
		notation = 'solfege',
		songKey = '',
		singleLine = false,
		majorChordExtensions = defaultMajorChordExtensions,
		minorChordExtensions = defaultMinorChordExtensions,
		chordPickerOrder = 'accidentals-first'
	} = $props<{
		value: string;
		songContent?: string;
		onSave: (value: string) => void;
		onCancel: () => void;
		zoom?: number;
		onZoomChange: (value: number) => void;
		notation?: Notation;
		songKey?: string;
		singleLine?: boolean;
		majorChordExtensions?: string[];
		minorChordExtensions?: string[];
		chordPickerOrder?: import('#lib/core/user-preferences.js').ChordPickerOrder;
	}>();
	function initialText() {
		return value;
	}
	let text = $state(initialText());
	let controller = $state.raw<ChordProEditorController | null>(null);
	let mode = $state<AssistantTextInteractionMode>('text');
	let pickerOpen = $state(false);
	let zoomOpen = $state(false);
	let pickerPosition = $state(0);
	let drag = $state<AssistantTokenDragState | null>(null);
	let dropZone: HTMLDivElement;
	let pendingExit = $state(false);
	function requestClose() {
		if (pickerOpen) {
			pickerOpen = false;
			void tick().then(() => controller?.focus());
			return;
		}
		if (text !== value) pendingExit = true;
		else onCancel();
	}
	function saveText() {
		onSave(text);
	}
	function chooseMode(next: AssistantTextInteractionMode) {
		mode = next;
		controller?.setInteractionMode(next);
		if (next === 'text') controller?.focus();
		else (document.activeElement as HTMLElement | null)?.blur();
	}
	function insertToken(token: string, offset: number, complete = false) {
		chooseMode('text');
		controller?.insert(token, offset);
		if (complete) controller?.showChordCompletion();
	}
	function openPicker(position = controller?.getCursor() ?? 0) {
		pickerPosition = position;
		pickerOpen = true;
	}
	let chordConfig = $derived<ChordCompletionConfig>({
		...defaultChordCompletionConfig,
		primaryNotation:
			notation === 'symbol' || notation === 'number' || notation === 'roman' ? 'symbol' : 'solfege'
	});
	let ui = $derived(
		$locale === 'es'
			? {
					text: 'Texto',
					edit: 'Escribir texto',
					select: 'Seleccionar y mover',
					chords: 'Insertar acordes',
					left: 'Mover un carácter a la izquierda',
					wordLeft: 'Mover una palabra o elemento a la izquierda',
					right: 'Mover un carácter a la derecha',
					wordRight: 'Mover una palabra o elemento a la derecha',
					annotation: 'Añadir texto en línea con acordes',
					chord: 'Insertar [] para escribir un acorde',
					target: 'Elegir acorde en la posición del cursor',
					textChords: 'Texto y acordes',
					trash: 'Soltar para eliminar',
					cancel: 'Cancelar',
					accept: 'Aceptar'
				}
			: {
					text: 'Text',
					edit: 'Write text',
					select: 'Select and move',
					chords: 'Insert chords',
					left: 'Move one character left',
					wordLeft: 'Move one word or token left',
					right: 'Move one character right',
					wordRight: 'Move one word or token right',
					annotation: 'Insert inline text above chords',
					chord: 'Insert [] to write a chord',
					target: 'Choose chord at cursor',
					textChords: 'Text and chords',
					trash: 'Release to delete',
					cancel: 'Cancel',
					accept: 'OK'
				}
	);
</script>

{#snippet headerActions()}
	<div
		class="assistant-mode-switch"
		role="group"
		aria-label={$locale === 'es' ? 'Modo de edición' : 'Editing mode'}
	>
		<button
			type="button"
			class:active={mode === 'text'}
			title={ui.edit}
			aria-label={ui.edit}
			aria-pressed={mode === 'text'}
			onclick={() => chooseMode('text')}
		>
			<svg viewBox="0 0 24 24" aria-hidden="true">
				<path d="M5 2h10l4 4v16H5zM15 2v4h4M8 11h8m-4 0v8m-3 0h6" />
			</svg>
		</button>
		<button
			type="button"
			class:active={mode === 'select'}
			title={ui.select}
			aria-label={ui.select}
			aria-pressed={mode === 'select'}
			onclick={() => chooseMode('select')}
		>
			<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 2v18l5-5 3 6 3-1.5-3-6 7-1z" /></svg>
		</button>
		<button
			type="button"
			class:active={mode === 'chord'}
			title={ui.chords}
			aria-label={ui.chords}
			aria-pressed={mode === 'chord'}
			onclick={() => chooseMode('chord')}
		>
			<svg viewBox="0 0 24 24" aria-hidden="true">
				<circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle
					cx="12"
					cy="12"
					r="1"
					fill="currentColor"
				/>
			</svg>
		</button>
	</div>
	<div class="viewer-menu-control assistant-zoom-control">
		<button
			type="button"
			class="viewer-control-button"
			aria-label={`${t($locale, 'zoom')}: ${zoom}%`}
			title={`${t($locale, 'zoom')}: ${zoom}%`}
			aria-expanded={zoomOpen}
			onclick={() => (zoomOpen = !zoomOpen)}
		>
			<Icon name="search" size={20} />
		</button>
		{#if zoomOpen}<TextZoomPopover value={zoom} onChange={onZoomChange} />{/if}
	</div>
{/snippet}

<svelte:window
	onpointerdown={(event) => {
		if (
			zoomOpen &&
			!(event.target instanceof Element && event.target.closest('.assistant-zoom-control'))
		)
			zoomOpen = false;
	}}
/>

<AppDialog
	title={ui.text}
	{headerActions}
	onClose={requestClose}
	onConfirm={saveText}
	contentScroll={false}
	wide
>
	<div class="assistant-text-dialog">
		<div class="assistant-text-tools">
			<button
				type="button"
				title={ui.wordLeft}
				aria-label={ui.wordLeft}
				onclick={() => controller?.moveCursor(-1, 'word')}
			>
				⇤
			</button>
			<button
				type="button"
				title={ui.left}
				aria-label={ui.left}
				onclick={() => controller?.moveCursor(-1, 'character')}
			>
				←
			</button>
			<button
				type="button"
				title={ui.right}
				aria-label={ui.right}
				onclick={() => controller?.moveCursor(1, 'character')}
			>
				→
			</button>
			<button
				type="button"
				title={ui.wordRight}
				aria-label={ui.wordRight}
				onclick={() => controller?.moveCursor(1, 'word')}
			>
				⇥
			</button>
			<button
				type="button"
				title={ui.annotation}
				aria-label={ui.annotation}
				onclick={() => insertToken('[*]', 2)}
			>
				[*]
			</button>
			<button
				type="button"
				title={ui.chord}
				aria-label={ui.chord}
				onclick={() => insertToken('[]', 1, true)}
			>
				[]
			</button>
			<button type="button" title={ui.target} aria-label={ui.target} onclick={() => openPicker()}>
				<svg class="target-icon" viewBox="0 0 24 24" aria-hidden="true">
					<circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle
						cx="12"
						cy="12"
						r="1"
						fill="currentColor"
					/>
				</svg>
			</button>
		</div>
		<DynamicChordRow
			{text}
			{songContent}
			{notation}
			{songKey}
			onChordClick={(chord) => controller?.insertAt(`[${chord}]`, controller.getCursor())}
		/>
		<div class="assistant-editor-wrap">
			<ChordProEditor
				value={text}
				label={ui.textChords}
				{zoom}
				chordCompletionConfig={chordConfig}
				chordOnly
				chordPreviewNotation={notation}
				chordPreviewSongKey={songKey}
				autoFocus
				interactionMode={mode}
				onChordTap={openPicker}
				onTokenDrag={(state) => (drag = state)}
				getTrashZone={() => dropZone}
				onChange={(value) => (text = singleLine ? value.replace(/\s*\n\s*/g, ' ') : value)}
				onReady={(ready) => (controller = ready)}
			/>
		</div>
		<div
			bind:this={dropZone}
			class="trash-zone"
			class:visible={drag !== null}
			class:armed={drag?.edge === 'bottom'}
			aria-hidden="true"
		>
			<Icon name="trash" size={18} />{ui.trash}
		</div>
		<footer>
			<button type="button" onclick={requestClose}>{ui.cancel}</button><button
				type="button"
				class="primary"
				onclick={saveText}
			>
				{ui.accept}
			</button>
		</footer>
	</div>
</AppDialog>
{#if drag}<div class="assistant-token-ghost" style={`left:${drag.x}px;top:${drag.y}px`}>
		{drag.text}
	</div>{/if}
{#if pickerOpen}
	<RadialChordPicker
		{notation}
		{songKey}
		majorExtensions={majorChordExtensions}
		minorExtensions={minorChordExtensions}
		order={chordPickerOrder}
		onCancel={() => {
			pickerOpen = false;
			void tick().then(() => controller?.focus());
		}}
		onSelect={(chord) => {
			pickerOpen = false;
			void tick().then(() => controller?.insertAt(`[${chord}]`, pickerPosition));
		}}
	/>
{/if}
{#if pendingExit}
	<UnsavedChangesDialog
		message={$locale === 'es'
			? 'Hay cambios sin guardar en este texto.'
			: 'There are unsaved changes in this text.'}
		onStay={() => {
			pendingExit = false;
			void tick().then(() => controller?.focus());
		}}
		onLeave={onCancel}
		onSave={saveText}
	/>
{/if}

<style>
	.assistant-text-dialog {
		position: relative;
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
		min-width: 0;
	}
	.assistant-mode-switch {
		display: flex;
		gap: 0.2rem;
	}
	.assistant-mode-switch button {
		display: grid;
		place-items: center;
		min-width: 2rem;
		height: 2rem;
		padding: 0.2rem;
		border: 1px solid transparent;
		background: transparent;
		color: var(--ink);
		font-weight: 700;
	}
	.assistant-mode-switch button.active {
		border-color: var(--accent);
		background: var(--soft);
		color: var(--accent);
	}
	.assistant-mode-switch svg,
	.target-icon {
		width: 1.15rem;
		height: 1.15rem;
		fill: none;
		stroke: currentColor;
		stroke-width: 1.7;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	.assistant-text-tools {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.2rem;
	}
	.assistant-text-tools button {
		min-width: 3rem;
		height: 2.1rem;
		padding: 0.2rem;
		font-size: 0.95rem;
	}
	.assistant-editor-wrap {
		position: relative;
		min-width: 0;
		height: min(22rem, max(8rem, calc(92dvh - 13rem)));
	}
	.assistant-text-dialog :global(.chordpro-editor) {
		height: 100%;
		overflow: hidden;
		border: 0;
	}
	.assistant-text-dialog :global(.chordpro-editor .cm-editor) {
		height: 100%;
		min-height: 0;
		border: 0;
		border-radius: 0;
	}
	.assistant-text-dialog :global(.chordpro-editor .cm-scroller) {
		max-height: none;
		overflow-x: hidden;
		overflow-y: auto;
	}
	.assistant-text-dialog :global(.chordpro-editor .cm-content) {
		min-height: 100%;
	}
	.assistant-text-dialog :global(.chordpro-editor textarea) {
		height: 100%;
		min-height: 0;
		overflow: auto;
		resize: none;
	}
	.assistant-text-dialog :global(.chordpro-editor .cm-editor.cm-focused) {
		outline: 0;
	}
	.assistant-text-dialog :global(.cm-assistant-select .cm-assistant-token) {
		cursor: grab;
	}
	.assistant-text-dialog :global(.cm-assistant-dragging .cm-assistant-token) {
		cursor: grabbing;
	}
	.assistant-text-dialog :global(.cm-assistant-chord) {
		cursor: crosshair;
	}
	.assistant-text-dialog :global(.cm-assistant-token) {
		border-radius: 0.2rem;
		background: color-mix(in srgb, var(--accent) 12%, transparent);
	}
	.assistant-text-dialog :global(.cm-assistant-chord-preview) {
		position: relative;
		display: inline-block;
		padding-top: 1.15em;
		white-space: nowrap;
	}
	.assistant-text-dialog :global(.cm-assistant-chord-preview::before) {
		content: attr(data-chord-preview);
		position: absolute;
		top: 0;
		left: 0;
		max-width: 100%;
		font-size: 0.82em;
		line-height: 1.2;
		font-weight: 700;
		color: var(--accent);
		pointer-events: none;
		user-select: none;
	}
	.assistant-text-dialog :global(.cm-assistant-caret) {
		position: absolute;
		z-index: 4;
		width: 2px;
		background: var(--accent);
		pointer-events: none;
		box-shadow: 0 0 0 1px var(--surface);
	}
	.assistant-text-dialog :global(.cm-assistant-select .cm-cursorLayer),
	.assistant-text-dialog :global(.cm-assistant-chord .cm-cursorLayer) {
		display: none;
	}
	.trash-zone {
		position: absolute;
		z-index: 5;
		left: 0;
		right: 0;
		bottom: 0;
		display: flex;
		justify-content: center;
		align-items: center;
		gap: 0.35rem;
		height: 2.6rem;
		pointer-events: none;
		border: 1px dashed var(--border);
		border-radius: 0.4rem;
		background: var(--surface);
		color: var(--danger);
		visibility: hidden;
	}
	.trash-zone.visible {
		visibility: visible;
	}
	.trash-zone.armed {
		background: var(--danger);
		color: white;
		border-color: var(--danger);
	}
	.assistant-token-ghost {
		position: fixed;
		z-index: 2000;
		transform: translate(-50%, -130%);
		pointer-events: none;
		padding: 0.25rem 0.4rem;
		border: 1px solid var(--accent);
		border-radius: 0.3rem;
		background: var(--surface);
		color: var(--ink);
		box-shadow: 0 8px 20px #0004;
		white-space: nowrap;
	}
	footer {
		display: flex;
		justify-content: flex-end;
		align-items: center;
		gap: 0.4rem;
	}
</style>
