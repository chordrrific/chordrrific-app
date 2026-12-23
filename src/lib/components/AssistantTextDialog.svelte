<script lang="ts">
	import { tick } from 'svelte';
	import AppDialog from './AppDialog.svelte';
	import UnsavedChangesDialog from './UnsavedChangesDialog.svelte';
	import Icon from './Icon.svelte';
	import TextZoomPopover from './TextZoomPopover.svelte';
	import SongTextEditor from './SongTextEditor.svelte';
	import EditorHistoryButtons from './EditorHistoryButtons.svelte';
	import TextEditorModeSwitch from './TextEditorModeSwitch.svelte';
	import { formatAssistantTextFragment } from '#lib/client/assistant-song.js';
	import type {
		AssistantTextInteractionMode,
		ChordProEditorController
	} from '#lib/client/chordpro-codemirror.js';
	import { locale, t } from '#lib/client/i18n.js';
	import { registerAppBackHandler } from '#lib/client/app-back.js';
	import type { Notation } from '#lib/core/viewer-preferences.js';
	import type { MinorChordDisplaySuffix } from '#lib/core/user-preferences.js';
	let {
		value,
		songContentBefore = '',
		songContentAfter = '',
		onSave,
		onCancel,
		zoom = 100,
		onZoomChange,
		notation = 'solfege',
		songKey = '',
		minorChordDisplaySuffix = 'm',
		extensionPosition = 'normal',
		singleLine = false
	} = $props<{
		value: string;
		songContentBefore?: string;
		songContentAfter?: string;
		onSave: (value: string) => void;
		onCancel: () => void;
		zoom?: number;
		onZoomChange: (value: number) => void;
		notation?: Notation;
		songKey?: string;
		minorChordDisplaySuffix?: MinorChordDisplaySuffix;
		extensionPosition?: string;
		singleLine?: boolean;
	}>();
	function initialText() {
		return value;
	}
	let text = $state(initialText());
	let controller = $state.raw<ChordProEditorController | null>(null);
	let history = $state({ canUndo: false, canRedo: false });
	let mode = $state<AssistantTextInteractionMode>('text');
	let zoomOpen = $state(false);
	$effect(() => {
		if (!zoomOpen) return;
		return registerAppBackHandler(() => {
			zoomOpen = false;
			return true;
		}, 100);
	});
	let pendingExit = $state(false);
	let formatError = $state('');
	function requestClose() {
		if (text !== value) pendingExit = true;
		else onCancel();
	}
	function saveText() {
		onSave(text);
	}
	function formatText() {
		try {
			text = formatAssistantTextFragment(text, songKey);
			formatError = '';
		} catch (error) {
			formatError = error instanceof Error ? error.message : String(error);
		}
	}
	function chooseMode(next: AssistantTextInteractionMode) {
		mode = next;
		controller?.setInteractionMode(next);
		controller?.focus();
	}
</script>

<AppDialog
	title={$locale === 'es' ? 'Editar fragmento' : 'Edit fragment'}
	onClose={requestClose}
	onConfirm={saveText}
	contentScroll={false}
	wide
	fullScreenMobile
>
	<div
		class="fragment-editor-dialog"
		onpointerdowncapture={(event) => {
			if (
				zoomOpen &&
				!(event.target instanceof Element && event.target.closest('.fragment-zoom-control'))
			)
				zoomOpen = false;
		}}
	>
		<div class="fragment-editor-heading">
			<TextEditorModeSwitch {mode} onChange={chooseMode} />
			<div class="fragment-editor-heading-actions">
				<EditorHistoryButtons
					canUndo={history.canUndo}
					canRedo={history.canRedo}
					onUndo={() => controller?.undo()}
					onRedo={() => controller?.redo()}
				/>
				<div class="viewer-menu-control fragment-zoom-control">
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
			</div>
		</div>
		<SongTextEditor
			value={text}
			onChange={(next) => (text = singleLine ? next.replace(/\s*\n\s*/g, ' ') : next)}
			label={$locale === 'es' ? 'Texto y acordes' : 'Text and chords'}
			fragment
			songContent={`${songContentBefore}${text}${songContentAfter}`}
			completeSongContent
			{notation}
			{songKey}
			{minorChordDisplaySuffix}
			{extensionPosition}
			{zoom}
			bind:mode
			autoFocus
			onHistoryChange={(state) => (history = state)}
			onReady={(ready) => (controller = ready)}
		/>
		{#if formatError}<p class="error" role="alert">{formatError}</p>{/if}
		<footer class="actions dialog-actions fragment-editor-actions">
			<button type="button" class="secondary" onclick={formatText}>
				{t($locale, 'formatSong')}
			</button>
			<div class="actions dialog-actions-main">
				<button type="button" onclick={requestClose}>{t($locale, 'cancel')}</button>
				<button type="button" class="primary" onclick={saveText}>{t($locale, 'save')}</button>
			</div>
		</footer>
	</div>
</AppDialog>
{#if pendingExit}<UnsavedChangesDialog
		message={$locale === 'es'
			? 'Hay cambios sin guardar en este texto.'
			: 'There are unsaved changes in this text.'}
		onStay={() => {
			pendingExit = false;
			void tick().then(() => controller?.focus());
		}}
		onLeave={onCancel}
		onSave={saveText}
	/>{/if}

<style>
	.fragment-editor-dialog {
		display: flex;
		flex-direction: column;
		gap: 0.65rem;
		min-width: 0;
		height: min(38rem, calc(92dvh - 7rem));
	}
	.fragment-editor-heading {
		display: flex;
		justify-content: space-between;
		align-items: center;
		flex: none;
	}
	.fragment-editor-heading-actions {
		display: flex;
		align-items: center;
		gap: 0.35rem;
	}
	.fragment-editor-dialog :global(.song-text-editor-shared) {
		flex: 1;
		min-height: 0;
	}
	.fragment-editor-actions {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 0.5rem;
		flex: none;
	}
	.fragment-editor-actions > div {
		display: flex;
		gap: 0.4rem;
	}
	@media (max-width: 800px) {
		.fragment-editor-dialog {
			height: calc(100dvh - 6.5rem);
		}
		.fragment-editor-actions {
			flex-wrap: wrap;
		}
	}
</style>
