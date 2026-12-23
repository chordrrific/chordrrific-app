<script lang="ts">
	import { onMount } from 'svelte';
	import type {
		AssistantTextInteractionMode,
		AssistantTokenDragState,
		ChordProEditorController
	} from '#lib/client/chordpro-codemirror.js';
	import {
		defaultChordCompletionConfig,
		type ChordCompletionConfig
	} from '#lib/client/chord-completion.js';
	import type { Notation } from '#lib/core/viewer-preferences.js';
	import type { MinorChordDisplaySuffix } from '#lib/core/user-preferences.js';

	let {
		value,
		onChange,
		label,
		initialCursor,
		autoFocus = false,
		zoom = 100,
		chordCompletionConfig = defaultChordCompletionConfig,
		fragment = false,
		chordPreviewNotation = 'hidden',
		chordPreviewSongKey = '',
		chordPreviewMinorChordDisplaySuffix = 'm',
		chordPreviewExtensionPosition = 'normal',
		interactionMode = 'text',
		onInteractionModeChange,
		onHistoryChange,
		onTokenDrag,
		getTrashZone,
		onReady,
		initialScrollTop = 0,
		onScroll
	} = $props<{
		value: string;
		onChange: (value: string) => void;
		label: string;
		initialCursor?: number;
		autoFocus?: boolean;
		zoom?: number;
		chordCompletionConfig?: ChordCompletionConfig;
		fragment?: boolean;
		chordPreviewNotation?: Notation;
		chordPreviewSongKey?: string;
		chordPreviewMinorChordDisplaySuffix?: MinorChordDisplaySuffix;
		chordPreviewExtensionPosition?: string;
		interactionMode?: AssistantTextInteractionMode;
		onInteractionModeChange?: (mode: AssistantTextInteractionMode) => void;
		onHistoryChange?: (state: { canUndo: boolean; canRedo: boolean }) => void;
		onTokenDrag?: (state: AssistantTokenDragState | null) => void;
		getTrashZone?: () => HTMLElement | undefined;
		onReady?: (controller: ChordProEditorController | null) => void;
		initialScrollTop?: number;
		onScroll?: (scrollTop: number) => void;
	}>();
	let host: HTMLDivElement;
	let controller = $state.raw<ChordProEditorController | null>(null);
	let loadError = $state(false);
	function trackScroll(node: HTMLElement) {
		node.scrollTop = initialScrollTop;
		const report = () => onScroll?.(node.scrollTop);
		node.addEventListener('scroll', report);
		return { destroy: () => node.removeEventListener('scroll', report) };
	}

	onMount(() => {
		let active = true;
		let stopTracking: (() => void) | undefined;
		void import('#lib/client/chordpro-codemirror.js')
			.then(({ createChordProEditor }) => {
				if (active) {
					controller = createChordProEditor(host, value, onChange, label, chordCompletionConfig, {
						initialCursor,
						autoFocus,
						fragment,
						chordPreview: {
							notation: chordPreviewNotation,
							songKey: chordPreviewSongKey,
							minorChordDisplaySuffix: chordPreviewMinorChordDisplaySuffix,
							extensionPosition: chordPreviewExtensionPosition
						},
						interactionMode,
						onInteractionModeChange,
						onHistoryChange,
						onTokenDrag,
						getTrashZone
					});
					onReady?.(controller);
					const scroller = host.querySelector<HTMLElement>('.cm-scroller');
					if (scroller) stopTracking = trackScroll(scroller).destroy;
				}
			})
			.catch(() => {
				loadError = true;
			});
		return () => {
			active = false;
			stopTracking?.();
			controller?.destroy();
			onReady?.(null);
		};
	});

	$effect(() => {
		controller?.setValue(value);
		controller?.setLabel(label);
		controller?.setChordCompletionConfig(chordCompletionConfig);
		controller?.setChordPreview(
			chordPreviewNotation,
			chordPreviewSongKey,
			chordPreviewMinorChordDisplaySuffix,
			chordPreviewExtensionPosition
		);
		controller?.setInteractionMode(interactionMode);
	});
	function focusFallback(node: HTMLTextAreaElement) {
		if (!autoFocus) return;
		node.focus();
		const cursor = Math.max(0, Math.min(initialCursor ?? 0, value.length));
		node.setSelectionRange(cursor, cursor);
	}
</script>

<div class="chordpro-editor" bind:this={host} style={`--editor-zoom: ${zoom / 100}`}>
	{#if loadError}
		<textarea
			{value}
			readonly={interactionMode !== 'text'}
			inputmode={interactionMode === 'text' ? 'text' : 'none'}
			use:trackScroll
			use:focusFallback
			oninput={(event) => onChange(event.currentTarget.value)}
			spellcheck="false"
			aria-label={label}></textarea>
	{/if}
</div>
