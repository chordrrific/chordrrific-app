<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { registerAppBackHandler } from '#lib/client/app-back.js';
	import { preventChordOverlap } from '#lib/client/chord-layout.js';
	import { chordDiagramShapes, type ChordDiagramInstrument } from '#lib/client/chord-diagrams.js';
	import type { ChordDiagramShape } from '#lib/client/chord-diagram-types.js';
	import { generalToneOffset } from '#lib/client/viewer-defaults.js';
	import { blockLabelMarginTop, blockLayoutVariables } from '#lib/client/block-layout.js';
	import {
		displayChorusReferenceLabel,
		displaySectionLabel,
		numberPreviewBlocks
	} from '#lib/client/automatic-numbering.js';
	import { defaultUserPreferences, type UserPreferences } from '#lib/core/user-preferences.js';
	import { viewerStyleVariables, type BlockStyleKey } from '#lib/core/viewer-styles.js';
	import {
		resolvePresentationScrollTop,
		type PresentationScroll,
		type PresentationView
	} from '#lib/core/presentation.js';
	import { initViewerZoom, setViewerZoom, viewerZoom } from '#lib/client/viewer-zoom.js';
	import { locale, t } from '#lib/client/i18n.js';
	import type { Song } from '#lib/client/types.js';
	import {
		chorusModes,
		chordsModes,
		chordsSizeRange,
		resolveSongViewerPins,
		viewerInstruments,
		viewerNotations,
		type ChordsMode,
		type ChordsRows,
		type SongViewerPinUpdate,
		type ViewerPinContext,
		type ViewerInstrument
	} from '#lib/core/viewer-preferences.js';
	import { rowsToSlider, sliderToRows } from '#lib/client/chord-list.js';
	import {
		nextTextBlockSourceIndex,
		renderSongPreview,
		type ChorusMode,
		type Notation,
		type PreviewPart,
		type PreviewTranspose
	} from '#lib/client/song-preview.js';
	import {
		accidentalForOffset,
		chromaticTones,
		offsetForTone,
		toneLabel,
		transposeSongKey
	} from '#lib/client/viewer-music.js';
	import SongLine from './SongLine.svelte';
	import ChordDiagramDialog from './ChordDiagramDialog.svelte';
	import ChordList from './ChordList.svelte';
	import HighlightedText from './HighlightedText.svelte';
	import CommentContent from './CommentContent.svelte';
	import Icon from './Icon.svelte';
	import TextZoomPopover from './TextZoomPopover.svelte';

	let {
		song,
		context = null,
		contextPins = null,
		onPinChange,
		onNotationChange,
		initialNotation,
		query = '',
		preferences = defaultUserPreferences,
		readOnly = false,
		presentationAction,
		presentationEndAction,
		presentationAdvanceAction,
		presentationStatus,
		presentationOnly = false,
		presentationView,
		presentationRevision,
		onPresentationReady,
		onViewStateChange
	} = $props<{
		song: Song;
		context?: ViewerPinContext | null;
		contextPins?: SongViewerPinUpdate | null;
		onPinChange: (patch: SongViewerPinUpdate, context: ViewerPinContext | null) => Promise<boolean>;
		onNotationChange?: (notation: Notation) => void;
		initialNotation?: Notation;
		query?: string;
		preferences?: Omit<UserPreferences, 'extensionPosition'> & { extensionPosition: string };
		readOnly?: boolean;
		presentationAction?:
			| { kind: 'start'; onClick: () => void }
			| { kind: 'control'; pressed: boolean; onClick: () => void };
		presentationEndAction?: () => void;
		presentationAdvanceAction?: { onClick: () => void; disabled: boolean };
		presentationStatus?: 'offline' | 'pending' | 'applied';
		presentationOnly?: boolean;
		presentationView?: PresentationView;
		presentationRevision?: number;
		onPresentationReady?: (revision: number) => void;
		onViewStateChange?: (view: PresentationView) => void;
	}>();
	let content = $derived(song.content);
	function layoutStyle(
		key: BlockStyleKey,
		top: number,
		bottom: number,
		inlineComment = false,
		attachedLabel = false
	): string {
		return blockLayoutVariables(
			preferences.viewerStyles.light[key],
			key,
			top,
			bottom,
			inlineComment,
			attachedLabel
		);
	}
	function attachedLabelStyle(key: BlockStyleKey, top: number): string {
		return blockLabelMarginTop(preferences.viewerStyles.light[key], top);
	}
	const viewerId = $props.id();
	let notation = $state<Notation>(defaultUserPreferences.defaultNotation);
	let notationInitialized = $state(false);
	let instrument = $state<ViewerInstrument>(defaultUserPreferences.defaultInstrument);
	let instrumentInitialized = $state(false);
	let chorusDisplay = $state<ChorusMode>('label');
	let chordsMode = $state<ChordsMode>('hidden');
	let chordsSize = $state(defaultUserPreferences.defaultChordsSize);
	let chordsRows = $state<ChordsRows>(defaultUserPreferences.defaultChordsRows);
	let chordsScrollGlow = $state(defaultUserPreferences.defaultChordsScrollGlow);
	let pinContextSelected = $state(false);
	let selectedPins = $derived(context && pinContextSelected ? contextPins : song);
	let effectivePins = $derived(resolveSongViewerPins(song, contextPins));
	let chordsPinned = $derived(
		effectivePins.pinnedChordsMode !== null ||
			effectivePins.pinnedChordsSize !== null ||
			effectivePins.pinnedChordsRows !== null ||
			effectivePins.pinnedChordsScrollGlow !== null
	);
	let semitones = $state(0);
	let toneInitialized = $state(false);
	let pinBusy = $state(false);
	let inlineChordShapes = $state<ChordDiagramShape[][]>([]);
	let inlineShapesRequest = 0;
	let referenceModes = $state<{ content: string | null; modes: Record<number, ChorusMode> }>({
		content: null,
		modes: {}
	});
	let library = $state.raw<typeof import('chordsheetjs') | null>(null);
	let loadError = $state<string | null>(null);
	let openMenu = $state<
		'transpose' | 'notation' | 'instrument' | 'chorus' | 'chords' | 'zoom' | null
	>(null);
	let chordDialog = $state<{
		label: string;
		symbol: string;
		shapes: ChordDiagramShape[];
		loading: boolean;
	} | null>(null);
	let chordDialogRequest = 0;
	let returnReference = $state<{ sourceIndex: number; targetSourceIndex: number } | null>(null);
	let pendingChorusFrame: number | null = null;
	let chorusNavigation = 0;
	let viewerElement = $state<HTMLElement | null>(null);
	let zoomButtonElement = $state<HTMLButtonElement | null>(null);
	let zoomPopoverTop = $state(0);
	let wheelGestureUntil = 0;
	let touchStartY: number | null = null;
	let viewerReady = $state(false);
	let scrollState = $state<PresentationScroll>({
		blockId: null,
		offsetRatio: 0,
		fallbackRatio: 0
	});
	let lastEmittedView = '';
	let scrollApplySequence = 0;
	const notationLabels = {
		symbol: 'letters',
		solfege: 'solfege',
		'special-solfege': 'specialSolfege',
		number: 'nashville',
		roman: 'roman',
		hidden: 'hiddenNotation'
	} as const;
	const instrumentLabels = {
		guitar: 'guitar',
		ukulele: 'ukulele',
		piano: 'piano'
	} as const;
	const instrumentBadges = { guitar: 'G', ukulele: 'U', piano: 'P' } as const;
	const chordsModeLabels = {
		hidden: 'chordsHidden',
		above: 'chordsAbove',
		below: 'chordsBelow'
	} as const;

	onMount(() => {
		pinContextSelected = localStorage.getItem('chordrrific-pin-context') === 'true';
		const unregisterBack = registerAppBackHandler(() => {
			if (!openMenu) return false;
			openMenu = null;
			return true;
		}, 20);
		initViewerZoom();
		chorusDisplay = effectivePins.pinnedChorusMode ?? preferences.defaultChorusMode;
		chordsMode = effectivePins.pinnedChordsMode ?? preferences.defaultChordsMode;
		chordsSize = effectivePins.pinnedChordsSize ?? preferences.defaultChordsSize;
		chordsRows = effectivePins.pinnedChordsRows ?? preferences.defaultChordsRows;
		chordsScrollGlow = effectivePins.pinnedChordsScrollGlow ?? preferences.defaultChordsScrollGlow;
		viewerReady = true;
		void import('chordsheetjs')
			.then((chordSheet) => {
				library = chordSheet;
			})
			.catch((cause: unknown) => {
				loadError = cause instanceof Error ? cause.message : String(cause);
			});
		return () => {
			unregisterBack();
			if (pendingChorusFrame !== null) cancelAnimationFrame(pendingChorusFrame);
		};
	});

	let activeReferenceModes = $derived(
		referenceModes.content === content ? referenceModes.modes : {}
	);
	let shownSemitones = $derived(
		presentationOnly && presentationView ? presentationView.semitones : semitones
	);
	let shownNotation = $derived(
		presentationOnly && presentationView ? presentationView.notation : notation
	);
	let shownInstrument = $derived(
		presentationOnly && presentationView ? presentationView.instrument : instrument
	);
	let shownChorusMode = $derived(
		presentationOnly && presentationView ? presentationView.chorusMode : chorusDisplay
	);
	let shownReferenceModes = $derived(
		presentationOnly && presentationView ? presentationView.referenceModes : activeReferenceModes
	);
	let shownChordsMode = $derived(
		presentationOnly && presentationView ? presentationView.chordsMode : chordsMode
	);
	let shownChordsSize = $derived(
		presentationOnly && presentationView ? presentationView.chordsSize : chordsSize
	);
	let shownChordsRows = $derived(
		presentationOnly && presentationView ? presentationView.chordsRows : chordsRows
	);
	let shownChordsScrollGlow = $derived(
		presentationOnly && presentationView ? presentationView.chordsScrollGlow : chordsScrollGlow
	);
	let shownZoom = $derived(
		presentationOnly && presentationView ? presentationView.zoom : $viewerZoom
	);
	let shownQuery = $derived(presentationOnly && presentationView ? presentationView.query : query);
	let musicDisplay = $derived({
		accidental: accidentalForOffset(preferences.accidentalMode, shownSemitones),
		accidentalMode: preferences.accidentalMode,
		minorChordDisplaySuffix: preferences.minorChordDisplaySuffix
	});
	let originalMusicDisplay = $derived({
		accidental: accidentalForOffset(preferences.accidentalMode, 0),
		minorChordDisplaySuffix: preferences.minorChordDisplaySuffix
	});
	let preview = $derived(
		library
			? renderSongPreview(
					library,
					content,
					shownNotation,
					shownSemitones,
					shownChorusMode,
					{ markerTemplate: preferences.bisMarkerTemplate },
					shownReferenceModes,
					musicDisplay,
					preferences
				)
			: null
	);
	let blockNumbers = $derived(numberPreviewBlocks(preview?.blocks ?? []));
	let hasChords = $derived(preview?.hasChords ?? false);
	let hasChorusReferences = $derived(preview?.hasChorusReferences ?? false);
	let originalKey = $derived(preview?.originalKey ?? null);
	let currentKey = $derived(preview?.currentKey ?? null);
	let tones = $derived(
		originalKey
			? chromaticTones(originalKey, shownNotation, musicDisplay, preferences.accidentalMode)
			: []
	);
	function isTonePinned(offset: number): boolean {
		return (
			originalKey !== null &&
			selectedPins?.pinnedTone === transposeSongKey(originalKey, offset).pitchClass
		);
	}
	$effect(() => {
		if (!notationInitialized) {
			notation = initialNotation ?? effectivePins.pinnedNotation ?? preferences.defaultNotation;
			notationInitialized = true;
		}
	});
	$effect(() => {
		if (notationInitialized) onNotationChange?.(notation);
	});
	$effect(() => {
		if (!instrumentInitialized) {
			instrument = effectivePins.pinnedInstrument ?? preferences.defaultInstrument;
			instrumentInitialized = true;
		}
	});

	$effect(() => {
		if (!toneInitialized && originalKey) {
			semitones =
				effectivePins.pinnedTone === null
					? generalToneOffset(originalKey)
					: offsetForTone(originalKey, effectivePins.pinnedTone);
			toneInitialized = true;
		}
	});

	function visibleBlocks(viewer: HTMLElement) {
		const viewerTop = viewer.getBoundingClientRect().top;
		return [...viewer.querySelectorAll<HTMLElement>('[data-presentation-block]')].map(
			(element) => ({
				id: element.dataset.presentationBlock ?? '',
				top: element.getBoundingClientRect().top - viewerTop + viewer.scrollTop,
				height: element.getBoundingClientRect().height
			})
		);
	}

	function captureScroll(): void {
		if (presentationOnly || !viewerElement) return;
		const maximum = Math.max(0, viewerElement.scrollHeight - viewerElement.clientHeight);
		const current = viewerElement.scrollTop;
		const blocks = visibleBlocks(viewerElement);
		const first = [...blocks].reverse().find((block) => block.top <= current + 1);
		scrollState = {
			blockId: first?.id ?? null,
			offsetRatio: first
				? Math.min(1, Math.max(0, (current - first.top) / Math.max(1, first.height)))
				: 0,
			fallbackRatio: maximum > 0 ? Math.min(1, Math.max(0, current / maximum)) : 0
		};
	}
	function canAdvancePresentation(): boolean {
		return (
			!presentationOnly &&
			presentationAction?.kind === 'control' &&
			presentationAction.pressed &&
			Boolean(presentationAdvanceAction && !presentationAdvanceAction.disabled)
		);
	}
	function viewerAtBottom(): boolean {
		if (!viewerElement) return false;
		return (
			viewerElement.scrollTop >=
			Math.max(0, viewerElement.scrollHeight - viewerElement.clientHeight) - 1
		);
	}
	function handlePresentationWheel(event: WheelEvent): void {
		if (!canAdvancePresentation() || event.deltaY <= 0 || !viewerAtBottom()) return;
		const now = Date.now();
		if (now < wheelGestureUntil) {
			wheelGestureUntil = now + 250;
			return;
		}
		wheelGestureUntil = now + 250;
		presentationAdvanceAction?.onClick();
	}
	function handlePresentationTouchStart(event: TouchEvent): void {
		touchStartY = event.touches[0]?.clientY ?? null;
	}
	function handlePresentationTouchEnd(event: TouchEvent): void {
		const endY = event.changedTouches[0]?.clientY;
		if (
			touchStartY !== null &&
			endY !== undefined &&
			touchStartY - endY > 24 &&
			canAdvancePresentation() &&
			viewerAtBottom()
		) {
			presentationAdvanceAction?.onClick();
		}
		touchStartY = null;
	}
	function positionZoomPopover(): void {
		if (!zoomButtonElement) return;
		zoomPopoverTop = zoomButtonElement.getBoundingClientRect().bottom + 6;
	}
	function toggleZoomPopover(): void {
		const opening = openMenu !== 'zoom';
		openMenu = opening ? 'zoom' : null;
		if (opening) positionZoomPopover();
	}
	$effect(() => {
		if (presentationOnly || !viewerElement || !preview) return;
		void tick().then(captureScroll);
	});

	$effect(() => {
		if (
			presentationOnly ||
			!onViewStateChange ||
			!viewerReady ||
			!library ||
			!preview ||
			!notationInitialized ||
			!instrumentInitialized ||
			(originalKey !== null && !toneInitialized) ||
			pinBusy
		) {
			return;
		}
		const view: PresentationView = {
			semitones,
			notation,
			instrument,
			chorusMode: chorusDisplay,
			referenceModes: activeReferenceModes,
			chordsMode,
			chordsSize,
			chordsRows,
			chordsScrollGlow,
			zoom: $viewerZoom,
			query,
			scroll: scrollState
		};
		const signature = JSON.stringify(view);
		if (signature === lastEmittedView) return;
		lastEmittedView = signature;
		onViewStateChange(view);
	});

	$effect(() => {
		if (!presentationOnly || !presentationView || !viewerElement || (!preview && !loadError))
			return;
		const anchor = presentationView.scroll;
		const revision = presentationRevision;
		const sequence = ++scrollApplySequence;
		void tick().then(() => {
			if (sequence !== scrollApplySequence || !viewerElement) return;
			const maximum = Math.max(0, viewerElement.scrollHeight - viewerElement.clientHeight);
			viewerElement.scrollTop = resolvePresentationScrollTop(
				anchor,
				visibleBlocks(viewerElement),
				maximum,
				viewerElement.clientHeight
			);
			if (revision !== undefined) {
				requestAnimationFrame(() => {
					if (sequence === scrollApplySequence) onPresentationReady?.(revision);
				});
			}
		});
	});

	async function savePin(patch: SongViewerPinUpdate): Promise<boolean> {
		if (pinBusy) return false;
		pinBusy = true;
		try {
			const saved = await onPinChange(patch, context && pinContextSelected ? context : null);
			await tick();
			return saved;
		} finally {
			pinBusy = false;
		}
	}

	function selectPinContext(enabled: boolean) {
		pinContextSelected = enabled;
		localStorage.setItem('chordrrific-pin-context', String(enabled));
	}

	function pinActionLabel(pinned: boolean): string {
		if (pinned) return t($locale, 'unpinSetting');
		return context && pinContextSelected
			? `${t($locale, 'pinFor')} ${context.name}`
			: t($locale, 'pinSetting');
	}

	async function toggleTonePin(offset: number) {
		if (!originalKey) return;
		const target = transposeSongKey(originalKey, offset).pitchClass;
		const unpinning = selectedPins?.pinnedTone === target;
		const previous = semitones;
		if (!unpinning) semitones = offset;
		const saved = await savePin({ pinnedTone: unpinning ? null : target });
		if (!saved && semitones === offset) {
			semitones = previous;
		} else if (saved && unpinning) {
			semitones =
				effectivePins.pinnedTone === null
					? generalToneOffset(originalKey)
					: offsetForTone(originalKey, effectivePins.pinnedTone);
		}
	}

	async function toggleNotationPin(mode: Notation) {
		const unpinning = selectedPins?.pinnedNotation === mode;
		const previous = notation;
		if (!unpinning) notation = mode;
		const saved = await savePin({ pinnedNotation: unpinning ? null : mode });
		if (!saved && notation === mode) {
			notation = previous;
		} else if (saved && unpinning) {
			notation = effectivePins.pinnedNotation ?? preferences.defaultNotation;
		}
	}

	async function toggleInstrumentPin(mode: ChordDiagramInstrument) {
		const unpinning = selectedPins?.pinnedInstrument === mode;
		const previous = instrument;
		if (!unpinning) instrument = mode;
		const saved = await savePin({ pinnedInstrument: unpinning ? null : mode });
		if (!saved && instrument === mode) {
			instrument = previous;
		} else if (saved && unpinning) {
			instrument = effectivePins.pinnedInstrument ?? preferences.defaultInstrument;
		}
	}

	async function toggleChorusPin(mode: ChorusMode) {
		const unpinning = selectedPins?.pinnedChorusMode === mode;
		const previous = chorusDisplay;
		if (!unpinning) {
			chorusDisplay = mode;
			returnReference = null;
		}
		const saved = await savePin({ pinnedChorusMode: unpinning ? null : mode });
		if (!saved && chorusDisplay === mode) {
			chorusDisplay = previous;
		} else if (saved && unpinning) {
			chorusDisplay = effectivePins.pinnedChorusMode ?? preferences.defaultChorusMode;
		}
	}

	async function toggleChordsPin(mode: ChordsMode) {
		const unpinning = selectedPins?.pinnedChordsMode === mode;
		const previous = chordsMode;
		if (!unpinning) chordsMode = mode;
		const saved = await savePin({ pinnedChordsMode: unpinning ? null : mode });
		if (!saved && chordsMode === mode) {
			chordsMode = previous;
		} else if (saved && unpinning) {
			chordsMode = effectivePins.pinnedChordsMode ?? preferences.defaultChordsMode;
		}
	}

	async function toggleChordsSizePin() {
		if (selectedPins?.pinnedChordsSize === chordsSize) {
			if (await savePin({ pinnedChordsSize: null })) {
				chordsSize = effectivePins.pinnedChordsSize ?? preferences.defaultChordsSize;
			}
		} else {
			await savePin({ pinnedChordsSize: chordsSize });
		}
	}

	async function toggleChordsRowsPin() {
		if (selectedPins?.pinnedChordsRows === chordsRows) {
			if (await savePin({ pinnedChordsRows: null })) {
				chordsRows = effectivePins.pinnedChordsRows ?? preferences.defaultChordsRows;
			}
		} else {
			await savePin({ pinnedChordsRows: chordsRows });
		}
	}

	async function toggleChordsScrollGlowPin() {
		if (selectedPins?.pinnedChordsScrollGlow === chordsScrollGlow) {
			if (await savePin({ pinnedChordsScrollGlow: null })) {
				chordsScrollGlow =
					effectivePins.pinnedChordsScrollGlow ?? preferences.defaultChordsScrollGlow;
			}
		} else {
			await savePin({ pinnedChordsScrollGlow: chordsScrollGlow });
		}
	}

	function clampMenu(node: HTMLElement) {
		const margin = 8;
		const clamp = () => {
			node.style.left = '';
			const rect = node.getBoundingClientRect();
			const overflow = rect.right - (window.innerWidth - margin);
			if (overflow <= 0) return;
			const shift = Math.min(overflow, rect.left - margin);
			if (shift > 0) node.style.left = `${-shift}px`;
		};
		clamp();
		window.addEventListener('resize', clamp);
		return {
			destroy() {
				window.removeEventListener('resize', clamp);
				node.style.left = '';
			}
		};
	}

	function chooseNotation(mode: Notation) {
		notation = mode;
		openMenu = null;
	}

	function chooseInstrument(value: ViewerInstrument) {
		instrument = value;
		openMenu = null;
	}

	function chooseChorusMode(mode: ChorusMode) {
		referenceModes = { content, modes: {} };
		returnReference = null;
		chorusDisplay = mode;
		openMenu = null;
	}

	function chooseChordsMode(mode: ChordsMode) {
		chordsMode = mode;
		openMenu = null;
	}
	function closeMenuOutside(event: PointerEvent) {
		if (
			openMenu &&
			event.target instanceof Element &&
			!event.target.closest('.viewer-menu-control, .viewer-pin-context-row')
		)
			openMenu = null;
	}
	function closeMenuOnEscape(event: KeyboardEvent) {
		if (event.key !== 'Escape') return;
		event.preventDefault();
		event.stopPropagation();
		openMenu = null;
	}

	function toggleReference(sourceIndex: number, expanded: boolean) {
		referenceModes = {
			content,
			modes: {
				...activeReferenceModes,
				[sourceIndex]: expanded ? 'label' : 'expanded'
			}
		};
	}
	function flashBlock(target: HTMLElement) {
		target.classList.remove('block-highlight');
		void target.offsetWidth;
		target.classList.add('block-highlight');
	}
	function flashAfterScroll(viewer: HTMLElement, target: HTMLElement, destination: number) {
		let previousPosition = viewer.scrollTop;
		let moved = false;
		let stableFrames = 0;
		const startedAt = performance.now();
		const checkPosition = () => {
			pendingChorusFrame = null;
			if (!viewer.isConnected || !target.isConnected) return;
			const position = viewer.scrollTop;
			if (Math.abs(position - previousPosition) < 0.1) stableFrames++;
			else {
				moved = true;
				stableFrames = 0;
			}
			previousPosition = position;
			const elapsed = performance.now() - startedAt;
			if (
				Math.abs(position - destination) < 1 ||
				(moved && stableFrames >= 4) ||
				(!moved && elapsed > 400) ||
				elapsed > 3000
			) {
				flashBlock(target);
				return;
			}
			pendingChorusFrame = requestAnimationFrame(checkPosition);
		};
		pendingChorusFrame = requestAnimationFrame(checkPosition);
	}
	function stopPendingChorusScroll() {
		if (pendingChorusFrame !== null) cancelAnimationFrame(pendingChorusFrame);
		pendingChorusFrame = null;
	}
	function scrollToViewerItem(
		target: HTMLElement
	): { viewer: HTMLElement; destination: number } | null {
		const viewer = target.closest<HTMLElement>('.viewer');
		if (!viewer) return null;
		viewer.scrollTo({ top: viewer.scrollTop, behavior: 'auto' });
		const visible = viewer.getBoundingClientRect();
		const item = target.getBoundingClientRect();
		if (item.top >= visible.top && item.bottom <= visible.bottom) return null;
		const gap = 16;
		const offset =
			item.top < visible.top || item.height > visible.height - gap * 2
				? item.top - visible.top - gap
				: item.bottom - visible.bottom + gap;
		const destination = Math.max(
			0,
			Math.min(viewer.scrollTop + offset, viewer.scrollHeight - viewer.clientHeight)
		);
		if (Math.abs(destination - viewer.scrollTop) < 1) return null;
		viewer.scrollTo({ top: destination, behavior: 'smooth' });
		return { viewer, destination };
	}
	async function followChorusReference(
		event: MouseEvent,
		sourceIndex: number,
		targetSourceIndex: number
	) {
		if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)
			return;
		const originalTarget = document.getElementById(`${viewerId}-section-${targetSourceIndex}`);
		if (!(originalTarget instanceof HTMLElement)) return;
		const originalViewer = originalTarget.closest<HTMLElement>('.viewer');
		originalViewer?.scrollTo({ top: originalViewer.scrollTop, behavior: 'auto' });
		const originalBounds = originalTarget.getBoundingClientRect();
		const viewerBounds = originalViewer?.getBoundingClientRect();
		const alreadyVisible =
			viewerBounds !== undefined &&
			originalBounds.top >= viewerBounds.top &&
			originalBounds.bottom <= viewerBounds.bottom;
		event.preventDefault();
		const navigation = ++chorusNavigation;
		stopPendingChorusScroll();
		returnReference = { sourceIndex, targetSourceIndex };
		await tick();
		if (navigation !== chorusNavigation) return;
		const target = document.getElementById(`${viewerId}-section-${targetSourceIndex}`);
		if (!(target instanceof HTMLElement)) return;
		target.classList.remove('block-highlight');
		const scroll = alreadyVisible ? null : scrollToViewerItem(target);
		if (scroll) {
			flashAfterScroll(scroll.viewer, target, scroll.destination);
			return;
		}
		flashBlock(target);
	}
	async function returnToChorusReference() {
		const sourceIndex = returnReference?.sourceIndex;
		if (sourceIndex === undefined) return;
		const nextSourceIndex = nextTextBlockSourceIndex(preview?.blocks ?? [], sourceIndex);
		const navigation = ++chorusNavigation;
		stopPendingChorusScroll();
		returnReference = null;
		await tick();
		if (navigation !== chorusNavigation) return;
		const viewer = document.getElementById(`${viewerId}-viewer`);
		if (!(viewer instanceof HTMLElement)) return;
		viewer
			.querySelectorAll('.block-highlight')
			.forEach((item) => item.classList.remove('block-highlight'));
		if (nextSourceIndex === null) {
			viewer.scrollTo({ top: viewer.scrollHeight - viewer.clientHeight, behavior: 'smooth' });
			return;
		}
		const target = document.getElementById(`${viewerId}-section-${nextSourceIndex}`);
		if (!(target instanceof HTMLElement)) return;
		const scroll = scrollToViewerItem(target);
		if (scroll) flashAfterScroll(scroll.viewer, target, scroll.destination);
		else flashBlock(target);
	}
	function dismissChorusReturn() {
		chorusNavigation++;
		returnReference = null;
	}
	async function openChordDiagram(label: string, symbol: string) {
		if (!library || presentationOnly) return;
		const request = ++chordDialogRequest;
		chordDialog = { label, symbol, shapes: [], loading: true };
		try {
			const shapes = await chordDiagramShapes(library, content, symbol, shownInstrument);
			if (request === chordDialogRequest) chordDialog = { label, symbol, shapes, loading: false };
		} catch {
			if (request === chordDialogRequest)
				chordDialog = { label, symbol, shapes: [], loading: false };
		}
	}
	function closeChordDiagram() {
		chordDialogRequest++;
		chordDialog = null;
	}
	$effect(() => {
		if (!library || shownChordsMode === 'hidden' || !hasChords) {
			inlineChordShapes = [];
			return;
		}
		const chords = preview?.chords ?? [];
		if (chords.length === 0) {
			inlineChordShapes = [];
			return;
		}
		const request = ++inlineShapesRequest;
		const chordsheet = library;
		void Promise.all(
			chords.map((chord) =>
				chordDiagramShapes(chordsheet, content, chord.symbol, shownInstrument).catch(
					(): ChordDiagramShape[] => []
				)
			)
		).then((loaded) => {
			if (request === inlineShapesRequest) inlineChordShapes = loaded;
		});
	});
</script>

<svelte:window
	onpointerdown={closeMenuOutside}
	onkeydown={openMenu ? closeMenuOnEscape : undefined}
	onresize={openMenu === 'zoom' ? positionZoomPopover : undefined}
/>

{#snippet chorusReference(
	sourceIndex: number,
	targetSourceIndex: number,
	expanded: boolean,
	sectionLabel: string | null = null,
	outerSpacing?: string
)}
	{@const referenceLabel = displayChorusReferenceLabel(
		targetSourceIndex,
		sectionLabel,
		blockNumbers,
		preferences.automaticNumbering,
		$locale
	)}
	<div
		id={`${viewerId}-chorus-reference-${sourceIndex}`}
		class="chorus-reference"
		class:expanded
		style={outerSpacing}
	>
		{#if !presentationOnly}<button
				type="button"
				class="chorus-toggle"
				aria-label={t($locale, expanded ? 'collapseChorus' : 'expandChorus')}
				aria-expanded={expanded}
				onclick={() => toggleReference(sourceIndex, expanded)}
			>
				<svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
					<path d="m7 4 6 6-6 6" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
				</svg>
			</button>{/if}
		{#if presentationOnly}<span>
				<HighlightedText text={referenceLabel.heading} query={shownQuery} />
			</span>{:else}<a
				href={`#${viewerId}-section-${targetSourceIndex}`}
				onclick={(event) => void followChorusReference(event, sourceIndex, targetSourceIndex)}
			>
				<HighlightedText text={referenceLabel.heading} query={shownQuery} />
			</a>{/if}{#if referenceLabel.suffix}<span class="section-label-suffix">
				<HighlightedText text={referenceLabel.suffix} query={shownQuery} />
			</span>{/if}
	</div>
{/snippet}

{#snippet capoDiagram(fret: number)}
	<figure class="capo-diagram">
		<img src="/capo-frets.svg" alt={`Cejilla: ${fret}`} />
		<span class="capo-badge-circle" aria-hidden="true"></span>
		<figcaption class="capo-badge-number" aria-hidden="true">{fret}</figcaption>
	</figure>
{/snippet}

{#snippet transposeMarker(marker: PreviewTranspose)}
	<div
		class="transpose-marker"
		aria-label={`${t($locale, 'transposeDisplayPreferences')}: ${marker.text}`}
	>
		{#if preferences.showTransposeArrow && marker.direction}
			<Icon name={marker.direction === 'up' ? 'arrow-up' : 'arrow-down'} size={18} />
		{/if}
		<HighlightedText text={marker.text} query={shownQuery} />
	</div>
{/snippet}

{#snippet chordList(position: 'above' | 'below')}
	{#if shownChordsMode === position && preview && preview.chords.length > 0}
		<ChordList
			chords={preview.chords}
			shapes={inlineChordShapes}
			size={shownChordsSize}
			rows={shownChordsRows}
			scrollGlow={shownChordsScrollGlow}
			extensionPosition={preferences.extensionPosition}
			onChordClick={presentationOnly
				? undefined
				: (chord) => void openChordDiagram(chord.label, chord.symbol)}
		/>
	{/if}
{/snippet}

{#snippet renderPart(part: PreviewPart)}
	{#if part.kind === 'line'}
		<SongLine
			line={part}
			layoutStyle={part.commentStyle
				? layoutStyle(
						part.commentStyle === 'box'
							? 'commentBox'
							: part.commentStyle === 'italic'
								? 'commentItalic'
								: 'commentStandard',
						0.2,
						0.2,
						true
					)
				: undefined}
			extensionPosition={preferences.extensionPosition}
			query={shownQuery}
			onChordClick={presentationOnly
				? undefined
				: (label, symbol) => void openChordDiagram(label, symbol)}
		/>
	{:else if part.kind === 'capo'}
		{@render capoDiagram(part.fret)}
	{:else if part.kind === 'transpose'}
		{@render transposeMarker(part)}
	{:else}
		<div class="bis-group">
			<div class="bis-content">
				{#each part.parts as child, childIndex (childIndex)}
					{@render renderPart(child)}
				{/each}
			</div>
			<div class="bis-bracket" aria-hidden="true"></div>
			<div class="bis-annotation">
				<span class="bis-marker">{part.marker}</span>
				{#if part.label !== null}<span class="bis-label">
						<HighlightedText text={part.label} query={shownQuery} />
					</span>{/if}
			</div>
		</div>
	{/if}
{/snippet}

<div class="song-viewer" class:read-only={readOnly}>
	{#if !presentationOnly}
		<div class="viewer-controls">
			{#if context && openMenu && openMenu !== 'zoom'}
				<div class="viewer-pin-context-row">
					<span class="viewer-pin-context-label">{t($locale, 'pinContext')}:</span>
					<div
						class="viewer-pin-context-segments"
						role="group"
						aria-label={t($locale, 'pinContext')}
					>
						<button
							type="button"
							data-pin-context="song"
							aria-pressed={!pinContextSelected}
							class:selected={!pinContextSelected}
							disabled={pinBusy}
							onclick={() => selectPinContext(false)}
						>
							{t($locale, 'song')}
						</button>
						<button
							type="button"
							data-pin-context="context"
							aria-label={`${t($locale, context.kind)}: ${context.name}`}
							title={context.name}
							aria-pressed={pinContextSelected}
							class:selected={pinContextSelected}
							disabled={pinBusy}
							onclick={() => selectPinContext(true)}
						>
							<span>{context.name}</span>
						</button>
					</div>
				</div>
			{/if}
			<div class="toolbar">
				{#if hasChords && originalKey && currentKey}
					<div class="viewer-menu-control viewer-transpose-control">
						<button
							type="button"
							class="viewer-control-button viewer-tone-button"
							class:pinned={effectivePins.pinnedTone !== null}
							aria-label={`${t($locale, 'transpose')}: ${toneLabel(currentKey, notation, musicDisplay)}`}
							title={t($locale, 'transpose')}
							aria-expanded={openMenu === 'transpose'}
							onclick={() => (openMenu = openMenu === 'transpose' ? null : 'transpose')}
						>
							<Icon name="tuning-fork" size={22} /><span class="viewer-key-badge">
								{toneLabel(currentKey, notation, musicDisplay)}
							</span>
						</button>
						{#if openMenu === 'transpose'}
							<div class="viewer-tone-popover" role="group" aria-label={t($locale, 'transpose')}>
								<button class="viewer-original-reset" type="button" onclick={() => (semitones = 0)}>
									{t($locale, 'originalTone')} · {toneLabel(
										originalKey,
										notation,
										originalMusicDisplay
									)}
								</button>
								<div class="viewer-tone-track">
									<input
										type="range"
										min="-5"
										max="6"
										step="1"
										bind:value={semitones}
										aria-label={t($locale, 'transpose')}
									/>
									<div class="viewer-tone-scale">
										{#each tones as tone (tone.offset)}
											<div class="viewer-tone-option">
												<button
													type="button"
													class="viewer-tone-value"
													class:original={tone.offset === 0}
													class:active={tone.offset === semitones}
													title={tone.label}
													aria-label={`${tone.label}${tone.offset === 0 ? ` (${t($locale, 'originalTone')})` : ''}`}
													onclick={() => (semitones = tone.offset)}
												>
													{tone.label}
												</button>
												<button
													type="button"
													class="viewer-tone-pin"
													class:active={isTonePinned(tone.offset)}
													disabled={pinBusy}
													aria-label={`${pinActionLabel(isTonePinned(tone.offset))}: ${tone.label}`}
													aria-pressed={isTonePinned(tone.offset)}
													onclick={() => toggleTonePin(tone.offset)}
												>
													<Icon name="pin" size={13} />
												</button>
											</div>
										{/each}
									</div>
								</div>
							</div>
						{/if}
					</div>
					<div class="viewer-notation-control viewer-menu-control">
						<button
							type="button"
							class="viewer-control-button viewer-notation-button"
							class:pinned={effectivePins.pinnedNotation !== null}
							aria-label={`${t($locale, 'notation')}: ${t($locale, notationLabels[notation])}`}
							title={`${t($locale, 'notation')}: ${t($locale, notationLabels[notation])}`}
							aria-expanded={openMenu === 'notation'}
							onclick={() => (openMenu = openMenu === 'notation' ? null : 'notation')}
						>
							<Icon name="music" size={22} /><span class="viewer-key-badge">
								{toneLabel(originalKey, notation, originalMusicDisplay)}
							</span>
						</button>
						{#if openMenu === 'notation'}
							<div
								class="viewer-control-menu"
								role="menu"
								tabindex="-1"
								aria-label={t($locale, 'notation')}
							>
								{#each viewerNotations as mode (mode)}
									<div class="viewer-option-row" role="none">
										<button
											type="button"
											role="menuitemradio"
											aria-checked={notation === mode}
											class:active={notation === mode}
											onclick={() => chooseNotation(mode)}
										>
											{t($locale, notationLabels[mode])}
										</button>
										<button
											type="button"
											class="viewer-option-pin"
											class:active={selectedPins?.pinnedNotation === mode}
											role="menuitemcheckbox"
											aria-checked={selectedPins?.pinnedNotation === mode}
											disabled={pinBusy}
											aria-label={`${pinActionLabel(selectedPins?.pinnedNotation === mode)}: ${t($locale, notationLabels[mode])}`}
											onclick={() => toggleNotationPin(mode)}
										>
											<Icon name="pin" size={14} />
										</button>
									</div>
								{/each}
							</div>
						{/if}
					</div>
					<div class="viewer-instrument-control viewer-menu-control">
						<button
							type="button"
							class="viewer-control-button viewer-instrument-button"
							class:pinned={effectivePins.pinnedInstrument !== null}
							aria-label={`${t($locale, 'instrument')}: ${t($locale, instrumentLabels[instrument])}`}
							title={`${t($locale, 'instrument')}: ${t($locale, instrumentLabels[instrument])}`}
							aria-expanded={openMenu === 'instrument'}
							onclick={() => (openMenu = openMenu === 'instrument' ? null : 'instrument')}
						>
							<Icon name="guitar" size={22} /><span class="viewer-key-badge">
								{instrumentBadges[instrument]}
							</span>
						</button>
						{#if openMenu === 'instrument'}
							<div
								class="viewer-control-menu"
								role="menu"
								tabindex="-1"
								aria-label={t($locale, 'instrument')}
							>
								{#each viewerInstruments as value (value)}
									<div class="viewer-option-row" role="none">
										<button
											type="button"
											role="menuitemradio"
											aria-checked={instrument === value}
											class:active={instrument === value}
											onclick={() => chooseInstrument(value)}
										>
											{t($locale, instrumentLabels[value])}
										</button>
										<button
											type="button"
											class="viewer-option-pin"
											class:active={selectedPins?.pinnedInstrument === value}
											role="menuitemcheckbox"
											aria-checked={selectedPins?.pinnedInstrument === value}
											disabled={pinBusy}
											aria-label={`${pinActionLabel(selectedPins?.pinnedInstrument === value)}: ${t($locale, instrumentLabels[value])}`}
											onclick={() => toggleInstrumentPin(value)}
										>
											<Icon name="pin" size={14} />
										</button>
									</div>
								{/each}
							</div>
						{/if}
					</div>
					<div class="viewer-menu-control viewer-chords-control">
						<button
							type="button"
							class="viewer-control-button"
							class:pinned={chordsPinned}
							aria-label={t($locale, 'chords')}
							title={t($locale, 'chords')}
							aria-expanded={openMenu === 'chords'}
							onclick={() => (openMenu = openMenu === 'chords' ? null : 'chords')}
						>
							<Icon name="chord" size={20} />
						</button>
						{#if openMenu === 'chords'}
							<div
								class="viewer-control-menu"
								data-tour="viewer-chords-menu"
								role="menu"
								tabindex="-1"
								aria-label={t($locale, 'chords')}
								use:clampMenu
							>
								{#each chordsModes as mode (mode)}
									<div class="viewer-option-row" role="none">
										<button
											type="button"
											role="menuitemradio"
											aria-checked={chordsMode === mode}
											class:active={chordsMode === mode}
											onclick={() => chooseChordsMode(mode)}
										>
											{t($locale, chordsModeLabels[mode])}
										</button>
										<button
											type="button"
											class="viewer-option-pin"
											class:active={selectedPins?.pinnedChordsMode === mode}
											role="menuitemcheckbox"
											aria-checked={selectedPins?.pinnedChordsMode === mode}
											disabled={pinBusy}
											aria-label={`${pinActionLabel(selectedPins?.pinnedChordsMode === mode)}: ${t($locale, chordsModeLabels[mode])}`}
											onclick={() => toggleChordsPin(mode)}
										>
											<Icon name="pin" size={14} />
										</button>
									</div>
								{/each}
								<div
									class="viewer-option-row viewer-slider-row viewer-slider-separator"
									role="none"
								>
									<label for={`${viewerId}-chords-size`}>{t($locale, 'chordsSize')}</label>
									<input
										id={`${viewerId}-chords-size`}
										type="range"
										min={chordsSizeRange.min}
										max={chordsSizeRange.max}
										step={chordsSizeRange.step}
										value={chordsSize}
										aria-label={t($locale, 'chordsSize')}
										oninput={(event) => (chordsSize = Number(event.currentTarget.value))}
									/>
									<output for={`${viewerId}-chords-size`}>{chordsSize}%</output>
									<button
										type="button"
										class="viewer-option-pin"
										class:active={selectedPins?.pinnedChordsSize === chordsSize}
										role="menuitemcheckbox"
										aria-checked={selectedPins?.pinnedChordsSize === chordsSize}
										disabled={pinBusy}
										aria-label={`${pinActionLabel(selectedPins?.pinnedChordsSize === chordsSize)}: ${t($locale, 'chordsSize')}`}
										onclick={() => toggleChordsSizePin()}
									>
										<Icon name="pin" size={14} />
									</button>
								</div>
								<div class="viewer-option-row viewer-slider-row" role="none">
									<label for={`${viewerId}-chords-rows`}>{t($locale, 'chordsRows')}</label>
									<input
										id={`${viewerId}-chords-rows`}
										type="range"
										min="1"
										max="6"
										value={rowsToSlider(chordsRows)}
										aria-label={t($locale, 'chordsRows')}
										aria-valuetext={chordsRows === 0
											? t($locale, 'unlimitedRows')
											: String(chordsRows)}
										oninput={(event) =>
											(chordsRows = sliderToRows(Number(event.currentTarget.value)))}
									/>
									<output>
										{chordsRows === 0 ? t($locale, 'unlimitedRows') : String(chordsRows)}
									</output>
									<button
										type="button"
										class="viewer-option-pin"
										class:active={selectedPins?.pinnedChordsRows === chordsRows}
										role="menuitemcheckbox"
										aria-checked={selectedPins?.pinnedChordsRows === chordsRows}
										disabled={pinBusy}
										aria-label={`${pinActionLabel(selectedPins?.pinnedChordsRows === chordsRows)}: ${t($locale, 'chordsRows')}`}
										onclick={() => toggleChordsRowsPin()}
									>
										<Icon name="pin" size={14} />
									</button>
								</div>
								<div class="viewer-option-row" role="none">
									<button
										type="button"
										role="menuitemcheckbox"
										aria-checked={chordsScrollGlow}
										class:active={chordsScrollGlow}
										onclick={() => (chordsScrollGlow = !chordsScrollGlow)}
									>
										{t($locale, 'chordsScrollIndicator')}
									</button>
									<button
										type="button"
										class="viewer-option-pin"
										class:active={selectedPins?.pinnedChordsScrollGlow === chordsScrollGlow}
										role="menuitemcheckbox"
										aria-checked={selectedPins?.pinnedChordsScrollGlow === chordsScrollGlow}
										disabled={pinBusy}
										aria-label={`${pinActionLabel(selectedPins?.pinnedChordsScrollGlow === chordsScrollGlow)}: ${t($locale, 'chordsScrollIndicator')}`}
										onclick={() => toggleChordsScrollGlowPin()}
									>
										<Icon name="pin" size={14} />
									</button>
								</div>
							</div>
						{/if}
					</div>
				{/if}
				{#if hasChorusReferences}
					<div class="viewer-menu-control viewer-chorus-control">
						<button
							type="button"
							class="viewer-control-button"
							class:pinned={effectivePins.pinnedChorusMode !== null}
							aria-label={t($locale, 'chorusDisplay')}
							title={t($locale, 'chorusDisplay')}
							aria-expanded={openMenu === 'chorus'}
							onclick={() => (openMenu = openMenu === 'chorus' ? null : 'chorus')}
						>
							<Icon name="chorus" size={20} />
						</button>
						{#if openMenu === 'chorus'}<div
								class="viewer-control-menu"
								role="menu"
								tabindex="-1"
								aria-label={t($locale, 'chorusDisplay')}
							>
								{#each chorusModes as mode (mode)}
									<div class="viewer-option-row" role="none">
										<button
											type="button"
											role="menuitemradio"
											aria-checked={chorusDisplay === mode}
											class:active={chorusDisplay === mode}
											onclick={() => chooseChorusMode(mode)}
										>
											{t(
												$locale,
												mode === 'label'
													? 'chorusOptionLabel'
													: mode === 'expanded'
														? 'chorusExpanded'
														: 'chorusHidden'
											)}
										</button>
										<button
											type="button"
											class="viewer-option-pin"
											class:active={selectedPins?.pinnedChorusMode === mode}
											role="menuitemcheckbox"
											aria-checked={selectedPins?.pinnedChorusMode === mode}
											disabled={pinBusy}
											aria-label={`${pinActionLabel(selectedPins?.pinnedChorusMode === mode)}: ${t($locale, mode === 'label' ? 'chorusOptionLabel' : mode === 'expanded' ? 'chorusExpanded' : 'chorusHidden')}`}
											onclick={() => toggleChorusPin(mode)}
										>
											<Icon name="pin" size={14} />
										</button>
									</div>
								{/each}
							</div>{/if}
					</div>
				{/if}
				<div class="viewer-menu-control viewer-zoom-control">
					<button
						type="button"
						bind:this={zoomButtonElement}
						class="viewer-control-button"
						aria-label={`${t($locale, 'zoom')}: ${$viewerZoom}%`}
						title={`${t($locale, 'zoom')}: ${$viewerZoom}%`}
						aria-expanded={openMenu === 'zoom'}
						onclick={toggleZoomPopover}
					>
						<Icon name="search" size={20} />
					</button>
					{#if openMenu === 'zoom'}
						<TextZoomPopover
							value={$viewerZoom}
							onChange={setViewerZoom}
							viewportTop={zoomPopoverTop}
						/>
					{/if}
				</div>
				{#if presentationAction}
					<div class="viewer-menu-control viewer-presentation-control">
						<button
							type="button"
							class="viewer-control-button"
							class:active={presentationAction.kind === 'control' && presentationAction.pressed}
							aria-label={t(
								$locale,
								presentationAction.kind === 'start' ? 'openPresentation' : 'controlPresentation'
							)}
							aria-pressed={presentationAction.kind === 'control'
								? presentationAction.pressed
								: undefined}
							title={t(
								$locale,
								presentationAction.kind === 'start' ? 'openPresentation' : 'controlPresentation'
							)}
							onclick={presentationAction.onClick}
						>
							<Icon name={presentationAction.kind === 'start' ? 'play' : 'remote'} size={20} />
						</button>
						{#if presentationAction.kind === 'control' && presentationStatus}
							<span
								class="presentation-status"
								class:offline={presentationStatus === 'offline'}
								class:pending={presentationStatus === 'pending'}
								class:applied={presentationStatus === 'applied'}
								role="img"
								aria-label={t(
									$locale,
									presentationStatus === 'offline'
										? 'presentationOffline'
										: presentationStatus === 'pending'
											? 'presentationPending'
											: 'presentationApplied'
								)}
								title={t(
									$locale,
									presentationStatus === 'offline'
										? 'presentationOffline'
										: presentationStatus === 'pending'
											? 'presentationPending'
											: 'presentationApplied'
								)}
							></span>
						{/if}
					</div>
				{/if}
			</div>
		</div>
	{/if}
	<div
		id={`${viewerId}-viewer`}
		class="viewer"
		role="region"
		bind:this={viewerElement}
		onscroll={captureScroll}
		onwheel={handlePresentationWheel}
		ontouchstart={handlePresentationTouchStart}
		ontouchend={handlePresentationTouchEnd}
		style={viewerStyleVariables(preferences.viewerStyles)}
		aria-label={t($locale, 'preview')}
		use:preventChordOverlap={shownZoom}
	>
		{#if loadError}<p class="error" role="alert">{t($locale, 'previewError')}: {loadError}</p>
		{:else if preview?.error}<p class="error" role="alert">
				{t($locale, 'previewError')}: {preview.error}
			</p>
		{:else if preview}
			<div class="chord-sheet" style={`--viewer-zoom: ${shownZoom / 100}`}>
				{#if preview.title}<h1 class="title">
						<HighlightedText text={preview.title} query={shownQuery} />
					</h1>{/if}
				{#if preview.subtitle}<p class="subtitle">
						<HighlightedText text={preview.subtitle} query={shownQuery} />
					</p>{/if}
				{#if preview.byline}<p class="byline">
						<HighlightedText text={preview.byline} query={shownQuery} />
					</p>{/if}
				{#if preview.copyright && preferences.copyrightPosition === 'top'}<p class="copyright">
						<HighlightedText text={preview.copyright} query={shownQuery} />
					</p>{/if}
				{@render chordList('above')}
				{#each preview.blocks as block, blockIndex (blockIndex)}
					{#if block.kind === 'section'}
						{@const displayLabel = displaySectionLabel(
							block,
							blockNumbers,
							preferences.automaticNumbering,
							$locale
						)}
						{@const sectionStyle =
							block.section === 'chorus'
								? 'chorus'
								: block.section === 'bridge'
									? 'bridge'
									: 'verse'}
						{@const attachedLabel =
							(Boolean(displayLabel) && !block.recalled) ||
							(block.recalled && block.targetSourceIndex !== undefined)}
						{@const outerTop = blockIndex === 0 ? 0 : 1}
						{#if block.recalled && block.targetSourceIndex !== undefined}
							{@render chorusReference(
								block.sourceIndex,
								block.targetSourceIndex,
								true,
								block.label,
								attachedLabelStyle(sectionStyle, outerTop)
							)}
						{/if}
						{#if displayLabel && !block.recalled}
							<div
								class="section-label"
								style={attachedLabelStyle(sectionStyle, outerTop)}
								class:label-verse={block.section === 'verse' || block.section === 'plain'}
								class:label-chorus={block.section === 'chorus'}
								class:label-bridge={block.section === 'bridge'}
							>
								<HighlightedText text={displayLabel} query={shownQuery} />
							</div>
						{/if}
						<div
							id={`${viewerId}-section-${block.sourceIndex}`}
							class="paragraph"
							style={layoutStyle(
								sectionStyle,
								attachedLabel ? 0 : outerTop,
								1,
								false,
								attachedLabel
							)}
							data-presentation-block={String(blockIndex)}
							class:chorus={block.section === 'chorus'}
							class:bridge={block.section === 'bridge'}
							class:recalled={block.recalled}
						>
							{#if !presentationOnly && block.section === 'chorus' && !block.recalled && returnReference?.targetSourceIndex === block.sourceIndex}
								<div class="chorus-return">
									<button
										type="button"
										class="chorus-return-link"
										onclick={() => void returnToChorusReference()}
									>
										<Icon name="left" size={16} />
										<span>{t($locale, 'returnToChorusReference')}</span>
									</button>
									<button
										type="button"
										class="chorus-return-dismiss"
										aria-label={t($locale, 'dismissChorusReturn')}
										title={t($locale, 'dismissChorusReturn')}
										onclick={dismissChorusReturn}
									>
										<Icon name="close" size={14} />
									</button>
								</div>
							{/if}
							{#each block.parts as part, partIndex (partIndex)}
								{@render renderPart(part)}
							{/each}
						</div>
					{:else if block.kind === 'chorus-label'}
						{@render chorusReference(
							block.sourceIndex,
							block.targetSourceIndex,
							false,
							block.sectionLabel
						)}
					{:else if block.kind === 'missing-chorus'}
						<div class="error" role="status" data-presentation-block={String(blockIndex)}>
							{t($locale, 'chorusMissing')}{block.label ? `: ${block.label}` : ''}
						</div>
					{:else if block.kind === 'comment'}
						<div
							class="song-comment"
							style={layoutStyle(
								block.style === 'box'
									? 'commentBox'
									: block.style === 'italic'
										? 'commentItalic'
										: 'commentStandard',
								blockIndex === 0 ? 0 : 1,
								1
							)}
							data-presentation-block={String(blockIndex)}
							class:italic={block.style === 'italic'}
							class:box={block.style === 'box'}
						>
							{#if block.parts}<CommentContent
									parts={block.parts}
									extensionPosition={preferences.extensionPosition}
									query={shownQuery}
									onChordClick={presentationOnly
										? undefined
										: (label, symbol) => void openChordDiagram(label, symbol)}
								/>{:else}<HighlightedText text={block.text} query={shownQuery} />{/if}
						</div>
					{:else if block.kind === 'capo'}
						{@render capoDiagram(block.fret)}
					{:else if block.kind === 'transpose'}
						{@render transposeMarker(block)}
					{/if}
				{/each}
				{@render chordList('below')}
				{#if preview.copyright && preferences.copyrightPosition === 'bottom'}<p class="copyright">
						<HighlightedText text={preview.copyright} query={shownQuery} />
					</p>{/if}
			</div>
		{:else}<p>{t($locale, 'loading')}</p>{/if}
		{#if presentationOnly && preview}
			<div
				class="presentation-scroll-tail"
				aria-hidden="true"
				style="height: calc(100dvh / 3)"
			></div>
		{/if}
	</div>
	{#if !presentationOnly && presentationAction?.kind === 'control' && presentationAction.pressed}
		{#if presentationEndAction}
			<button
				type="button"
				class="viewer-presentation-fab viewer-presentation-fab-end"
				aria-label={t($locale, 'endPresentation')}
				title={t($locale, 'endPresentation')}
				onclick={presentationEndAction}
			>
				<Icon name="play-off" size={23} />
			</button>
		{/if}
		{#if presentationAdvanceAction}
			<button
				type="button"
				class="viewer-presentation-fab viewer-presentation-fab-advance"
				aria-label={t($locale, 'advancePresentation')}
				title={t($locale, 'advancePresentation')}
				disabled={presentationAdvanceAction.disabled}
				onclick={presentationAdvanceAction.onClick}
			>
				<Icon name="double-down" size={24} />
			</button>
		{/if}
	{/if}
</div>
{#if chordDialog && !presentationOnly}
	<ChordDiagramDialog
		label={chordDialog.label}
		symbol={chordDialog.symbol}
		shapes={chordDialog.shapes}
		loading={chordDialog.loading}
		onClose={closeChordDiagram}
	/>
{/if}
