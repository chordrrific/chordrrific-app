<script lang="ts">
	import { onMount, tick } from 'svelte';
	import type { PageData } from './$types';
	import { ApiError, request } from '#lib/client/api.js';
	import { createPresentationController } from '#lib/client/presentation-controller.js';
	import {
		presentationControllerTabStorageKey,
		presentationControllerApi,
		presentationTabId,
		watchPresentation,
		type PresentationSnapshot
	} from '#lib/client/presentation-network.js';
	import type { PresentationView } from '#lib/core/presentation.js';
	import { currentThemeMode, themeChangedEvent } from '#lib/client/theme.js';
	import { collectionSongIds, shiftSelectedSongs, withSongOrder } from '#lib/client/catalog.js';
	import { catalogRevision } from '#lib/client/catalog-state.js';
	import { registerAppBackHandler } from '#lib/client/app-back.js';
	import {
		createSongSearch,
		contextualLibraryFacets,
		cycleFacet,
		dateValues,
		libraryFacets,
		retainAvailableFacets,
		selectFacet,
		soleCollectionFilter,
		soleDisplayFilter,
		visibleLibrarySongs,
		type FacetKey,
		type FacetSelection
	} from '#lib/client/library.js';
	import { locale, t } from '#lib/client/i18n.js';
	import { formatChordPro, insertDirective } from '#lib/client/chordpro-language.js';
	import {
		normalizeSongForSave,
		parseAssistantSong,
		serializeAssistantSong,
		validateAssistantSong,
		type AssistantValidationIssue
	} from '#lib/client/assistant-song.js';
	import { editorZoom, initEditorZoom, setEditorZoom } from '#lib/client/editor-zoom.js';
	import {
		readEditorMode,
		rememberEditorMode,
		tutorialEditorModeEvent,
		type EditorMode
	} from '#lib/client/editor-mode-preference.js';
	import type {
		AssistantTextInteractionMode,
		ChordProEditorController
	} from '#lib/client/chordpro-codemirror.js';
	import { notify, notifyTransient, notifyUndoable } from '#lib/client/notifications.js';
	import { buildChordProExport, deliverChordProExport } from '#lib/client/song-export.js';
	import { confirmAction } from '#lib/client/confirmation.js';
	import { keyboardShortcuts } from '#lib/client/keyboard-shortcuts.js';
	import {
		availableSongSortFields,
		isSongSortKey,
		sortLibrarySongs,
		type SongSortDirection,
		type SongSortKey,
		type SongSortMode
	} from '#lib/client/song-sort.js';
	import {
		addMembershipNames,
		availableMembershipNames,
		createMembershipDraft,
		membershipChanges,
		membershipNameKey,
		removeMembershipName,
		type MembershipDraft
	} from '#lib/client/membership-draft.js';
	import { displaySongTitle, hasTitleDirective, titleFromChordPro } from '#lib/core/song-title.js';
	import type {
		Notation,
		SongViewerPins,
		SongViewerPinUpdate,
		ViewerPinContext
	} from '#lib/core/viewer-preferences.js';
	import { defaultUserPreferences } from '#lib/core/user-preferences.js';
	import type { Collection, Song, SongTemplate, TrashEntry } from '#lib/client/types.js';
	import SongViewer from '#lib/components/SongViewer.svelte';
	import SongTextEditor from '#lib/components/SongTextEditor.svelte';
	import TextEditorModeSwitch from '#lib/components/TextEditorModeSwitch.svelte';
	import AssistantSongEditor from '#lib/components/AssistantSongEditor.svelte';
	import EditorHistoryButtons from '#lib/components/EditorHistoryButtons.svelte';
	import FacetSidebar from '#lib/components/FacetSidebar.svelte';
	import SongCard from '#lib/components/SongCard.svelte';
	import SongIndexMenu from '#lib/components/SongIndexMenu.svelte';
	import ShareMenu from '#lib/components/ShareMenu.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import TextZoomPopover from '#lib/components/TextZoomPopover.svelte';
	import UnsavedChangesDialog from '#lib/components/UnsavedChangesDialog.svelte';
	import TagMembershipSelector from '#lib/components/TagMembershipSelector.svelte';

	let { data } = $props<{ data: PageData }>();
	let presentation = $state<PresentationSnapshot | null>(null);
	let presentationTab = '';
	let presentationController: ReturnType<typeof createPresentationController> | null = null;
	let presentationUnsubscribe = (): void => {};
	let presentationView: PresentationView | null = null;
	let presentationViewerKey: string | null = null;
	let presentationControlling = $state(false);
	function presentationError(cause: unknown): void {
		void notify(
			'error',
			t($locale, 'error'),
			cause instanceof Error ? cause.message : String(cause)
		);
	}
	function presentationCommandError(cause: unknown): void {
		if (cause instanceof ApiError && cause.status === 404) {
			applyPresentationSnapshot(null);
			return;
		}
		if (cause instanceof ApiError && cause.status === 409) return;
		presentationError(cause);
	}
	function applyPresentationSnapshot(next: PresentationSnapshot | null): void {
		const previousId = presentation?.id;
		presentation = next;
		if (!next) {
			presentationController?.acceptControlOwner(null, 0);
			presentationController = null;
			presentationControlling = false;
			presentationUnsubscribe();
			presentationUnsubscribe = () => {};
			return;
		}
		let controller = presentationController;
		const newController = !controller || next.id !== previousId;
		if (newController) {
			controller = createPresentationController(
				presentationControllerApi(next.id),
				presentationTab
			);
			presentationController = controller;
		}
		if (!controller) return;
		controller.acceptControlOwner(next.controllerTabId, next.controlEpoch);
		presentationControlling = next.controllerTabId === presentationTab;
		if (newController && presentationControlling) {
			const viewer = currentPresentationViewer();
			if (viewer) void controller.viewerOpened(viewer).catch(presentationCommandError);
		}
	}
	function followPresentation(next: PresentationSnapshot): void {
		if (presentation?.id === next.id) {
			applyPresentationSnapshot(next);
			return;
		}
		presentationUnsubscribe();
		applyPresentationSnapshot(next);
		presentationUnsubscribe = watchPresentation(next.id, applyPresentationSnapshot, () =>
			presentationError(new Error(t($locale, 'presentationConnectionLost')))
		);
	}
	function currentPresentationViewer() {
		return modalOpen && modalMode === 'view' && modalSong && presentationView
			? { songId: modalSong.id, view: { ...presentationView, themeMode: currentThemeMode() } }
			: null;
	}
	function updatePresentationView(view: PresentationView): void {
		const themedView = { ...view, themeMode: currentThemeMode() };
		presentationView = themedView;
		if (!modalSong || !modalOpen || modalMode !== 'view') return;
		const key = `${modalSong.id}:${modalSong.content}`;
		if (presentationViewerKey !== key) {
			presentationViewerKey = key;
			void presentationController
				?.viewerOpened({ songId: modalSong.id, view: themedView })
				.catch(presentationCommandError);
		} else {
			void presentationController?.viewerChanged(themedView).catch(presentationCommandError);
		}
	}
	function handleThemeChanged(): void {
		if (presentationView) updatePresentationView(presentationView);
	}
	async function startPresentation(): Promise<void> {
		const viewer = currentPresentationViewer();
		if (!viewer) return;
		const opened = window.open('', '_blank');
		opened?.sessionStorage.removeItem(presentationControllerTabStorageKey);
		try {
			const next = await request<PresentationSnapshot>('/api/presentations', 'POST', viewer);
			followPresentation(next);
			const path = `/app/present/${encodeURIComponent(next.id)}`;
			if (opened) opened.location.href = path;
			else window.open(path, '_blank');
		} catch (cause) {
			opened?.close();
			presentationError(cause);
		}
	}
	async function togglePresentationControl(): Promise<void> {
		if (!presentationController) return;
		try {
			if (presentationControlling) {
				await presentationController.deactivate();
				presentationControlling = false;
			} else {
				await presentationController.activate(currentPresentationViewer());
				presentationControlling = true;
			}
		} catch (cause) {
			presentationError(cause);
		}
	}
	async function endPresentation(): Promise<void> {
		if (!presentation) return;
		try {
			await request(`/api/presentations/${encodeURIComponent(presentation.id)}`, 'DELETE');
			applyPresentationSnapshot(null);
		} catch (cause) {
			presentationError(cause);
		}
	}
	async function advancePresentation(): Promise<void> {
		if (!presentationControlling || !presentation?.displayConnected) return;
		try {
			await presentationController?.advanceScroll();
		} catch (cause) {
			presentationError(cause);
		}
	}

	let songs = $state<Song[]>([]);
	let catalogLoaded = $state(false);
	let trashItems = $state<TrashEntry[]>([]);
	let trashMode = $state(false);
	let trashSort = $state<'title' | 'template' | 'deletionDate'>('deletionDate');
	let trashSortDirection = $state<SongSortDirection>('desc');
	let collections = $state<Collection[]>([]);
	let search = $state('');
	let filters = $state<FacetSelection[]>([]);
	let pinned = $state<FacetKey[]>([]);
	let expanded = $state<FacetKey[]>([]);
	let expandedValueIds = $state<string[]>([]);
	let revealValue = $state<{ key: FacetKey; value: string } | null>(null);
	let sidebarOpen = $state(false);
	let modifierHeld = $state(false);
	let selectedIds = $state<string[]>([]);
	let sortMenuOpen = $state(false);
	let libraryIndexOpen = $state(false);
	let positionMenuOpen = $state(false);
	let editorZoomOpen = $state(false);
	let shareMenu = $state<string | null>(null);
	let preferredSort = $state<SongSortKey>('title');
	let preferredDirection = $state<SongSortDirection>('asc');
	let collectionSortOverride = $state<{ id: string; mode: SongSortMode } | null>(null);
	let previousCollectionId: string | null = null;
	let modalOpen = $state(false);
	let modalId = $state<string | null>(null);
	let creating = $state(false);
	let templatePickerOpen = $state(false);
	let globalTemplatesOpen = $state(true);
	let userTemplatesOpen = $state(true);
	let templates = $state<SongTemplate[]>([]);
	let templateEditing = $state(false);
	let templateId = $state<string | null>(null);
	let templateScope = $state<'global' | 'user'>('user');
	let modalMode = $state<'view' | 'edit'>('view');
	let tutorialSongId = $state<string | null>(null);
	let tutorialPreviousTrashMode = false;
	let editorReturn = $state<'close' | 'view'>('close');
	let viewerNotation = $state<Notation | null>(null);
	let content = $state('');
	let textEditorController = $state.raw<ChordProEditorController | null>(null);
	let textHistory = $state({ canUndo: false, canRedo: false });
	let assistantHistory = $state({ canUndo: false, canRedo: false });
	let assistantHistoryActions = $state.raw<{ undo: () => void; redo: () => void } | null>(null);
	let textInteractionMode = $state<AssistantTextInteractionMode>('text');
	function setTextInteractionMode(mode: AssistantTextInteractionMode) {
		textInteractionMode = mode;
		textEditorController?.setInteractionMode(mode);
		textEditorController?.focus();
	}
	let editorMode = $state<EditorMode>('assistant');
	let editorVersion = $state(0);
	let assistantMetadataOpen = $state(true);
	let assistantBodyOpen = $state(true);
	const assistantMetadataStorageKey = 'chordrrific-assistant-metadata-open';
	const assistantBodyStorageKey = 'chordrrific-assistant-body-open';
	let assistantScrollTop = $state(0);
	let textScrollTop = $state(0);
	let textViewVisited = $state(false);
	let savedContent = $state('');
	let assistantIssues = $state<AssistantValidationIssue[]>([]);
	let showAssistantErrors = $state(false);
	let pendingSongId = $state<string | null>(null);
	let pendingExit = $state<'close' | 'view' | null>(null);
	let classificationOpen = $state(false);
	let classificationTab = $state<'tag' | 'collection'>('tag');
	let membershipTargets = $state<string[]>([]);
	let tagDraft = $state<MembershipDraft>({ entries: [], removed: [], availableNew: [] });
	let collectionDraft = $state<MembershipDraft>({ entries: [], removed: [], availableNew: [] });
	let membershipInput = $state('');
	let membershipDrag = $state<{ name: string; source: 'existing' | 'selected' } | null>(null);
	let membershipDropTarget = $state<'existing' | 'selected' | null>(null);
	let busy = $state(false);
	let reordering = $state(false);
	let pendingOrder = $state<{ collectionId: string; ids: string[] } | null>(null);
	let drag = $state<{
		pointerId: number;
		songId: string;
		movingIds: string[];
		targetId: string | null;
		invalidTarget: boolean;
		collectionId: string;
		ids: string[];
	} | null>(null);
	let scrollElement: HTMLDivElement;
	let dragPointer: { x: number; y: number } | null = null;
	let scrollFrame: number | null = null;
	let pendingLibraryIndexFrame: number | null = null;
	let touchStart: { x: number; y: number } | null = null;
	let gestureStart: { x: number; y: number } | null = null;
	const newSongDraft = insertDirective('title');
	function focusOnMount(node: HTMLElement) {
		node.focus();
	}
	function fitAssistantTab(
		toolbar: HTMLElement,
		options: { mode: 'assistant' | 'text'; label: string }
	) {
		let current = options;
		let frame = 0;
		function measure() {
			const leading = toolbar.querySelector<HTMLElement>('.editor-toolbar-leading');
			const actions = toolbar.querySelector<HTMLElement>('.editor-toolbar-actions');
			const tabs = toolbar.querySelector<HTMLElement>('.editor-mode-tabs');
			const caption = toolbar.querySelector<HTMLElement>('.assistant-tab-caption');
			const assistantTab = tabs?.querySelector<HTMLButtonElement>('button:first-child');
			const textTab = tabs?.querySelector<HTMLButtonElement>('button:nth-child(2)');
			if (!leading || !actions || !tabs || !caption || !assistantTab || !textTab) return;
			const fullWidth = caption.scrollWidth;
			const modeSwitch = leading.querySelector<HTMLElement>('.text-editor-mode-switch');
			const buttonStyle = getComputedStyle(assistantTab);
			const buttonChrome =
				Number.parseFloat(buttonStyle.paddingLeft) +
				Number.parseFloat(buttonStyle.paddingRight) +
				Number.parseFloat(buttonStyle.borderLeftWidth) +
				Number.parseFloat(buttonStyle.borderRightWidth);
			const gap = (element: HTMLElement) =>
				Number.parseFloat(getComputedStyle(element).columnGap) || 0;
			const available =
				toolbar.clientWidth -
				actions.getBoundingClientRect().width -
				gap(toolbar) -
				textTab.getBoundingClientRect().width -
				gap(tabs) -
				buttonChrome -
				(modeSwitch ? modeSwitch.getBoundingClientRect().width + gap(leading) : 0);
			caption.style.maxWidth = `${current.mode === 'text' ? Math.min(fullWidth, Math.max(0, Math.floor(available))) : fullWidth}px`;
		}
		function schedule() {
			if (frame) cancelAnimationFrame(frame);
			frame = requestAnimationFrame(() => {
				frame = 0;
				measure();
			});
		}
		const observer = new ResizeObserver(schedule);
		observer.observe(toolbar);
		schedule();
		return {
			update(next: typeof options) {
				current = next;
				schedule();
			},
			destroy() {
				observer.disconnect();
				if (frame) cancelAnimationFrame(frame);
			}
		};
	}
	function revealActiveSort(node: HTMLElement) {
		const frame = requestAnimationFrame(() => {
			const active = node.querySelector<HTMLElement>('[aria-checked="true"]');
			if (!active) return;
			const menu = node.getBoundingClientRect();
			const item = active.getBoundingClientRect();
			if (item.top < menu.top) node.scrollTop -= menu.top - item.top + 8;
			else if (item.bottom > menu.bottom) node.scrollTop += item.bottom - menu.bottom + 8;
		});
		return { destroy: () => cancelAnimationFrame(frame) };
	}

	let searchIndex = $derived(createSongSearch(songs));
	let hasActiveFilters = $derived(filters.length > 0 || search.trim().length > 0);
	let singleFilter = $derived(soleDisplayFilter(filters, search));
	let singleCollection = $derived(soleCollectionFilter(filters, search, collections));
	let selectedInCollection = $derived(
		singleCollection
			? collectionSongIds(singleCollection).filter((id) => selectedIds.includes(id)).length
			: 0
	);
	let visibleSongs = $derived(
		visibleLibrarySongs(
			songs,
			filters,
			search,
			collections,
			searchIndex,
			data.user?.timeZone ?? 'UTC'
		)
	);
	let availableSortFields = $derived(availableSongSortFields(visibleSongs));
	let requestedSort = $derived<SongSortMode>(
		singleCollection
			? collectionSortOverride?.id === singleCollection.id
				? collectionSortOverride.mode
				: 'collection-order'
			: preferredSort
	);
	let effectiveSort = $derived<SongSortMode>(
		requestedSort === 'title' ||
			requestedSort === 'collection-order' ||
			availableSortFields.includes(requestedSort)
			? requestedSort
			: singleCollection
				? 'collection-order'
				: 'title'
	);
	let effectiveDirection = $derived<SongSortDirection>(
		effectiveSort === 'collection-order' || effectiveSort !== requestedSort
			? 'asc'
			: preferredDirection
	);
	let singleFilterLabel = $derived(
		singleFilter
			? `${singleFilter.mode === 'exclude' ? '− ' : ''}${singleFilter.value ?? t($locale, singleFilter.key)}`
			: ''
	);
	let facets = $derived(
		contextualLibraryFacets(visibleSongs, filters, data.user?.timeZone ?? 'UTC')
	);
	let sortedSongs = $derived(
		sortLibrarySongs(visibleSongs, effectiveSort, singleCollection, $locale, effectiveDirection)
	);
	let trashSongs = $derived<Song[]>(
		trashItems.map((item) => ({
			id: item.id,
			title: item.title,
			content: item.content,
			createdAt: item.snapshot.createdAt,
			updatedAt: item.snapshot.updatedAt,
			importedAt: item.snapshot.importedAt ?? null,
			pinnedTone: item.snapshot.pinnedTone ?? null,
			pinnedNotation: item.snapshot.pinnedNotation ?? null,
			pinnedInstrument: item.snapshot.pinnedInstrument ?? null,
			pinnedChorusMode: item.snapshot.pinnedChorusMode ?? null,
			pinnedChordsMode: item.snapshot.pinnedChordsMode ?? null,
			pinnedChordsSize: item.snapshot.pinnedChordsSize ?? null,
			pinnedChordsRows: item.snapshot.pinnedChordsRows ?? null,
			pinnedChordsScrollGlow: item.snapshot.pinnedChordsScrollGlow ?? null,
			tags: (item.snapshot.tags ?? []).map((name) => ({ tagId: name, tag: { id: name, name } })),
			collections: (item.snapshot.collections ?? []).map(({ name }) => ({
				collectionId: name,
				collection: { id: name, name, songs: [] }
			}))
		}))
	);
	let sortedTrashSongs = $derived.by(() => {
		const byId = new Map(trashItems.map((item) => [item.id, item]));
		const collator = new Intl.Collator($locale, { sensitivity: 'base', numeric: true });
		const direction = trashSortDirection === 'asc' ? 1 : -1;
		return [...trashSongs].sort((a, b) => {
			const first = byId.get(a.id)!;
			const second = byId.get(b.id)!;
			const order =
				trashSort === 'deletionDate'
					? new Date(first.deletedAt).getTime() - new Date(second.deletedAt).getTime()
					: trashSort === 'template'
						? Number(first.kind === 'template') - Number(second.kind === 'template')
						: collator.compare(a.title, b.title);
			return order * direction || collator.compare(a.title, b.title) || a.id.localeCompare(b.id);
		});
	});
	let displayedSongs = $derived.by(() => {
		if (trashMode) return sortedTrashSongs;
		if (
			!pendingOrder ||
			effectiveSort !== 'collection-order' ||
			pendingOrder.collectionId !== singleCollection?.id
		)
			return sortedSongs;
		const byId = new Map(sortedSongs.map((song) => [song.id, song]));
		const ordered = pendingOrder.ids.flatMap((id) => {
			const song = byId.get(id);
			return song ? [song] : [];
		});
		return ordered.length === sortedSongs.length ? ordered : sortedSongs;
	});
	let modalNavigationSongs = $derived.by(() => {
		if (!tutorialSongId || !modalOpen || displayedSongs.some((song) => song.id === tutorialSongId))
			return displayedSongs;
		const song = songs.find((item) => item.id === tutorialSongId);
		return song ? [song, ...displayedSongs] : displayedSongs;
	});
	let modalSong = $derived((trashMode ? trashSongs : songs).find((song) => song.id === modalId));
	let viewerPinContext = $derived.by((): ViewerPinContext | null => {
		if (trashMode || !modalSong || !singleFilter || singleFilter.mode !== 'include') return null;
		const name = singleFilter.value;
		if (!name) return null;
		if (singleFilter.key === 'collection') {
			const link = modalSong.collections.find(
				(item) => item.collection.name.toLocaleLowerCase() === name.toLocaleLowerCase()
			);
			return link
				? { kind: 'collection', id: link.collectionId, name: link.collection.name }
				: null;
		}
		if (singleFilter.key === 'tag') {
			const link = modalSong.tags.find(
				(item) => item.tag.name.toLocaleLowerCase() === name.toLocaleLowerCase()
			);
			return link ? { kind: 'tag', id: link.tagId, name: link.tag.name } : null;
		}
		return null;
	});
	let viewerContextPins = $derived(
		viewerPinContext?.kind === 'collection'
			? (modalSong?.collections.find((item) => item.collectionId === viewerPinContext.id) ?? null)
			: viewerPinContext?.kind === 'tag'
				? (modalSong?.tags.find((item) => item.tagId === viewerPinContext.id) ?? null)
				: null
	);
	let currentNotation = $derived<Notation>(
		viewerNotation ??
			viewerContextPins?.pinnedNotation ??
			modalSong?.pinnedNotation ??
			data.user?.defaultNotation ??
			defaultUserPreferences.defaultNotation
	);
	let modalIndex = $derived(modalNavigationSongs.findIndex((song) => song.id === modalId));
	$effect(() => {
		const currentId = singleCollection?.id ?? null;
		if (currentId === previousCollectionId) return;
		previousCollectionId = currentId;
		collectionSortOverride = null;
	});
	let existingNames = $derived(
		classificationTab === 'tag'
			? songs.flatMap((song) => song.tags.map((link) => link.tag.name))
			: collections
					.filter((collection) => collection.songs.length > 0)
					.map((collection) => collection.name)
	);
	let membershipDraft = $derived(classificationTab === 'tag' ? tagDraft : collectionDraft);
	let availableNames = $derived(availableMembershipNames(existingNames, membershipDraft));
	async function loadCatalog() {
		try {
			const [loadedSongs, loadedCollections, loadedTrash] = await Promise.all([
				request<Song[]>('/api/songs'),
				request<Collection[]>('/api/collections'),
				data.user?.useTrash ? request<TrashEntry[]>('/api/trash') : Promise.resolve([])
			]);
			songs = loadedSongs;
			collections = loadedCollections;
			window.dispatchEvent(
				new CustomEvent('chordrrific:tutorial-collections-change', {
					detail: { hasCollections: loadedCollections.length > 0 }
				})
			);
			trashItems = loadedTrash;
			if (filters.length)
				filters = retainAvailableFacets(
					filters,
					libraryFacets(loadedSongs, data.user?.timeZone ?? 'UTC')
				);
			selectedIds = selectedIds.filter((id) =>
				(trashMode ? loadedTrash : loadedSongs).some((item) => item.id === id)
			);
			applyImportIntent();
		} catch (cause) {
			void notify(
				'error',
				t($locale, 'error'),
				cause instanceof Error ? cause.message : String(cause)
			);
		} finally {
			catalogLoaded = true;
		}
	}
	function applyImportIntent(): void {
		const stored =
			typeof sessionStorage !== 'undefined'
				? sessionStorage.getItem('chordrrific-select-import-songId')
				: null;
		if (!stored) return;
		const song = songs.find((item) => item.id === stored);
		if (!song || !song.importedAt) {
			sessionStorage.removeItem('chordrrific-select-import-songId');
			return;
		}
		const values = dateValues(song.importedAt, true, data.user?.timeZone ?? 'UTC');
		const timestamp = values[values.length - 1];
		if (!timestamp) {
			sessionStorage.removeItem('chordrrific-select-import-songId');
			return;
		}
		filters = [{ key: 'importationDate', value: timestamp, mode: 'include' }];
		expanded = expanded.includes('importationDate') ? expanded : [...expanded, 'importationDate'];
		expandedValueIds = [
			`importationDate:${timestamp.slice(0, 4)}`,
			`importationDate:${timestamp.slice(0, 7)}`,
			`importationDate:${timestamp.slice(0, 10)}`
		];
		revealValue = { key: 'importationDate', value: timestamp };
		sessionStorage.removeItem('chordrrific-select-import-songId');
	}
	onMount(() => {
		presentationTab = presentationTabId('controller');
		const discoverPresentation = () => {
			void request<PresentationSnapshot | null>('/api/presentations')
				.then((active) => {
					if (active) followPresentation(active);
					else if (presentation) applyPresentationSnapshot(null);
				})
				.catch(() => undefined);
		};
		discoverPresentation();
		const presentationDiscovery = setInterval(discoverPresentation, 5_000);
		const unregisterBack = registerAppBackHandler(handleLibraryBack);
		window.addEventListener('chordrrific:tutorial-discard-editor', discardTutorialEditor);
		window.addEventListener('chordrrific:tutorial-open-song', openTutorialSong);
		window.addEventListener(tutorialEditorModeEvent, handleTutorialEditorMode);
		window.addEventListener(themeChangedEvent, handleThemeChanged);
		initEditorZoom();
		editorMode = readEditorMode(data.user?.id);
		assistantMetadataOpen = localStorage.getItem(assistantMetadataStorageKey) !== 'false';
		assistantBodyOpen = localStorage.getItem(assistantBodyStorageKey) !== 'false';
		const savedSort = localStorage.getItem('chordrrific-song-sort');
		if (isSongSortKey(savedSort)) preferredSort = savedSort;
		const savedDirection = localStorage.getItem('chordrrific-song-sort-direction');
		if (savedDirection === 'asc' || savedDirection === 'desc') preferredDirection = savedDirection;
		try {
			const saved = JSON.parse(localStorage.getItem('chordrrific-pinned-facets') ?? '[]');
			if (Array.isArray(saved))
				pinned = saved.filter((key): key is FacetKey => typeof key === 'string');
			expanded = [...pinned];
		} catch {
			pinned = [];
		}
		const unsubscribe = catalogRevision.subscribe(() => void loadCatalog());
		return () => {
			clearInterval(presentationDiscovery);
			presentationUnsubscribe();
			unregisterBack();
			window.removeEventListener('chordrrific:tutorial-discard-editor', discardTutorialEditor);
			window.removeEventListener('chordrrific:tutorial-open-song', openTutorialSong);
			window.removeEventListener(tutorialEditorModeEvent, handleTutorialEditorMode);
			window.removeEventListener(themeChangedEvent, handleThemeChanged);
			unsubscribe();
			cancelDrag();
			if (pendingLibraryIndexFrame !== null) cancelAnimationFrame(pendingLibraryIndexFrame);
		};
	});
	$effect(() => {
		if (modalOpen && modalMode === 'view' && modalSong) return;
		presentationViewerKey = null;
		presentationView = null;
		presentationController?.viewerClosed();
	});
	function flashLibraryCard(card: HTMLElement) {
		card.classList.remove('index-highlight');
		void card.offsetWidth;
		card.classList.add('index-highlight');
	}
	function flashAfterLibraryScroll(card: HTMLElement, destination: number) {
		let previousPosition = scrollElement.scrollTop;
		let moved = false;
		let stableFrames = 0;
		const startedAt = performance.now();
		const checkPosition = () => {
			pendingLibraryIndexFrame = null;
			if (!card.isConnected) return;
			const position = scrollElement.scrollTop;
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
				flashLibraryCard(card);
				return;
			}
			pendingLibraryIndexFrame = requestAnimationFrame(checkPosition);
		};
		pendingLibraryIndexFrame = requestAnimationFrame(checkPosition);
	}
	async function jumpToLibrarySong(song: Song) {
		libraryIndexOpen = false;
		if (pendingLibraryIndexFrame !== null) cancelAnimationFrame(pendingLibraryIndexFrame);
		pendingLibraryIndexFrame = null;
		await tick();
		const card = [...scrollElement.querySelectorAll<HTMLElement>('.song-card')].find(
			(item) => item.dataset.songId === song.id
		);
		if (!card) return;
		const viewport = scrollElement.getBoundingClientRect();
		const bounds = card.getBoundingClientRect();
		const destination = Math.max(
			0,
			Math.min(
				scrollElement.scrollTop + bounds.top - viewport.top - (viewport.height - bounds.height) / 2,
				scrollElement.scrollHeight - scrollElement.clientHeight
			)
		);
		if (Math.abs(destination - scrollElement.scrollTop) < 1) {
			flashLibraryCard(card);
			return;
		}
		scrollElement.scrollTo({ top: destination, behavior: 'smooth' });
		flashAfterLibraryScroll(card, destination);
	}

	function chooseFacet(key: FacetKey, value: string | undefined, additive: boolean) {
		trashMode = false;
		filters = additive ? cycleFacet(filters, key, value, true) : selectFacet(key, value);
		selectedIds = [];
		if (!additive && window.innerWidth <= 800) sidebarOpen = false;
	}
	function filterFromCard(key: FacetKey, value: string) {
		trashMode = false;
		filters = [{ key, value, mode: 'include' }];
		search = '';
		selectedIds = [];
		sidebarOpen = false;
	}
	function clearAllFilters() {
		trashMode = false;
		filters = [];
		search = '';
		selectedIds = [];
	}
	function openTrash() {
		if (modalOpen) forceCloseSong();
		trashMode = true;
		filters = [];
		search = '';
		selectedIds = [];
		libraryIndexOpen = false;
		sortMenuOpen = false;
		sidebarOpen = false;
	}
	function togglePin(key: FacetKey) {
		pinned = pinned.includes(key) ? pinned.filter((item) => item !== key) : [...pinned, key];
		if (pinned.includes(key) && !expanded.includes(key)) expanded = [...expanded, key];
		localStorage.setItem('chordrrific-pinned-facets', JSON.stringify(pinned));
	}
	function toggleExpanded(key: FacetKey) {
		expanded = expanded.includes(key)
			? expanded.filter((item) => item !== key)
			: [...expanded, key];
	}
	function toggleExpandedValue(key: FacetKey, value: string): void {
		const id = `${key}:${value}`;
		expandedValueIds = expandedValueIds.includes(id)
			? expandedValueIds.filter((entry) => entry !== id)
			: [...expandedValueIds, id];
	}
	function touchBegin(event: TouchEvent) {
		if (window.innerWidth > 800 || modalOpen) return;
		if (event.target instanceof Element && event.target.closest('.song-drag-handle')) return;
		const touch = event.touches[0];
		if (touch && (sidebarOpen || touch.clientX < 40))
			touchStart = { x: touch.clientX, y: touch.clientY };
	}
	function touchEnd(event: TouchEvent) {
		if (!touchStart || modalOpen) return;
		const touch = event.changedTouches[0];
		if (touch && Math.abs(touch.clientY - touchStart.y) < 65) {
			const distance = touch.clientX - touchStart.x;
			if (distance > 70) sidebarOpen = true;
			if (distance < -70) sidebarOpen = false;
		}
		touchStart = null;
	}
	function resetEditorViewState() {
		assistantScrollTop = 0;
		textScrollTop = 0;
		textViewVisited = false;
		assistantIssues = [];
		showAssistantErrors = false;
	}
	function selectEditorMode(mode: EditorMode, remember = true): void {
		if (editorMode !== mode) {
			if (mode === 'text') {
				content = serializeAssistantSong(parseAssistantSong(content));
				if (!textViewVisited) {
					textScrollTop = assistantScrollTop;
					textViewVisited = true;
				}
				textHistory = { canUndo: false, canRedo: false };
			} else {
				editorZoomOpen = false;
				assistantHistory = { canUndo: false, canRedo: false };
				editorVersion++;
			}
			editorMode = mode;
		}
		if (remember) rememberEditorMode(data.user?.id, mode);
	}
	function handleTutorialEditorMode(event: Event): void {
		if (!(event instanceof CustomEvent)) return;
		const mode: unknown = event.detail?.mode;
		if (mode === 'restore') {
			selectEditorMode(readEditorMode(data.user?.id), false);
		} else if (mode === 'assistant' || mode === 'text') {
			selectEditorMode(mode, false);
		}
	}
	function openSong(
		song: Song,
		mode: 'view' | 'edit' = 'view',
		returnTo: 'close' | 'view' = 'close'
	) {
		resetEditorViewState();
		viewerNotation = null;
		editorMode = readEditorMode(data.user?.id);
		editorVersion++;
		sortMenuOpen = false;
		libraryIndexOpen = false;
		positionMenuOpen = false;
		editorZoomOpen = false;
		shareMenu = null;
		modalId = song.id;
		creating = false;
		modalMode = mode;
		editorReturn = returnTo;
		content = song.content;
		savedContent = song.content;
		modalOpen = true;
		pendingSongId = null;
		pendingExit = null;
	}
	function openTutorialSong(event: Event) {
		if (modalOpen || !catalogLoaded || !songs.length) return;
		const mode = event instanceof CustomEvent && event.detail?.mode === 'edit' ? 'edit' : 'view';
		const song = !trashMode && displayedSongs.length ? displayedSongs[0] : songs[0];
		if (!song) return;
		tutorialPreviousTrashMode = trashMode;
		trashMode = false;
		tutorialSongId = song.id;
		openSong(song, mode);
	}
	function newSong() {
		globalTemplatesOpen = true;
		userTemplatesOpen = true;
		templatePickerOpen = true;
		void loadTemplates();
	}
	function closeTemplatePicker() {
		templatePickerOpen = false;
	}
	async function loadTemplates() {
		try {
			templates = await request<SongTemplate[]>('/api/templates');
		} catch (cause) {
			void notify(
				'error',
				t($locale, 'error'),
				cause instanceof Error ? cause.message : String(cause)
			);
		}
	}
	function startSongFromTemplate(template?: SongTemplate) {
		resetEditorViewState();
		viewerNotation = null;
		editorMode = readEditorMode(data.user?.id);
		editorVersion++;
		sortMenuOpen = false;
		libraryIndexOpen = false;
		positionMenuOpen = false;
		editorZoomOpen = false;
		shareMenu = null;
		templatePickerOpen = false;
		templateEditing = false;
		templateId = null;
		modalId = null;
		creating = true;
		modalMode = 'edit';
		editorReturn = 'close';
		content = template?.content ?? newSongDraft.text;
		savedContent = content;
		modalOpen = true;
		pendingSongId = null;
		pendingExit = null;
	}
	function editTemplate(scope: 'global' | 'user', template?: SongTemplate) {
		resetEditorViewState();
		viewerNotation = null;
		editorMode = readEditorMode(data.user?.id);
		editorVersion++;
		if (scope === 'global' && !data.user?.isAdmin) return;
		templateScope = scope;
		templateId = template?.id ?? null;
		templateEditing = true;
		templatePickerOpen = false;
		modalId = null;
		creating = true;
		modalMode = 'edit';
		editorReturn = 'close';
		content = template?.content ?? newSongDraft.text;
		savedContent = content;
		modalOpen = true;
		pendingExit = null;
	}
	function createTemplate(scope: 'global' | 'user') {
		if (scope === 'global') globalTemplatesOpen = true;
		else userTemplatesOpen = true;
		editTemplate(scope);
	}
	function offerDeleteUndo(trashIds: readonly string[], temporaryUndoUntil: string | null = null) {
		if (!trashIds.length) return;
		notifyUndoable(
			t($locale, 'deleted'),
			t($locale, 'undo'),
			async () => {
				await request('/api/trash', 'POST', { items: trashIds });
				await loadCatalog();
				await loadTemplates();
			},
			temporaryUndoUntil
				? {
						durationMs: Math.min(10_000, Math.max(0, Date.parse(temporaryUndoUntil) - Date.now())),
						onDismiss: async () => {
							await request('/api/trash', 'DELETE', { items: trashIds });
						}
					}
				: {}
		);
	}
	async function deleteTemplateItem(template: SongTemplate) {
		if (
			!(await confirmAction(
				data.user?.useTrash
					? t($locale, 'confirmMoveToTrash')
					: t($locale, 'confirmDeleteTemplate'),
				{ destructive: true }
			))
		)
			return;
		busy = true;
		try {
			const result = await request<{ trashId: string | null }>(
				`/api/templates/${template.id}`,
				'DELETE'
			);
			await loadTemplates();
			await loadCatalog();
			if (result.trashId) offerDeleteUndo([result.trashId]);
			else notifyTransient('success', t($locale, 'deleted'));
		} catch (cause) {
			void notify(
				'error',
				t($locale, 'error'),
				cause instanceof Error ? cause.message : String(cause)
			);
		} finally {
			busy = false;
		}
	}
	function forceCloseSong() {
		modalOpen = false;
		editorReturn = 'close';
		positionMenuOpen = false;
		editorZoomOpen = false;
		shareMenu = null;
		creating = false;
		content = '';
		savedContent = '';
		pendingSongId = null;
		pendingExit = null;
		tutorialSongId = null;
		if (tutorialPreviousTrashMode) trashMode = true;
		tutorialPreviousTrashMode = false;
		templateEditing = false;
		templateId = null;
	}
	function finishLeavingEditor(action: 'close' | 'view') {
		pendingExit = null;
		content = savedContent;
		if (templateEditing) {
			forceCloseSong();
			templatePickerOpen = true;
			return;
		}
		if (action === 'close') forceCloseSong();
		else modalMode = 'view';
	}
	function discardTutorialEditor() {
		if (modalOpen && modalMode === 'edit' && !busy) finishLeavingEditor('close');
	}
	function requestLeaveEditor(action: 'close' | 'view') {
		if (busy) return;
		if (modalMode === 'edit' && content !== savedContent) {
			pendingExit = action;
			return;
		}
		finishLeavingEditor(action);
	}
	function currentEditorExitAction(): 'close' | 'view' {
		return creating ? 'close' : editorReturn;
	}
	function leaveCurrentEditor() {
		requestLeaveEditor(currentEditorExitAction());
	}
	function stayInEditor() {
		if (busy) return;
		pendingSongId = null;
		pendingExit = null;
	}
	function leaveEditorWithoutSaving() {
		if (busy) return;
		const target = pendingSongId;
		if (target) {
			const song = songs.find((item) => item.id === target);
			if (song) openSong(song, 'edit', editorReturn);
			else stayInEditor();
			return;
		}
		if (pendingExit) finishLeavingEditor(pendingExit);
	}
	function switchMode() {
		positionMenuOpen = false;
		editorZoomOpen = false;
		shareMenu = null;
		if (modalMode === 'edit') {
			requestLeaveEditor(creating ? 'close' : 'view');
		} else {
			resetEditorViewState();
			editorMode = readEditorMode(data.user?.id);
			editorVersion++;
			content = modalSong?.content ?? '';
			savedContent = content;
			modalMode = 'edit';
			editorReturn = 'view';
		}
	}
	function goToSong(song: Song) {
		positionMenuOpen = false;
		if (song.id === modalId) return;
		if (modalMode === 'edit' && content !== savedContent) {
			pendingSongId = song.id;
			return;
		}
		openSong(song, modalMode, editorReturn);
	}
	function handleLibraryBack(): boolean {
		if (drag) {
			cancelDrag();
			return true;
		}
		if (busy) return true;
		if (classificationOpen) {
			classificationOpen = false;
			return true;
		}
		if (editorZoomOpen) {
			editorZoomOpen = false;
			return true;
		}
		if (positionMenuOpen) {
			positionMenuOpen = false;
			return true;
		}
		if (shareMenu) {
			shareMenu = null;
			return true;
		}
		if (libraryIndexOpen) {
			libraryIndexOpen = false;
			return true;
		}
		if (sortMenuOpen) {
			sortMenuOpen = false;
			return true;
		}
		if (templatePickerOpen) {
			closeTemplatePicker();
			return true;
		}
		if (modalOpen) {
			if (modalMode === 'edit') leaveCurrentEditor();
			else forceCloseSong();
			return true;
		}
		if (sidebarOpen) {
			sidebarOpen = false;
			return true;
		}
		if (selectedIds.length) {
			selectedIds = [];
			return true;
		}
		if (hasActiveFilters || trashMode) {
			clearAllFilters();
			return true;
		}
		return false;
	}
	function dialogLayerOpen() {
		return document.querySelector('[data-dialog-layer]') !== null;
	}
	function navigateSong(delta: number) {
		if (dialogLayerOpen()) return;
		const song = modalNavigationSongs[modalIndex + delta];
		if (song) goToSong(song);
	}
	function gestureBegin(x: number, y: number, target: EventTarget | null) {
		gestureStart = null;
		if (
			dialogLayerOpen() ||
			creating ||
			pendingSongId ||
			pendingExit ||
			!(target instanceof Element)
		)
			return;
		if (
			target.closest(
				'button, a, input, textarea, select, .chordpro-editor, [contenteditable="true"], .chord-diagram-dialog'
			)
		)
			return;
		gestureStart = { x, y };
	}
	function gestureEnd(x: number, y: number) {
		if (!gestureStart) return;
		const dx = x - gestureStart.x;
		const dy = y - gestureStart.y;
		gestureStart = null;
		if (dialogLayerOpen()) return;
		if (Math.abs(dx) >= 80 && Math.abs(dy) <= 65) navigateSong(dx > 0 ? -1 : 1);
	}
	function keydown(event: KeyboardEvent) {
		// Chord mode blurs its editor, so the event can target the page while a dialog is open.
		if (
			dialogLayerOpen() ||
			(event.target instanceof Element && event.target.closest('[data-dialog-layer]'))
		)
			return;
		if (event.ctrlKey || event.metaKey) modifierHeld = true;
		if (event.key === 'Escape') {
			if (drag) {
				cancelDrag();
				return;
			}
			if (editorZoomOpen) {
				editorZoomOpen = false;
				return;
			}
			if (positionMenuOpen) {
				positionMenuOpen = false;
				return;
			}
			if (libraryIndexOpen) {
				libraryIndexOpen = false;
				return;
			}
			if (shareMenu) {
				shareMenu = null;
				return;
			}
			if (pendingExit) {
				if (!busy) pendingExit = null;
			} else if (pendingSongId) {
				if (!busy) pendingSongId = null;
			} else if (classificationOpen) {
				if (!busy) classificationOpen = false;
			} else if (modalOpen) {
				if (modalMode === 'edit') leaveCurrentEditor();
				else forceCloseSong();
			} else if (templatePickerOpen) templatePickerOpen = false;
			else if (sortMenuOpen) sortMenuOpen = false;
			else sidebarOpen = false;
			return;
		}
		if (!modalOpen || creating || pendingSongId || pendingExit || classificationOpen || shareMenu)
			return;
		if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
		if (
			event.target instanceof Element &&
			event.target.closest('input, textarea, select, .chordpro-editor, [contenteditable="true"]')
		)
			return;
		event.preventDefault();
		navigateSong(event.key === 'ArrowLeft' ? -1 : 1);
	}
	function keyup(event: KeyboardEvent) {
		modifierHeld = event.ctrlKey || event.metaKey;
	}
	function beforeUnload(event: BeforeUnloadEvent) {
		if (modalOpen && modalMode === 'edit' && content !== savedContent) {
			event.preventDefault();
			event.returnValue = '';
		}
	}
	function cardOpen(song: Song, event: MouseEvent) {
		if (event.ctrlKey || event.metaKey || modifierHeld) {
			toggleSongSelection(song.id);
			return;
		}
		openSong(song);
	}
	function chooseSort(mode: SongSortMode) {
		if (singleCollection) collectionSortOverride = { id: singleCollection.id, mode };
		if (mode !== 'collection-order') {
			preferredDirection = requestedSort === mode && preferredDirection === 'asc' ? 'desc' : 'asc';
			preferredSort = mode;
			localStorage.setItem('chordrrific-song-sort', mode);
			localStorage.setItem('chordrrific-song-sort-direction', preferredDirection);
		}
		sortMenuOpen = false;
		cancelDrag();
	}
	function chooseTrashSort(mode: typeof trashSort) {
		trashSortDirection = trashSort === mode && trashSortDirection === 'asc' ? 'desc' : 'asc';
		trashSort = mode;
		sortMenuOpen = false;
	}
	function sortOptionLabel(mode: SongSortKey): string {
		const label = t($locale, mode);
		return effectiveSort === mode
			? `${label}, ${t($locale, effectiveDirection === 'asc' ? 'ascending' : 'descending')}`
			: label;
	}
	function closeMenusOutside(event: PointerEvent) {
		if (!(event.target instanceof Element)) return;
		if (sortMenuOpen && !event.target.closest('.library-sort-control')) sortMenuOpen = false;
		if (libraryIndexOpen && !event.target.closest('.library-index-control'))
			libraryIndexOpen = false;
		if (positionMenuOpen && !event.target.closest('.song-position-control'))
			positionMenuOpen = false;
		if (editorZoomOpen && !event.target.closest('.editor-zoom-control')) editorZoomOpen = false;
		if (shareMenu && !event.target.closest('.song-share-control')) shareMenu = null;
	}
	function toggleShareMenu(key: string) {
		shareMenu = shareMenu === key ? null : key;
		sortMenuOpen = false;
		libraryIndexOpen = false;
		positionMenuOpen = false;
	}
	async function shareSongs(targets: readonly Song[]) {
		shareMenu = null;
		try {
			const bundle = buildChordProExport(targets, collections, {
				includeCollections: data.user?.exportCollections ?? true,
				includeTags: data.user?.exportTags ?? true
			});
			await deliverChordProExport(bundle);
		} catch (cause) {
			if (cause instanceof DOMException && cause.name === 'AbortError') return;
			void notify(
				'error',
				t($locale, 'error'),
				cause instanceof Error ? cause.message : String(cause)
			);
		}
	}
	function shareSelectedSongs() {
		const selected = new Set(selectedIds);
		const ordered = [
			...displayedSongs,
			...songs.filter((song) => !displayedSongs.some((visible) => visible.id === song.id))
		];
		void shareSongs(ordered.filter((song) => selected.has(song.id)));
	}
	function toggleSongSelection(id: string) {
		selectedIds = selectedIds.includes(id)
			? selectedIds.filter((selectedId) => selectedId !== id)
			: [...selectedIds, id];
	}
	function dragTargetAt(x: number, y: number): string | null {
		const element = document.elementFromPoint(x, y);
		if (!(element instanceof Element) || !scrollElement?.contains(element)) return null;
		return element.closest<HTMLElement>('[data-song-id]')?.dataset.songId ?? null;
	}
	function updateDragTarget(x: number, y: number) {
		if (!drag) return;
		const targetId = dragTargetAt(x, y);
		const invalidTarget =
			targetId !== null &&
			shiftSelectedSongs(drag.ids, drag.movingIds, drag.songId, targetId) === null;
		if (targetId !== drag.targetId || invalidTarget !== drag.invalidTarget)
			drag = { ...drag, targetId, invalidTarget };
	}
	function autoScrollDrag() {
		if (!drag || !dragPointer || !scrollElement) return;
		const rect = scrollElement.getBoundingClientRect();
		const { x, y } = dragPointer;
		const edge = 48;
		const speed =
			y >= rect.top && y < rect.top + edge
				? -10
				: y <= rect.bottom && y > rect.bottom - edge
					? 10
					: 0;
		if (speed && x >= rect.left && x <= rect.right) {
			scrollElement.scrollTop += speed;
			updateDragTarget(x, y);
		}
		scrollFrame = requestAnimationFrame(autoScrollDrag);
	}
	function cancelDrag() {
		if (scrollFrame !== null) cancelAnimationFrame(scrollFrame);
		scrollFrame = null;
		dragPointer = null;
		drag = null;
	}
	function startDrag(event: PointerEvent, songId: string) {
		if (
			(event.pointerType === 'mouse' && event.button !== 0) ||
			!singleCollection ||
			effectiveSort !== 'collection-order' ||
			reordering
		)
			return;
		const ids = collectionSongIds(singleCollection);
		if (ids.length < 2) return;
		const movingIds = selectedIds.includes(songId)
			? ids.filter((id) => selectedIds.includes(id))
			: [songId];
		event.preventDefault();
		(event.currentTarget as HTMLButtonElement).setPointerCapture(event.pointerId);
		dragPointer = { x: event.clientX, y: event.clientY };
		drag = {
			pointerId: event.pointerId,
			songId,
			movingIds,
			targetId: null,
			invalidTarget: false,
			collectionId: singleCollection.id,
			ids
		};
		scrollFrame = requestAnimationFrame(autoScrollDrag);
	}
	function moveDrag(event: PointerEvent) {
		if (!drag || event.pointerId !== drag.pointerId) return;
		dragPointer = { x: event.clientX, y: event.clientY };
		updateDragTarget(event.clientX, event.clientY);
	}
	function endDrag(event: PointerEvent) {
		if (!drag || event.pointerId !== drag.pointerId) return;
		const active = drag;
		const targetId = dragTargetAt(event.clientX, event.clientY);
		cancelDrag();
		if (!targetId || singleCollection?.id !== active.collectionId) return;
		const next = shiftSelectedSongs(active.ids, active.movingIds, active.songId, targetId);
		if (next) void saveCollectionOrder(active.collectionId, next);
	}
	function keyReorder(songId: string, delta: number) {
		if (!singleCollection || effectiveSort !== 'collection-order' || reordering) return;
		const ids = collectionSongIds(singleCollection);
		const targetId = ids[ids.indexOf(songId) + delta];
		if (!targetId) return;
		const movingIds = selectedIds.includes(songId)
			? ids.filter((id) => selectedIds.includes(id))
			: [songId];
		const next = shiftSelectedSongs(ids, movingIds, songId, targetId);
		if (next) void saveCollectionOrder(singleCollection.id, next);
	}
	async function saveCollectionOrder(collectionId: string, ids: string[]) {
		const collection = collections.find((item) => item.id === collectionId);
		if (!collection || reordering || !withSongOrder(collection, ids)) return;
		const current = collectionSongIds(collection);
		if (ids.every((id, index) => id === current[index])) return;
		reordering = true;
		pendingOrder = { collectionId, ids };
		try {
			await request(`/api/collections/${collectionId}/songs`, 'PUT', { songIds: ids });
			const latest = collections.find((item) => item.id === collectionId);
			const reordered = latest && withSongOrder(latest, ids);
			if (reordered)
				collections = collections.map((item) => (item.id === collectionId ? reordered : item));
			else await loadCatalog();
		} catch (cause) {
			void notify(
				'error',
				t($locale, 'error'),
				cause instanceof Error ? cause.message : String(cause)
			);
		} finally {
			pendingOrder = null;
			reordering = false;
		}
	}
	function validateBeforeSave(): boolean {
		const issues =
			editorMode === 'assistant'
				? assistantIssues
				: validateAssistantSong(parseAssistantSong(content));
		assistantIssues = issues;
		showAssistantErrors = issues.length > 0;
		if (!issues.length) return true;
		const messages = [
			...new Set(
				issues.map((issue) =>
					t(
						$locale,
						issue.code === 'emptyText'
							? 'assistantEmptyText'
							: issue.code === 'emptyKey'
								? 'assistantEmptyKey'
								: issue.code === 'emptyBis'
									? 'assistantEmptyBis'
									: issue.code === 'bisEnvironment'
										? 'assistantBisEnvironment'
										: 'assistantEmptySection'
					)
				)
			)
		];
		void notify('error', t($locale, 'error'), messages.join(' '));
		return false;
	}
	function formatEditorContent() {
		try {
			content = formatChordPro(content);
		} catch (cause) {
			void notify(
				'error',
				t($locale, 'error'),
				cause instanceof Error ? cause.message : String(cause)
			);
		}
	}
	async function persistSong(): Promise<boolean> {
		if (!validateBeforeSave()) return false;
		busy = true;
		try {
			const formatted = normalizeSongForSave(content);
			if (!hasTitleDirective(formatted)) throw new Error(t($locale, 'titleDirectiveRequired'));
			titleFromChordPro(formatted);
			const song = await request<Song>(
				creating ? '/api/songs' : `/api/songs/${modalId}`,
				creating ? 'POST' : 'PATCH',
				{ content: formatted }
			);
			await loadCatalog();
			modalId = song.id;
			creating = false;
			content = song.content;
			savedContent = song.content;
			notifyTransient('success', t($locale, 'saved'));
			return true;
		} catch (cause) {
			void notify(
				'error',
				t($locale, 'error'),
				cause instanceof Error ? cause.message : String(cause)
			);
			return false;
		} finally {
			busy = false;
		}
	}
	async function persistTemplate() {
		if (!validateBeforeSave()) return;
		busy = true;
		try {
			const formatted = normalizeSongForSave(content);
			if (!hasTitleDirective(formatted)) throw new Error(t($locale, 'titleDirectiveRequired'));
			titleFromChordPro(formatted);
			await request(
				templateId ? `/api/templates/${templateId}` : '/api/templates',
				templateId ? 'PATCH' : 'POST',
				{ content: formatted, scope: templateScope }
			);
			forceCloseSong();
			templatePickerOpen = true;
			await loadTemplates();
			notifyTransient('success', t($locale, 'saved'));
		} catch (cause) {
			void notify(
				'error',
				t($locale, 'error'),
				cause instanceof ApiError && cause.status === 409
					? t($locale, 'duplicateTemplateName')
					: cause instanceof Error
						? cause.message
						: String(cause)
			);
		} finally {
			busy = false;
		}
	}
	async function saveSong(event: SubmitEvent) {
		event.preventDefault();
		if (templateEditing) return persistTemplate();
		if (await persistSong()) modalMode = 'view';
	}
	async function updateViewerPins(
		patch: SongViewerPinUpdate,
		context: ViewerPinContext | null
	): Promise<boolean> {
		const id = modalId;
		if (!id) return false;
		try {
			if (context) {
				const updated = await request<SongViewerPinUpdate>(
					`/api/songs/${id}/viewer-pins`,
					'PATCH',
					{ contextKind: context.kind, contextId: context.id, ...patch }
				);
				songs = songs.map((song) =>
					song.id !== id
						? song
						: context.kind === 'collection'
							? {
									...song,
									collections: song.collections.map((link) =>
										link.collectionId === context.id ? { ...link, ...updated } : link
									)
								}
							: {
									...song,
									tags: song.tags.map((link) =>
										link.tagId === context.id ? { ...link, ...updated } : link
									)
								}
				);
			} else {
				const updated = await request<SongViewerPins>(`/api/songs/${id}`, 'PATCH', patch);
				songs = songs.map((song) => (song.id === id ? { ...song, ...updated } : song));
			}
			return true;
		} catch (cause) {
			void notify(
				'error',
				t($locale, 'error'),
				cause instanceof Error ? cause.message : String(cause)
			);
			return false;
		}
	}
	async function saveAndLeaveEditor() {
		if (templateEditing) {
			await persistTemplate();
			return;
		}
		const target = pendingSongId;
		const exit = pendingExit;
		if ((!target && !exit) || busy || !(await persistSong())) return;
		if (target) {
			const song = songs.find((item) => item.id === target);
			if (song) openSong(song, 'edit', editorReturn);
			else stayInEditor();
		} else if (exit) finishLeavingEditor(exit);
	}
	async function deleteSongs(ids: readonly string[]) {
		if (trashMode) {
			await removeFromTrash(ids);
			return;
		}
		const deletingEditedSong =
			ids.length === 1 && ids[0] === modalId && modalMode === 'edit' && content !== savedContent;
		if (
			!ids.length ||
			!(await confirmAction(
				data.user?.useTrash
					? t($locale, deletingEditedSong ? 'confirmMoveUnsavedSong' : 'confirmMoveToTrash')
					: deletingEditedSong
						? t($locale, 'confirmDeleteUnsavedSong')
						: ids.length === 1
							? t($locale, 'confirmDelete')
							: t($locale, 'confirmBulkDelete'),
				{ destructive: true }
			))
		)
			return;
		busy = true;
		try {
			const result = await request<{ trashIds: string[]; temporaryUndoUntil: string | null }>(
				'/api/songs',
				'DELETE',
				{ items: ids }
			);
			if (modalId && ids.includes(modalId)) forceCloseSong();
			selectedIds = [];
			await loadCatalog();
			if (result.trashIds.length) offerDeleteUndo(result.trashIds, result.temporaryUndoUntil);
			else void notify('success', t($locale, 'deleted'));
		} catch (cause) {
			void notify(
				'error',
				t($locale, 'error'),
				cause instanceof Error ? cause.message : String(cause)
			);
			await loadCatalog();
		} finally {
			busy = false;
		}
	}
	async function restoreFromTrash(ids: readonly string[]) {
		if (!ids.length || busy) return;
		busy = true;
		try {
			await request('/api/trash', 'POST', { items: ids });
			if (modalId && ids.includes(modalId)) forceCloseSong();
			selectedIds = [];
			await loadCatalog();
			await loadTemplates();
			notifyTransient('success', t($locale, 'restored'));
		} catch (cause) {
			void notify(
				'error',
				t($locale, 'error'),
				cause instanceof Error ? cause.message : String(cause)
			);
		} finally {
			busy = false;
		}
	}
	async function removeFromTrash(ids: readonly string[]) {
		if (
			!ids.length ||
			busy ||
			!(await confirmAction(t($locale, 'confirmPermanentDelete'), { destructive: true }))
		)
			return;
		busy = true;
		try {
			await request('/api/trash', 'DELETE', { items: ids });
			if (modalId && ids.includes(modalId)) forceCloseSong();
			selectedIds = [];
			await loadCatalog();
			notifyTransient('success', t($locale, 'deleted'));
		} catch (cause) {
			void notify(
				'error',
				t($locale, 'error'),
				cause instanceof Error ? cause.message : String(cause)
			);
		} finally {
			busy = false;
		}
	}
	async function emptyTrash() {
		if (
			!trashItems.length ||
			busy ||
			!(await confirmAction(t($locale, 'confirmEmptyTrash'), { destructive: true }))
		)
			return;
		busy = true;
		try {
			await request('/api/trash', 'DELETE', {});
			forceCloseSong();
			selectedIds = [];
			await loadCatalog();
			notifyTransient('success', t($locale, 'deleted'));
		} catch (cause) {
			void notify(
				'error',
				t($locale, 'error'),
				cause instanceof Error ? cause.message : String(cause)
			);
		} finally {
			busy = false;
		}
	}
	function openClassification(ids: string[]) {
		classificationOpen = true;
		classificationTab = 'tag';
		membershipTargets = ids;
		membershipInput = '';
		membershipDrag = null;
		membershipDropTarget = null;
		tagDraft = createMembershipDraft(
			ids.flatMap((id) => {
				const song = songs.find((item) => item.id === id);
				return song ? [song.tags.map((link) => link.tag.name)] : [];
			})
		);
		collectionDraft = createMembershipDraft(
			ids.flatMap((id) => {
				const song = songs.find((item) => item.id === id);
				return song ? [song.collections.map((link) => link.collection.name)] : [];
			})
		);
	}
	function setMembershipDraft(next: MembershipDraft) {
		if (classificationTab === 'tag') tagDraft = next;
		else collectionDraft = next;
	}
	function addMembershipName(value = membershipInput) {
		const fromInput = value === membershipInput;
		const before = membershipDraft;
		const next = addMembershipNames(before, value, existingNames);
		setMembershipDraft(next);
		membershipInput = '';
		if (
			fromInput &&
			classificationTab === 'collection' &&
			next.entries.some(
				(entry) =>
					!existingNames.some(
						(name) => membershipNameKey(name) === membershipNameKey(entry.name)
					) &&
					!before.entries.some(
						(previous) => membershipNameKey(previous.name) === membershipNameKey(entry.name)
					)
			)
		)
			document
				.querySelector('[data-tour="new-collection-input"]')
				?.dispatchEvent(new Event('chordrrific:collection-added', { bubbles: true }));
	}
	function switchClassificationTab(tab: 'tag' | 'collection') {
		if (tab === classificationTab) return;
		if (membershipInput.trim()) addMembershipName();
		classificationTab = tab;
		membershipDrag = null;
		membershipDropTarget = null;
	}
	function membershipKeydown(event: KeyboardEvent) {
		if (event.ctrlKey || event.metaKey || event.isComposing) return;
		if (event.key === ',' || event.key === 'Enter') {
			event.preventDefault();
			addMembershipName();
		}
	}
	function startMembershipDrag(event: DragEvent, name: string, source: 'existing' | 'selected') {
		if (!event.dataTransfer) return;
		event.dataTransfer.effectAllowed = 'move';
		event.dataTransfer.setData('text/plain', name);
		membershipDrag = { name, source };
	}
	function membershipDragOver(event: DragEvent, target: 'existing' | 'selected') {
		if (!membershipDrag || membershipDrag.source === target) return;
		event.preventDefault();
		if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
		membershipDropTarget = target;
	}
	function dropMembership(event: DragEvent, target: 'existing' | 'selected') {
		if (!membershipDrag || membershipDrag.source === target) return;
		event.preventDefault();
		if (target === 'selected') addMembershipName(membershipDrag.name);
		else setMembershipDraft(removeMembershipName(membershipDraft, membershipDrag.name));
		membershipDrag = null;
		membershipDropTarget = null;
	}
	async function saveClassification() {
		if (!classificationOpen || busy) return;
		if (membershipInput.trim()) addMembershipName();
		busy = true;
		try {
			await request('/api/songs/classify', 'PUT', {
				songIds: membershipTargets,
				tags: membershipChanges(tagDraft),
				collections: membershipChanges(collectionDraft)
			});
			document
				.querySelector('[data-tour="save-classification"]')
				?.dispatchEvent(new Event('chordrrific:classification-saved', { bubbles: true }));
			classificationOpen = false;
			selectedIds = [];
			await loadCatalog();
			notifyTransient('success', t($locale, 'saved'));
		} catch (cause) {
			void notify(
				'error',
				t($locale, 'error'),
				cause instanceof Error ? cause.message : String(cause)
			);
		} finally {
			busy = false;
		}
	}
</script>

<svelte:window
	ontouchstart={touchBegin}
	ontouchend={touchEnd}
	onpointermove={moveDrag}
	onpointerdown={closeMenusOutside}
	onpointerup={endDrag}
	onpointercancel={(event) => {
		if (drag?.pointerId === event.pointerId) cancelDrag();
	}}
	onkeydown={keydown}
	onkeyup={keyup}
	onblur={() => (modifierHeld = false)}
	onbeforeunload={beforeUnload}
/>
<svelte:head><title>{t($locale, 'songs')} · Chordrrific</title></svelte:head>
<div class="library-shell">
	{#if sidebarOpen}<button
			class="sidebar-scrim"
			aria-label={t($locale, 'close')}
			onclick={() => (sidebarOpen = false)}
		></button>{/if}
	<aside
		class:open={sidebarOpen}
		class="library-sidebar"
		data-tour="filters-panel"
		aria-label={t($locale, 'filters')}
	>
		<div class="sidebar-title">
			<h2>{t($locale, 'filters')}</h2>
			<button
				class="clear-filters"
				data-tour="clear-filters"
				disabled={!hasActiveFilters && !trashMode}
				aria-label={`${t($locale, 'clearFilters')} ${t($locale, 'filters')}`}
				onclick={clearAllFilters}
			>
				{t($locale, 'clearFilters')}
			</button>
			<button
				class="icon-button mobile-only"
				aria-label={t($locale, 'close')}
				data-tour="filters-close"
				onclick={() => (sidebarOpen = false)}
			>
				<Icon name="close" />
			</button>
		</div>
		<div class="search-field" data-tour="search-field">
			<Icon name="search" size={18} /><input
				type="search"
				bind:value={search}
				disabled={trashMode}
				aria-label={t($locale, 'search')}
				placeholder={t($locale, 'search')}
			/>
			{#if search}<button
					type="button"
					class="icon-button search-clear"
					onclick={() => (search = '')}
					aria-label={t($locale, 'clearTextFilter')}
					title={t($locale, 'clearTextFilter')}
				>
					<Icon name="close" size={16} />
				</button>{/if}
		</div>
		<div class="filter-divider" aria-hidden="true"></div>
		<FacetSidebar
			{facets}
			active={filters}
			{modifierHeld}
			{pinned}
			{expanded}
			expandedValues={expandedValueIds}
			onChoose={chooseFacet}
			onPin={togglePin}
			onExpand={toggleExpanded}
			onExpandValue={toggleExpandedValue}
			{revealValue}
		/>
		{#if data.user?.useTrash}<div class="trash-sidebar-section">
				<div class="filter-divider" aria-hidden="true"></div>
				<button
					type="button"
					class="trash-sidebar-choice"
					data-tour="trash-filter"
					class:active={trashMode}
					onclick={openTrash}
					aria-current={trashMode ? 'page' : undefined}
				>
					<Icon name="trash" size={18} /><span>{t($locale, 'trash')}</span><span
						class="facet-count"
					>
						{trashItems.length}
					</span>
				</button>
			</div>{/if}
	</aside>
	<section
		class="library-main"
		data-tour="library-main"
		data-tour-ready={catalogLoaded}
		data-tour-has-songs={songs.length > 0}
	>
		<div class="library-results-heading">
			<button
				class="icon-button mobile-only"
				data-tour="filters-trigger"
				onclick={() => (sidebarOpen = true)}
				aria-label={t($locale, 'filters')}
				title={t($locale, 'filters')}
			>
				<Icon name="menu" />
			</button>
			<div class="library-index-control" data-tour="library-index">
				<h1 class="library-index-heading">
					<button
						type="button"
						class="library-index-trigger"
						disabled={displayedSongs.length === 0}
						aria-haspopup="menu"
						aria-expanded={libraryIndexOpen}
						title={t($locale, 'chooseSong')}
						onclick={() => {
							libraryIndexOpen = !libraryIndexOpen;
							if (libraryIndexOpen) {
								sortMenuOpen = false;
								shareMenu = null;
							}
						}}
					>
						{#if trashMode}<span class="library-index-title">{t($locale, 'trash')}</span>
						{:else if singleFilter}<span
								class="filter-value-heading"
								class:collection-chip={singleFilter.key === 'collection'}
								class:tag-chip={singleFilter.key === 'tag'}
								title={singleFilterLabel}
							>
								<span>{singleFilterLabel}</span>
							</span>
						{:else}<span class="library-index-title">{t($locale, 'songs')}</span>{/if}
						<span class="library-index-count muted">
							{trashMode
								? trashItems.length
								: visibleSongs.length}{#if !trashMode && !singleFilter && hasActiveFilters}&nbsp;({t(
									$locale,
									'filteredCount'
								)}){/if}
						</span>
					</button>
				</h1>
				{#if libraryIndexOpen}<SongIndexMenu
						songs={displayedSongs}
						metadataSeparator={data.user?.metadataSeparator ??
							defaultUserPreferences.metadataSeparator}
						onChoose={jumpToLibrarySong}
						library
					/>{/if}
			</div>
			{#if hasActiveFilters || trashMode}<div class="library-results-summary">
					<button
						type="button"
						class="icon-button results-clear"
						aria-label={`${t($locale, 'clearFilters')} ${t($locale, 'filters')}`}
						title={t($locale, 'clearFilters')}
						onclick={clearAllFilters}
					>
						<Icon name="close" size={16} />
					</button>
				</div>{/if}
			<div class="library-heading-actions">
				<div class="library-sort-control" data-tour="library-sort">
					<button
						class="icon-button sort-button"
						onclick={() => (sortMenuOpen = !sortMenuOpen)}
						aria-label={`${t($locale, 'sortSongs')}: ${t($locale, trashMode ? trashSort : effectiveSort === 'collection-order' ? 'collectionOrder' : effectiveSort)}`}
						title={t($locale, 'sortSongs')}
						aria-expanded={sortMenuOpen}
					>
						<Icon name="sort" size={20} />
					</button>
					{#if sortMenuOpen}<div
							class="library-sort-menu"
							role="menu"
							tabindex="-1"
							aria-label={t($locale, 'sortSongs')}
							use:revealActiveSort
						>
							{#if trashMode}
								{#each ['title', 'template', 'deletionDate'] as field (field)}<button
										role="menuitemradio"
										aria-checked={trashSort === field}
										class:active={trashSort === field}
										onclick={() => chooseTrashSort(field as typeof trashSort)}
									>
										<span>{t($locale, field as 'title' | 'template' | 'deletionDate')}</span>
										{#if trashSort === field}<Icon
												name={trashSortDirection === 'asc' ? 'arrow-up' : 'arrow-down'}
												size={16}
											/>{/if}
									</button>{/each}
							{:else}
								{#if singleCollection}<button
										data-tour="collection-order-option"
										role="menuitemradio"
										aria-checked={effectiveSort === 'collection-order'}
										class:active={effectiveSort === 'collection-order'}
										onclick={() => chooseSort('collection-order')}
									>
										{t($locale, 'collectionOrder')}
									</button>
									<div class="library-sort-divider" role="separator"></div>{/if}
								<button
									role="menuitemradio"
									aria-checked={effectiveSort === 'title'}
									aria-label={sortOptionLabel('title')}
									class:active={effectiveSort === 'title'}
									onclick={() => chooseSort('title')}
								>
									<span>{t($locale, 'title')}</span>
									{#if effectiveSort === 'title'}<Icon
											name={effectiveDirection === 'asc' ? 'arrow-up' : 'arrow-down'}
											size={16}
										/>{/if}
								</button>
								{#each availableSortFields as field (field)}<button
										role="menuitemradio"
										aria-checked={effectiveSort === field}
										aria-label={sortOptionLabel(field)}
										class:active={effectiveSort === field}
										onclick={() => chooseSort(field)}
									>
										<span>{t($locale, field)}</span>
										{#if effectiveSort === field}<Icon
												name={effectiveDirection === 'asc' ? 'arrow-up' : 'arrow-down'}
												size={16}
											/>{/if}
									</button>{/each}
							{/if}
						</div>{/if}
				</div>
				{#if trashMode}<button
						class="danger empty-trash-button"
						onclick={emptyTrash}
						disabled={busy || !trashItems.length}
					>
						{t($locale, 'emptyTrash')}
					</button>{:else}<button
						class="primary new-song-button"
						data-tour="new-song"
						onclick={newSong}
						aria-label={t($locale, 'newSong')}
						title={t($locale, 'newSong')}
					>
						<Icon name="plus" size={20} />
					</button>{/if}
			</div>
		</div>
		{#if selectedIds.length}<div class="bulk-toolbar" data-tour="bulk-toolbar">
				<div class="bulk-selection-summary">
					<strong>{selectedIds.length} {t($locale, 'selectedCount')}</strong>
					{#if (trashMode ? trashSongs : visibleSongs).some((song) => !selectedIds.includes(song.id))}<button
							class="icon-button"
							data-tour="select-all"
							onclick={() =>
								(selectedIds = [
									...new Set([
										...selectedIds,
										...(trashMode ? trashSongs : visibleSongs).map((song) => song.id)
									])
								])}
							aria-label={t($locale, 'selectAllVisible')}
							title={t($locale, 'selectAllVisible')}
						>
							<Icon name="select-all" size={20} />
						</button>{/if}
				</div>
				{#if trashMode}<button
						class="bulk-action restore-action"
						disabled={busy}
						onclick={() => restoreFromTrash(selectedIds)}
						aria-label={t($locale, 'restore')}
						title={t($locale, 'restore')}
					>
						<Icon name="restore" size={17} /><span class="bulk-action-label">
							{t($locale, 'restore')}
						</span>
					</button>{:else}<button
						class="bulk-action"
						data-tour="bulk-classify"
						onclick={() => openClassification(selectedIds)}
						aria-label={t($locale, 'classify')}
						title={t($locale, 'classify')}
					>
						<Icon name="tag" size={17} /><span class="bulk-action-label">
							{t($locale, 'classify')}
						</span>
					</button><ShareMenu
						variant="bulk"
						open={shareMenu === 'bulk'}
						onToggle={() => toggleShareMenu('bulk')}
						onSelect={shareSelectedSongs}
					/>{/if}<button
					class="bulk-action danger"
					disabled={busy}
					onclick={() => deleteSongs(selectedIds)}
					aria-label={t($locale, 'delete')}
					title={t($locale, 'delete')}
				>
					<Icon name="trash" size={17} /><span class="bulk-action-label">
						{t($locale, 'delete')}
					</span>
				</button><button
					class="icon-button"
					data-tour="selection-cancel"
					onclick={() => (selectedIds = [])}
					aria-label={t($locale, 'cancel')}
					title={t($locale, 'cancel')}
				>
					<Icon name="close" size={17} />
				</button>
			</div>{/if}
		<div class="song-results-scroll" bind:this={scrollElement} onscroll={() => (shareMenu = null)}>
			{#if displayedSongs.length}<div class="song-grid">
					{#each displayedSongs as song, index (song.id)}<SongCard
							{song}
							metadataSeparator={data.user?.metadataSeparator ??
								defaultUserPreferences.metadataSeparator}
							query={trashMode ? '' : search}
							trashed={trashMode}
							template={trashMode &&
								trashItems.some((item) => item.id === song.id && item.kind === 'template')}
							onRestore={() => restoreFromTrash([song.id])}
							number={index + 1}
							selected={selectedIds.includes(song.id)}
							reorderable={!trashMode &&
								singleCollection !== null &&
								effectiveSort === 'collection-order'}
							reorderDisabled={reordering || visibleSongs.length < 2}
							reorderMultiple={selectedIds.includes(song.id) && selectedInCollection > 1}
							dragging={drag?.movingIds.includes(song.id) ?? false}
							dropTarget={drag?.targetId === song.id &&
								drag?.invalidTarget === false &&
								drag?.songId !== song.id}
							dropInvalid={drag?.targetId === song.id && drag?.invalidTarget === true}
							onReorderStart={(event) => startDrag(event, song.id)}
							onReorderKey={(delta) => keyReorder(song.id, delta)}
							onOpen={(event) => cardOpen(song, event)}
							onSelect={() => toggleSongSelection(song.id)}
							onEdit={() => openSong(song, 'edit')}
							shareOpen={shareMenu === song.id}
							onShareToggle={() => toggleShareMenu(song.id)}
							onShare={() => void shareSongs([song])}
							onDelete={() => deleteSongs([song.id])}
							onClassify={() => openClassification([song.id])}
							onFilter={filterFromCard}
						/>{/each}
				</div>
			{:else}<p class="empty-library">
					{trashMode
						? t($locale, 'trashEmpty')
						: songs.length
							? t($locale, 'noResults')
							: t($locale, 'noSongs')}
				</p>{/if}
		</div>
	</section>
</div>

{#if templatePickerOpen}
	<button
		type="button"
		class="dialog-scrim template-picker-scrim"
		tabindex="-1"
		aria-label={t($locale, 'close')}
		onclick={closeTemplatePicker}
	></button>
	<div
		class="template-dialog"
		data-tour="template-dialog"
		role="dialog"
		aria-modal="true"
		aria-label={t($locale, 'selectTemplate')}
		tabindex="-1"
		use:focusOnMount
	>
		<div class="song-dialog-header">
			<strong>{t($locale, 'selectTemplate')}</strong>
			<button
				class="icon-button"
				data-tour="template-close"
				onclick={closeTemplatePicker}
				aria-label={t($locale, 'close')}
			>
				<Icon name="close" />
			</button>
		</div>
		<div class="template-dialog-content">
			<div class="template-list">
				<section class="template-section" data-tour="global-templates">
					<div class="template-section-header">
						<button
							class="template-section-toggle"
							aria-expanded={globalTemplatesOpen}
							aria-controls="global-templates-panel"
							onclick={() => (globalTemplatesOpen = !globalTemplatesOpen)}
						>
							<Icon name="chevron" size={18} />
							{t($locale, 'globalTemplates')}
						</button>
						{#if data.user?.isAdmin}<button
								class="primary new-song-button"
								onclick={() => createTemplate('global')}
								aria-label={t($locale, 'newGlobalTemplate')}
								title={t($locale, 'newGlobalTemplate')}
							>
								<Icon name="plus" size={20} />
							</button>{/if}
					</div>
					<div id="global-templates-panel" hidden={!globalTemplatesOpen}>
						<div class="template-row template-row-empty">
							<button
								class="template-title template-title-empty"
								data-tour="empty-template"
								onclick={() => startSongFromTemplate()}
							>
								{t($locale, 'emptyTemplate')}
							</button>
						</div>
						{#each templates.filter((template) => template.ownerId === null) as template (template.id)}
							<div class="template-row">
								<button class="template-title" onclick={() => startSongFromTemplate(template)}>
									{template.title}
								</button>
								{#if data.user?.isAdmin}
									<button
										class="icon-button"
										onclick={() => editTemplate('global', template)}
										aria-label={`${t($locale, 'edit')}: ${template.title}`}
										title={t($locale, 'edit')}
									>
										<Icon name="edit" />
									</button>
									<button
										class="icon-button danger"
										disabled={busy}
										onclick={() => deleteTemplateItem(template)}
										aria-label={`${t($locale, 'delete')}: ${template.title}`}
										title={t($locale, 'delete')}
									>
										<Icon name="trash" />
									</button>
								{/if}
							</div>
						{/each}
					</div>
				</section>
				<section class="template-section" data-tour="user-templates">
					<div class="template-section-header">
						<button
							class="template-section-toggle"
							aria-expanded={userTemplatesOpen}
							aria-controls="user-templates-panel"
							onclick={() => (userTemplatesOpen = !userTemplatesOpen)}
						>
							<Icon name="chevron" size={18} />
							{t($locale, 'userTemplates')}
						</button>
						<button
							class="primary new-song-button"
							data-tour="new-user-template"
							onclick={() => createTemplate('user')}
							aria-label={t($locale, 'newUserTemplate')}
							title={t($locale, 'newUserTemplate')}
						>
							<Icon name="plus" size={20} />
						</button>
					</div>
					<div id="user-templates-panel" hidden={!userTemplatesOpen}>
						{#each templates.filter((template) => template.ownerId === data.user?.id) as template (template.id)}
							<div class="template-row">
								<button class="template-title" onclick={() => startSongFromTemplate(template)}>
									{template.title}
								</button>
								<button
									class="icon-button"
									onclick={() => editTemplate('user', template)}
									aria-label={`${t($locale, 'edit')}: ${template.title}`}
									title={t($locale, 'edit')}
								>
									<Icon name="edit" />
								</button>
								<button
									class="icon-button danger"
									disabled={busy}
									onclick={() => deleteTemplateItem(template)}
									aria-label={`${t($locale, 'delete')}: ${template.title}`}
									title={t($locale, 'delete')}
								>
									<Icon name="trash" />
								</button>
							</div>
						{/each}
					</div>
				</section>
			</div>
			<div class="actions template-actions">
				<button onclick={closeTemplatePicker}>{t($locale, 'cancel')}</button>
			</div>
		</div>
	</div>
{/if}

{#if modalOpen}
	<div class="dialog-scrim"></div>
	<div
		class="song-dialog"
		data-tour="song-dialog"
		role="dialog"
		tabindex="-1"
		use:focusOnMount
		aria-modal="true"
		aria-label={templateEditing
			? t($locale, templateId ? 'editTemplate' : 'newTemplate')
			: creating
				? t($locale, 'newSong')
				: (modalSong?.title ?? t($locale, 'songs'))}
		ontouchstart={(event) => {
			const touch = event.touches[0];
			if (touch) gestureBegin(touch.clientX, touch.clientY, event.target);
		}}
		ontouchend={(event) => {
			const touch = event.changedTouches[0];
			if (touch) gestureEnd(touch.clientX, touch.clientY);
		}}
		onpointerdown={(event) => {
			if (event.pointerType === 'mouse' && event.button === 0)
				gestureBegin(event.clientX, event.clientY, event.target);
		}}
		onpointerup={(event) => {
			if (event.pointerType === 'mouse') gestureEnd(event.clientX, event.clientY);
		}}
	>
		<div class="song-dialog-header">
			<div class="song-dialog-title" data-tour="song-navigation">
				{#if creating}
					<strong>
						{t(
							$locale,
							templateEditing ? (templateId ? 'editTemplate' : 'newTemplate') : 'newSong'
						)}
					</strong>
				{:else}
					<button
						class="icon-button"
						disabled={modalIndex <= 0}
						onclick={() => navigateSong(-1)}
						aria-label={t($locale, 'previousSong')}
					>
						<Icon name="left" />
					</button>
					<div class="song-position-control">
						<button
							type="button"
							class="song-position-trigger"
							disabled={modalIndex < 0}
							aria-label={`${t($locale, 'chooseSong')}: ${modalIndex >= 0 ? modalIndex + 1 : '—'} / ${modalNavigationSongs.length}`}
							aria-haspopup="menu"
							aria-expanded={positionMenuOpen}
							title={modalSong
								? displaySongTitle(
										modalSong,
										data.user?.metadataSeparator ?? defaultUserPreferences.metadataSeparator
									)
								: undefined}
							onclick={() => (positionMenuOpen = !positionMenuOpen)}
						>
							{modalIndex >= 0 ? modalIndex + 1 : '—'} / {modalNavigationSongs.length}
						</button>
						{#if positionMenuOpen}<SongIndexMenu
								songs={modalNavigationSongs}
								metadataSeparator={data.user?.metadataSeparator ??
									defaultUserPreferences.metadataSeparator}
								activeId={modalId}
								onChoose={goToSong}
							/>{/if}
					</div>
					<button
						class="icon-button"
						disabled={modalIndex < 0 || modalIndex >= modalNavigationSongs.length - 1}
						onclick={() => navigateSong(1)}
						aria-label={t($locale, 'nextSong')}
					>
						<Icon name="right" />
					</button>
				{/if}
			</div>
			<div class="actions">
				{#if !creating && !trashMode}<button
						class="icon-button"
						data-tour="song-mode-switch"
						onclick={switchMode}
						aria-label={t($locale, modalMode === 'view' ? 'edit' : 'view')}
						title={t($locale, modalMode === 'view' ? 'edit' : 'view')}
					>
						<Icon name={modalMode === 'view' ? 'edit' : 'eye'} />
					</button>{#if modalMode === 'view' && modalSong}<button
							class="icon-button"
							onclick={() => openClassification([modalSong.id])}
							aria-label={t($locale, 'classify')}
							title={t($locale, 'classify')}
						>
							<Icon name="tag" />
						</button><ShareMenu
							variant="viewer"
							open={shareMenu === 'viewer'}
							title={displaySongTitle(
								modalSong,
								data.user?.metadataSeparator ?? defaultUserPreferences.metadataSeparator
							)}
							onToggle={() => toggleShareMenu('viewer')}
							onSelect={() => modalSong && void shareSongs([modalSong])}
						/>{/if}<button
						class="icon-button danger"
						disabled={busy || !modalSong}
						onclick={() => modalSong && void deleteSongs([modalSong.id])}
						aria-label={`${t($locale, 'delete')}: ${modalSong ? displaySongTitle(modalSong, data.user?.metadataSeparator ?? defaultUserPreferences.metadataSeparator) : ''}`}
						title={t($locale, 'delete')}
					>
						<Icon name="trash" />
					</button>{/if}{#if trashMode && modalSong}<button
						class="icon-button restore-action"
						disabled={busy}
						onclick={() => restoreFromTrash([modalSong.id])}
						aria-label={t($locale, 'restore')}
						title={t($locale, 'restore')}
					>
						<Icon name="restore" />
					</button><button
						class="icon-button danger"
						disabled={busy}
						onclick={() => removeFromTrash([modalSong.id])}
						aria-label={t($locale, 'delete')}
						title={t($locale, 'delete')}
					>
						<Icon name="trash" />
					</button>{/if}<button
					class="icon-button"
					data-tour="song-close"
					onclick={() => (modalMode === 'edit' ? leaveCurrentEditor() : forceCloseSong())}
					aria-label={t($locale, 'close')}
				>
					<Icon name="close" />
				</button>
			</div>
		</div>
		<div class="song-dialog-body" class:viewer-mode={modalMode === 'view'}>
			{#if modalMode === 'edit'}<form
					onsubmit={saveSong}
					class="song-edit-form"
					data-tour="song-editor"
					use:keyboardShortcuts={{
						onCancel: () => {
							if (editorZoomOpen) editorZoomOpen = false;
							else leaveCurrentEditor();
						}
					}}
				>
					<div
						class="editor-toolbar"
						use:fitAssistantTab={{ mode: editorMode, label: t($locale, 'assistantMode') }}
					>
						<div class="editor-toolbar-leading">
							<div
								class="editor-mode-tabs"
								data-tour="editor-modes"
								role="tablist"
								aria-label={t($locale, 'assistantMode')}
							>
								<button
									type="button"
									role="tab"
									aria-label={t($locale, 'assistantMode')}
									aria-selected={editorMode === 'assistant'}
									class:active={editorMode === 'assistant'}
									onclick={() => selectEditorMode('assistant')}
								>
									<span class="assistant-tab-caption">{t($locale, 'assistantMode')}</span>
								</button>
								<button
									type="button"
									role="tab"
									aria-selected={editorMode === 'text'}
									data-tour="text-tab"
									class:active={editorMode === 'text'}
									onclick={() => selectEditorMode('text')}
								>
									{t($locale, 'textMode')}
								</button>
							</div>
							{#if editorMode === 'text'}<TextEditorModeSwitch
									mode={textInteractionMode}
									onChange={setTextInteractionMode}
								/>{/if}
						</div>
						<div class="editor-toolbar-actions">
							<EditorHistoryButtons
								canUndo={editorMode === 'text' ? textHistory.canUndo : assistantHistory.canUndo}
								canRedo={editorMode === 'text' ? textHistory.canRedo : assistantHistory.canRedo}
								onUndo={() =>
									editorMode === 'text'
										? textEditorController?.undo()
										: assistantHistoryActions?.undo()}
								onRedo={() =>
									editorMode === 'text'
										? textEditorController?.redo()
										: assistantHistoryActions?.redo()}
							/>
							{#if editorMode === 'text'}
								<div class="viewer-menu-control editor-zoom-control">
									<button
										type="button"
										class="viewer-control-button"
										aria-label={`${t($locale, 'zoom')}: ${$editorZoom}%`}
										title={`${t($locale, 'zoom')}: ${$editorZoom}%`}
										aria-expanded={editorZoomOpen}
										onclick={() => (editorZoomOpen = !editorZoomOpen)}
									>
										<Icon name="search" size={20} />
									</button>
									{#if editorZoomOpen}
										<TextZoomPopover value={$editorZoom} onChange={setEditorZoom} />
									{/if}
								</div>{/if}
						</div>
					</div>
					{#if editorMode === 'text'}<div class="song-text-editor">
							<SongTextEditor
								value={content}
								label={t($locale, 'content')}
								notation={currentNotation}
								songKey={parseAssistantSong(content).metadata.key}
								minorChordDisplaySuffix={data.user?.minorChordDisplaySuffix ??
									defaultUserPreferences.minorChordDisplaySuffix}
								extensionPosition={data.user?.extensionPosition ??
									defaultUserPreferences.extensionPosition}
								zoom={$editorZoom}
								bind:mode={textInteractionMode}
								initialScrollTop={textScrollTop}
								onScroll={(scrollTop) => (textScrollTop = scrollTop)}
								initialCursor={creating ? newSongDraft.cursor : undefined}
								autoFocus={false}
								onChange={(value) => (content = value)}
								onHistoryChange={(state) => (textHistory = state)}
								onReady={(ready) => (textEditorController = ready)}
							/>
						</div>
					{:else}{#key editorVersion}<AssistantSongEditor
								value={content}
								zoom={$editorZoom}
								onZoomChange={setEditorZoom}
								initialMetadataOpen={assistantMetadataOpen}
								initialBodyOpen={assistantBodyOpen}
								initialScrollTop={assistantScrollTop}
								onAccordionChange={(metadataOpen, bodyOpen) => {
									assistantMetadataOpen = metadataOpen;
									assistantBodyOpen = bodyOpen;
									localStorage.setItem(assistantMetadataStorageKey, String(metadataOpen));
									localStorage.setItem(assistantBodyStorageKey, String(bodyOpen));
								}}
								onScroll={(scrollTop) => (assistantScrollTop = scrollTop)}
								notation={currentNotation}
								minorChordDisplaySuffix={data.user?.minorChordDisplaySuffix ??
									defaultUserPreferences.minorChordDisplaySuffix}
								extensionPosition={data.user?.extensionPosition ??
									defaultUserPreferences.extensionPosition}
								onChange={(value) => (content = value)}
								onHistoryChange={(state) => (assistantHistory = state)}
								onHistoryReady={(actions) => (assistantHistoryActions = actions)}
								onValidationChange={(issues) => {
									assistantIssues = issues;
									if (!issues.length) showAssistantErrors = false;
								}}
								validationIssues={showAssistantErrors ? assistantIssues : []}
							/>{/key}{/if}
					<div class="actions dialog-actions">
						{#if editorMode === 'text'}<button
								type="button"
								class="secondary"
								onclick={formatEditorContent}
							>
								{t($locale, 'formatSong')}
							</button>{/if}
						<div class="actions dialog-actions-main">
							<button type="button" onclick={leaveCurrentEditor}>
								{t($locale, 'cancel')}
							</button>
							<button class="primary" disabled={busy}>{t($locale, 'save')}</button>
						</div>
					</div>
				</form>
			{:else if modalSong}{#key `${modalSong.id}:${modalSong.content}`}<SongViewer
						song={modalSong}
						context={viewerPinContext}
						contextPins={viewerContextPins}
						query={trashMode ? '' : search}
						readOnly={trashMode}
						preferences={data.user ?? defaultUserPreferences}
						onPinChange={updateViewerPins}
						initialNotation={currentNotation}
						onNotationChange={(notation) => (viewerNotation = notation)}
						presentationAction={trashMode
							? undefined
							: presentation
								? {
										kind: 'control',
										pressed: presentationControlling,
										onClick: () => void togglePresentationControl()
									}
								: { kind: 'start', onClick: () => void startPresentation() }}
						presentationEndAction={presentation && presentationControlling && !trashMode
							? () => void endPresentation()
							: undefined}
						presentationAdvanceAction={presentation && presentationControlling && !trashMode
							? {
									onClick: () => void advancePresentation(),
									disabled: !presentation.displayConnected
								}
							: undefined}
						presentationStatus={presentation
							? !presentation.displayConnected
								? 'offline'
								: presentation.appliedRevision < presentation.revision
									? 'pending'
									: 'applied'
							: undefined}
						onViewStateChange={updatePresentationView}
					/>{/key}{/if}
		</div>
	</div>
{/if}

{#if classificationOpen}
	<div class="dialog-scrim top"></div>
	<div
		class="membership-dialog"
		data-tour="membership-dialog"
		role="dialog"
		tabindex="-1"
		use:focusOnMount
		use:keyboardShortcuts={{
			onSave: () => void saveClassification(),
			onCancel: () => {
				if (!busy) classificationOpen = false;
			}
		}}
		aria-modal="true"
		aria-label={t($locale, 'classify')}
	>
		<div class="membership-header">
			<div
				class="membership-tabs"
				data-tour="membership-tabs"
				role="tablist"
				aria-label={t($locale, 'classify')}
			>
				<button
					id="classification-tags-tab"
					type="button"
					role="tab"
					aria-selected={classificationTab === 'tag'}
					aria-controls="classification-panel"
					title={t($locale, 'tags')}
					onclick={() => switchClassificationTab('tag')}
				>
					<Icon name="tag" size={17} />
					<span>{t($locale, 'tags')}</span>
				</button>
				<button
					id="classification-collections-tab"
					data-tour="collections-tab"
					type="button"
					role="tab"
					aria-selected={classificationTab === 'collection'}
					aria-controls="classification-panel"
					title={t($locale, 'collections')}
					onclick={() => switchClassificationTab('collection')}
				>
					<Icon name="folder" size={17} />
					<span>{t($locale, 'collections')}</span>
				</button>
			</div>
			<button
				class="icon-button"
				data-tour="membership-close"
				disabled={busy}
				onclick={() => (classificationOpen = false)}
				aria-label={t($locale, 'close')}
			>
				<Icon name="close" />
			</button>
		</div>
		{#if classificationTab === 'tag'}
			<TagMembershipSelector
				panelId="classification-panel"
				labelledBy="classification-tags-tab"
				existing={availableNames}
				selected={membershipDraft.entries}
				newValue={membershipInput}
				onNewValueChange={(value) => (membershipInput = value)}
				onExistingSelect={addMembershipName}
				onSelectedSelect={(name) => setMembershipDraft(removeMembershipName(membershipDraft, name))}
				onNewKeydown={membershipKeydown}
				onDragStart={(event, name, area) => startMembershipDrag(event, name, area)}
				onDragEnd={() => {
					membershipDrag = null;
					membershipDropTarget = null;
				}}
				onDragOver={(event, area) => membershipDragOver(event, area)}
				onDrop={(event, area) => dropMembership(event, area)}
				dropTarget={membershipDropTarget}
			/>
		{:else}
			<div
				id="classification-panel"
				class="membership-columns"
				data-tour="collection-lists"
				role="tabpanel"
				aria-labelledby="classification-collections-tab"
			>
				<div class="membership-column">
					<h3>{t($locale, 'existingMemberships')}</h3>
					<ul
						class="membership-list"
						data-tour="existing-collections"
						class:drop-target={membershipDropTarget === 'existing'}
						aria-label={t($locale, 'existingMemberships')}
						ondragover={(event) => membershipDragOver(event, 'existing')}
						ondrop={(event) => dropMembership(event, 'existing')}
					>
						{#each availableNames as name (membershipNameKey(name))}<li>
								<button
									type="button"
									class="membership-item collection-chip"
									title={name}
									aria-label={`${t($locale, 'selectedMemberships')}: ${name}`}
									draggable="true"
									onclick={() => addMembershipName(name)}
									ondragstart={(event) => startMembershipDrag(event, name, 'existing')}
									ondragend={() => {
										membershipDrag = null;
										membershipDropTarget = null;
									}}
								>
									{name}
								</button>
							</li>{/each}
					</ul>
				</div>
				<div class="membership-column">
					<h3>{t($locale, 'selectedMemberships')}</h3>
					<ul
						class="membership-list"
						data-tour="selected-collections"
						class:drop-target={membershipDropTarget === 'selected'}
						aria-label={t($locale, 'selectedMemberships')}
						ondragover={(event) => membershipDragOver(event, 'selected')}
						ondrop={(event) => dropMembership(event, 'selected')}
					>
						{#each membershipDraft.entries as entry (membershipNameKey(entry.name))}<li>
								<button
									type="button"
									class="membership-item collection-chip"
									class:partial={entry.partial}
									title={entry.name}
									aria-label={`${t($locale, 'remove')} ${entry.name}`}
									draggable="true"
									onclick={() =>
										setMembershipDraft(removeMembershipName(membershipDraft, entry.name))}
									ondragstart={(event) => startMembershipDrag(event, entry.name, 'selected')}
									ondragend={() => {
										membershipDrag = null;
										membershipDropTarget = null;
									}}
								>
									{entry.name}
								</button>
							</li>{/each}
					</ul>
					<input
						class="membership-new-input"
						data-tour="new-collection-input"
						bind:value={membershipInput}
						title={t($locale, 'newMembership')}
						aria-label={t($locale, 'newMembership')}
						placeholder={t($locale, 'newMembership')}
						onkeydown={membershipKeydown}
					/>
				</div>
			</div>
		{/if}
		<div class="actions dialog-actions membership-actions">
			<button disabled={busy} onclick={() => (classificationOpen = false)}>
				{t($locale, 'cancel')}
			</button><button
				class="primary"
				data-tour="save-classification"
				disabled={busy}
				onclick={saveClassification}
			>
				{t($locale, 'save')}
			</button>
		</div>
	</div>
{/if}

{#if pendingSongId || pendingExit}
	<UnsavedChangesDialog
		message={t($locale, 'unsavedDiscard')}
		{busy}
		onStay={stayInEditor}
		onLeave={leaveEditorWithoutSaving}
		onSave={saveAndLeaveEditor}
	/>
{/if}
