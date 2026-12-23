<script lang="ts">
	import { tick } from 'svelte';
	import ChordProEditor from './ChordProEditor.svelte';
	import CarouselChordPicker from './CarouselChordPicker.svelte';
	import DynamicChordRow from './DynamicChordRow.svelte';
	import Icon from './Icon.svelte';
	import type {
		AssistantTextInteractionMode,
		AssistantTokenDragState,
		ChordProEditorController
	} from '#lib/client/chordpro-codemirror.js';
	import { defaultChordCompletionConfig } from '#lib/client/chord-completion.js';
	import { locale } from '#lib/client/i18n.js';
	import type { Notation } from '#lib/core/viewer-preferences.js';
	import type { MinorChordDisplaySuffix } from '#lib/core/user-preferences.js';

	let {
		value,
		onChange,
		label,
		fragment = false,
		songContent = '',
		completeSongContent = false,
		notation,
		songKey = '',
		minorChordDisplaySuffix = 'm',
		extensionPosition = 'normal',
		zoom = 100,
		mode = $bindable('text'),
		onReady,
		onHistoryChange,
		initialCursor,
		initialScrollTop = 0,
		onScroll,
		autoFocus = false
	} = $props<{
		value: string;
		onChange: (value: string) => void;
		label: string;
		fragment?: boolean;
		songContent?: string;
		completeSongContent?: boolean;
		notation: Notation;
		songKey?: string;
		minorChordDisplaySuffix?: MinorChordDisplaySuffix;
		extensionPosition?: string;
		zoom?: number;
		mode?: AssistantTextInteractionMode;
		onReady?: (controller: ChordProEditorController | null) => void;
		onHistoryChange?: (state: { canUndo: boolean; canRedo: boolean }) => void;
		initialCursor?: number;
		initialScrollTop?: number;
		onScroll?: (scrollTop: number) => void;
		autoFocus?: boolean;
	}>();
	let controller = $state.raw<ChordProEditorController | null>(null);
	let pickerOpen = $state(false);
	let pickerPosition = $state(0);
	let drag = $state<AssistantTokenDragState | null>(null);
	let chordDragTooltip = $state<{ label: string; x: number; y: number } | null>(null);
	let trashZone: HTMLDivElement;
	let chordConfig = $derived({
		...defaultChordCompletionConfig,
		primaryNotation:
			notation === 'symbol' || notation === 'number' || notation === 'roman'
				? ('symbol' as const)
				: ('solfege' as const)
	});
	let ui = $derived(
		$locale === 'es'
			? {
					left: 'Mover un carácter a la izquierda',
					wordLeft: 'Mover una palabra o elemento a la izquierda',
					right: 'Mover un carácter a la derecha',
					wordRight: 'Mover una palabra o elemento a la derecha',
					annotation: 'Añadir texto en línea con acordes',
					chord: 'Insertar [] para escribir un acorde',
					music: 'Elegir acorde en la posición del cursor',
					trash: 'Soltar para eliminar'
				}
			: {
					left: 'Move one character left',
					wordLeft: 'Move one word or token left',
					right: 'Move one character right',
					wordRight: 'Move one word or token right',
					annotation: 'Insert inline text above chords',
					chord: 'Insert [] to write a chord',
					music: 'Choose chord at cursor',
					trash: 'Release to delete'
				}
	);
	function chooseTextMode() {
		mode = 'text';
		controller?.setInteractionMode('text');
	}
	function insertToken(token: string, offset: number, complete = false) {
		chooseTextMode();
		controller?.insert(token, offset);
		if (complete) controller?.showChordCompletion();
	}
	function openPicker(position = controller?.getCursor() ?? 0) {
		pickerPosition = position;
		pickerOpen = true;
	}
	function chordDrag({
		chord,
		label,
		x,
		y,
		release
	}: {
		chord: string;
		label: string;
		x: number;
		y: number;
		release: boolean;
	}) {
		if (x < 0 || y < 0) {
			chordDragTooltip = null;
			controller?.clearInsertionPreview();
			return;
		}
		chordDragTooltip = release ? null : { label, x, y };
		const position = controller?.previewInsertionAt(x, y);
		if (release) {
			controller?.clearInsertionPreview();
			if (position !== null && position !== undefined) controller?.insertAt(`[${chord}]`, position);
		}
	}
</script>

<div class="song-text-editor-shared" class:fragment>
	<DynamicChordRow
		text={value}
		{songContent}
		{completeSongContent}
		{notation}
		{songKey}
		{minorChordDisplaySuffix}
		{extensionPosition}
		onChordClick={(chord) => controller?.insertAt(`[${chord}]`, controller.getCursor())}
		onChordDrag={chordDrag}
	/>
	<div
		class="song-text-tools"
		data-tour="text-tools"
		role="toolbar"
		aria-label={$locale === 'es' ? 'Herramientas de texto' : 'Text tools'}
	>
		<div class="cursor-tools">
			<button
				type="button"
				title={ui.wordLeft}
				aria-label={ui.wordLeft}
				onclick={() => controller?.moveCursor(-1, 'word')}
			>
				<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4v16M20 12H7m6-6-6 6 6 6" /></svg>
			</button>
			<button
				type="button"
				title={ui.left}
				aria-label={ui.left}
				onclick={() => controller?.moveCursor(-1, 'character')}
			>
				<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12H5m6-6-6 6 6 6" /></svg>
			</button>
			<button
				type="button"
				title={ui.right}
				aria-label={ui.right}
				onclick={() => controller?.moveCursor(1, 'character')}
			>
				<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h15m-6-6 6 6-6 6" /></svg>
			</button>
			<button
				type="button"
				title={ui.wordRight}
				aria-label={ui.wordRight}
				onclick={() => controller?.moveCursor(1, 'word')}
			>
				<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 4v16M4 12h13m-6-6 6 6-6 6" /></svg>
			</button>
		</div>
		<div class="insert-tools">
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
				［］
			</button>
			<button
				type="button"
				title={ui.music}
				aria-label={ui.music}
				data-tour="open-chord-picker"
				onclick={() => openPicker()}
			>
				<Icon name="music" size={21} />
			</button>
		</div>
	</div>
	<div class="shared-editor-frame" data-tour="text-frame">
		<ChordProEditor
			{value}
			{fragment}
			{label}
			{zoom}
			{initialCursor}
			{initialScrollTop}
			{onScroll}
			{autoFocus}
			chordCompletionConfig={chordConfig}
			chordPreviewNotation={notation === 'hidden' ? 'symbol' : notation}
			chordPreviewSongKey={songKey}
			chordPreviewMinorChordDisplaySuffix={minorChordDisplaySuffix}
			chordPreviewExtensionPosition={extensionPosition}
			interactionMode={mode}
			onInteractionModeChange={(next) => (mode = next)}
			{onHistoryChange}
			onTokenDrag={(state) => (drag = state)}
			getTrashZone={() => trashZone}
			{onChange}
			onReady={(ready) => {
				controller = ready;
				onReady?.(ready);
			}}
		/>
	</div>
	<div
		bind:this={trashZone}
		class="shared-trash-zone"
		class:visible={drag !== null}
		class:armed={drag?.edge === 'bottom'}
		aria-hidden="true"
	>
		<Icon name="trash" size={18} />{ui.trash}
	</div>
</div>
{#if drag}<div class="shared-token-ghost" style={`left:${drag.x}px;top:${drag.y}px`}>
		{drag.text}
	</div>{/if}
{#if chordDragTooltip}<div
		class="shared-token-ghost"
		style={`left:${chordDragTooltip.x}px;top:${chordDragTooltip.y}px`}
	>
		{chordDragTooltip.label}
	</div>{/if}
{#if pickerOpen}
	<CarouselChordPicker
		{notation}
		{songKey}
		{minorChordDisplaySuffix}
		{extensionPosition}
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

<style>
	.song-text-editor-shared {
		position: relative;
		display: grid;
		grid-template-rows: auto auto minmax(0, 1fr);
		gap: 0.55rem;
		min-width: 0;
		min-height: 0;
		height: 100%;
	}
	.shared-editor-frame {
		min-width: 0;
		min-height: 0;
	}
	.shared-editor-frame :global(.chordpro-editor),
	.shared-editor-frame :global(.cm-editor) {
		height: 100%;
		min-height: 0;
	}
	.shared-editor-frame :global(.cm-scroller) {
		max-height: none;
		overflow-y: auto;
	}
	.shared-editor-frame :global(.chordpro-editor textarea) {
		height: 100%;
		min-height: 0;
		resize: none;
	}
	.song-text-tools {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.35rem;
		min-width: 0;
	}
	.cursor-tools,
	.insert-tools {
		display: flex;
		align-items: center;
		gap: 0.1rem;
	}
	.song-text-tools button {
		display: grid;
		place-items: center;
		flex: none;
		width: clamp(2.1rem, 8vw, 2.8rem);
		height: 2.3rem;
		padding: 0;
		border: 0;
		background: transparent;
		color: var(--ink);
		font-size: 1.35rem;
		font-weight: 900;
	}
	.song-text-tools button:hover {
		color: var(--accent);
		background: var(--soft);
	}
	.song-text-tools button:disabled {
		opacity: 0.4;
		cursor: not-allowed;
	}
	.cursor-tools svg {
		width: 1.25rem;
		height: 1.25rem;
		fill: none;
		stroke: currentColor;
		stroke-width: 2.8;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	.insert-tools button {
		font-size: 1.15rem;
	}
	.shared-editor-frame :global(.cm-assistant-chord-token) {
		position: relative;
		display: inline-block;
		padding-top: 1.15em;
		white-space: nowrap;
	}
	.shared-editor-frame :global(.cm-assistant-chord-preview) {
		position: relative;
		display: inline-block;
		width: 0;
		height: 0;
		vertical-align: baseline;
		pointer-events: none;
		user-select: none;
	}
	.shared-editor-frame :global(.cm-assistant-chord-preview-label) {
		position: absolute;
		bottom: 1.15em;
		left: 0;
		font-size: 0.82em;
		line-height: 1.2;
		font-weight: 700;
		color: var(--accent);
		white-space: nowrap;
	}
	.shared-editor-frame :global(.cm-assistant-caret) {
		position: absolute;
		z-index: 4;
		width: 3px;
		background: var(--accent);
		pointer-events: none;
		box-shadow: 0 0 0 1px var(--surface);
	}
	.shared-editor-frame :global(.cm-assistant-token) {
		border-radius: 0.2rem;
		background: color-mix(in srgb, var(--accent) 12%, transparent);
	}
	.shared-editor-frame :global(.cm-assistant-select .cm-assistant-token) {
		cursor: grab;
	}
	.shared-editor-frame :global(.cm-assistant-dragging .cm-assistant-token) {
		cursor: grabbing;
	}
	.shared-editor-frame :global(.cm-assistant-select .cm-cursorLayer) {
		display: none;
	}
	.shared-editor-frame :global(.cm-assistant-select) {
		-webkit-touch-callout: none;
	}
	.shared-editor-frame :global(.cm-line-selector) {
		width: 1.35rem;
		background: color-mix(in srgb, var(--accent) 5%, var(--surface));
		touch-action: none;
	}
	.shared-editor-frame :global(.cm-editor:not(.cm-assistant-select) .cm-line-selector) {
		display: none;
	}
	.shared-editor-frame :global(.cm-line-select-dot) {
		display: grid;
		place-items: center;
		width: 1.25rem;
		height: 1.5rem;
		color: var(--muted);
		font-size: 0.72rem;
		cursor: pointer;
	}
	.shared-editor-frame :global(.cm-line-select-dot.active) {
		color: var(--accent);
		font-size: 0.95rem;
	}
	.shared-editor-frame :global(.cm-selected-text-line) {
		background: color-mix(in srgb, var(--accent) 16%, transparent);
	}
	.shared-trash-zone {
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
	.shared-trash-zone.visible {
		visibility: visible;
	}
	.shared-trash-zone.armed {
		background: var(--danger);
		color: white;
		border-color: var(--danger);
	}
	.shared-token-ghost {
		position: fixed;
		z-index: 1000;
		transform: translate(0.75rem, 0.75rem);
		max-width: min(80vw, 25rem);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		padding: 0.2rem 0.4rem;
		border-radius: 0.35rem;
		background: var(--surface);
		color: var(--accent);
		box-shadow: 0 4px 15px #0004;
		pointer-events: none;
	}
	@media (max-width: 600px) {
		.song-text-tools {
			gap: 0.1rem;
			flex-wrap: wrap;
		}
		.song-text-tools button {
			width: clamp(1.95rem, 12vw, 2.5rem);
		}
	}
</style>
