<script lang="ts">
	import { onMount } from 'svelte';
	import { beforeNavigate, goto, refreshAll } from '$app/navigation';
	import { request } from '#lib/client/api.js';
	import { bisTemplateHelp } from '#lib/client/bis-template-help.js';
	import { confirmAction } from '#lib/client/confirmation.js';
	import { locale, t } from '#lib/client/i18n.js';
	import { keyboardShortcuts } from '#lib/client/keyboard-shortcuts.js';
	import { notifyTransient } from '#lib/client/notifications.js';
	import { expandMetadataTemplate } from '#lib/core/metadata-template.js';
	import {
		transposeDisplayText,
		transposeMetadataNames
	} from '#lib/core/transpose-presentation.js';
	import {
		accidentalModes,
		bisMetadataNames,
		cleanUserPreferencesPatch,
		chordPickerOrders,
		defaultUserPreferences,
		type UserPreferences
	} from '#lib/core/user-preferences.js';
	import {
		cloneViewerStyles,
		defaultViewerStyles,
		type ThemeColorKey,
		type ViewerLineStyle,
		type ViewerStyleKey,
		type ViewerTextStyle,
		type ViewerTheme
	} from '#lib/core/viewer-styles.js';
	import {
		chorusModes,
		chordsModes,
		chordsSizeRange,
		viewerInstruments,
		viewerNotations
	} from '#lib/core/viewer-preferences.js';
	import { chordDiagramShapes } from '#lib/client/chord-diagrams.js';
	import type { ChordDiagramShape } from '#lib/client/chord-diagram-types.js';
	import {
		chordListPreviewCount,
		chordListPreviewMaxWidth,
		rowsToSlider,
		sliderToRows
	} from '#lib/client/chord-list.js';
	import PreferenceSelect from './PreferenceSelect.svelte';
	import PreferenceGroup from './PreferenceGroup.svelte';
	import ChordExtensionPreferences from './ChordExtensionPreferences.svelte';
	import { majorChordExtensions, minorChordExtensions } from '#lib/core/chord-extensions.js';
	import ChordList from './ChordList.svelte';
	import UnsavedChangesDialog from './UnsavedChangesDialog.svelte';
	import ViewerStyleControl from './ViewerStyleControl.svelte';
	import NumericValueControl from './NumericValueControl.svelte';

	let { user } = $props<{ user: App.Locals['user'] }>();
	type Block = 'profile' | 'visualization' | 'chordExtensions' | 'styles' | 'transfer' | 'advanced';
	const blocks: {
		id: Block;
		label:
			| 'profilePreferences'
			| 'visualizationPreferences'
			| 'chordExtensionsPreferences'
			| 'stylesPreferences'
			| 'transferPreferences'
			| 'advancedPreferences';
	}[] = [
		{ id: 'profile', label: 'profilePreferences' },
		{ id: 'visualization', label: 'visualizationPreferences' },
		{ id: 'chordExtensions', label: 'chordExtensionsPreferences' },
		{ id: 'styles', label: 'stylesPreferences' },
		{ id: 'transfer', label: 'transferPreferences' },
		{ id: 'advanced', label: 'advancedPreferences' }
	];
	const styleGroups = [
		{
			title: 'styleMetadataGroup',
			items: [
				{ key: 'title', label: 'styleTitle' },
				{ key: 'subtitle', label: 'styleSubtitle' },
				{ key: 'byline', label: 'styleByline' },
				{ key: 'copyright', label: 'styleCopyright' }
			]
		},
		{
			title: 'styleBlocksGroup',
			items: [
				{ key: 'verse', label: 'styleVerse' },
				{ key: 'chorus', label: 'styleChorus' },
				{ key: 'bridge', label: 'styleBridge' }
			]
		},
		{
			title: 'styleChordsGroup',
			items: [
				{ key: 'chord', label: 'styleChord' },
				{ key: 'annotation', label: 'styleAnnotation' }
			]
		},
		{
			title: 'styleCommentsGroup',
			items: [
				{ key: 'commentStandard', label: 'styleCommentStandard' },
				{ key: 'commentItalic', label: 'styleCommentItalic' },
				{ key: 'commentBox', label: 'styleCommentBox' }
			]
		},
		{
			title: 'styleBisGroup',
			items: [
				{ key: 'bisText', label: 'styleBisText' },
				{ key: 'bisComment', label: 'styleBisComment' }
			]
		},
		{
			title: 'styleLabelsGroup',
			items: [
				{ key: 'labelVerse', label: 'styleLabelVerse' },
				{ key: 'labelChorus', label: 'styleLabelChorus' },
				{ key: 'labelBridge', label: 'styleLabelBridge' }
			]
		}
	] as const;
	const themeColorFields = [
		{ key: 'accent', label: 'styleThemeAccent' },
		{ key: 'ink', label: 'styleThemeInk' },
		{ key: 'muted', label: 'styleThemeMuted' },
		{ key: 'canvas', label: 'styleThemeCanvas' },
		{ key: 'surface', label: 'styleThemeSurface' },
		{ key: 'soft', label: 'styleThemeSoft' },
		{ key: 'border', label: 'styleThemeBorder' },
		{ key: 'chip', label: 'styleThemeChip' },
		{ key: 'chipInk', label: 'styleThemeChipInk' },
		{ key: 'danger', label: 'styleThemeDanger' },
		{ key: 'highlight', label: 'styleThemeHighlight' },
		{ key: 'highlightInk', label: 'styleThemeHighlightInk' }
	] as const satisfies readonly { key: ThemeColorKey; label: string }[];
	const notationLabels = {
		symbol: 'letters',
		solfege: 'solfege',
		'special-solfege': 'specialSolfege',
		number: 'nashville',
		roman: 'roman',
		hidden: 'hiddenNotation'
	} as const;
	const instrumentLabels = { guitar: 'guitar', ukulele: 'ukulele', piano: 'piano' } as const;
	const chorusLabels = {
		label: 'chorusOptionLabel',
		expanded: 'chorusExpanded',
		hidden: 'chorusHidden'
	} as const;
	const chordsModeLabels = {
		hidden: 'chordsHidden',
		above: 'chordsAbove',
		below: 'chordsBelow'
	} as const;
	const accidentalLabels = {
		sharp: 'preferSharps',
		flat: 'preferFlats',
		directional: 'directionalAccidentals'
	} as const;
	const timeZones = Array.from(new Set(['UTC', ...Intl.supportedValuesOf('timeZone')]));

	function fromUser(value: App.Locals['user']): UserPreferences {
		return value
			? {
					defaultNotation: value.defaultNotation,
					majorChordExtensions: [...value.majorChordExtensions],
					minorChordExtensions: [...value.minorChordExtensions],
					chordPickerOrder: value.chordPickerOrder,
					copyrightPosition: value.copyrightPosition,
					accidentalMode: value.accidentalMode,
					defaultInstrument: value.defaultInstrument,
					defaultChorusMode: value.defaultChorusMode,
					defaultChordsMode: value.defaultChordsMode,
					defaultChordsSize: value.defaultChordsSize,
					defaultChordsRows: value.defaultChordsRows,
					defaultChordsScrollGlow: value.defaultChordsScrollGlow,
					showTranspose: value.showTranspose,
					showInitialTranspose: value.showInitialTranspose,
					showTransposeArrow: value.showTransposeArrow,
					transposeTextTemplate: value.transposeTextTemplate,
					metadataSeparator: value.metadataSeparator,
					bisMarkerTemplate: value.bisMarkerTemplate,
					exportCollections: value.exportCollections,
					exportTags: value.exportTags,
					useTrash: value.useTrash,
					trashRetentionDays: value.trashRetentionDays,
					preserveCreationDate: value.preserveCreationDate,
					preserveModificationDate: value.preserveModificationDate,
					preserveImportationDate: value.preserveImportationDate,
					timeZone: value.timeZone,
					viewerStyles: cloneViewerStyles(value.viewerStyles ?? defaultViewerStyles)
				}
			: { ...defaultUserPreferences, viewerStyles: cloneViewerStyles(defaultViewerStyles) };
	}

	let draft = $state<UserPreferences>({ ...defaultUserPreferences });
	let saved = $state<UserPreferences>({ ...defaultUserPreferences });
	let draftInitialized = $state(false);
	$effect(() => {
		if (!draftInitialized) {
			draft = fromUser(user);
			saved = fromUser(user);
			draftInitialized = true;
		}
	});
	let dirty = $derived(
		draft.defaultNotation !== saved.defaultNotation ||
			JSON.stringify(draft.majorChordExtensions) !== JSON.stringify(saved.majorChordExtensions) ||
			JSON.stringify(draft.minorChordExtensions) !== JSON.stringify(saved.minorChordExtensions) ||
			draft.chordPickerOrder !== saved.chordPickerOrder ||
			draft.copyrightPosition !== saved.copyrightPosition ||
			draft.accidentalMode !== saved.accidentalMode ||
			draft.defaultInstrument !== saved.defaultInstrument ||
			draft.defaultChorusMode !== saved.defaultChorusMode ||
			draft.defaultChordsMode !== saved.defaultChordsMode ||
			draft.defaultChordsSize !== saved.defaultChordsSize ||
			draft.defaultChordsRows !== saved.defaultChordsRows ||
			draft.defaultChordsScrollGlow !== saved.defaultChordsScrollGlow ||
			draft.showTranspose !== saved.showTranspose ||
			draft.showInitialTranspose !== saved.showInitialTranspose ||
			draft.showTransposeArrow !== saved.showTransposeArrow ||
			draft.transposeTextTemplate !== saved.transposeTextTemplate ||
			draft.metadataSeparator !== saved.metadataSeparator ||
			draft.bisMarkerTemplate !== saved.bisMarkerTemplate ||
			draft.exportCollections !== saved.exportCollections ||
			draft.exportTags !== saved.exportTags ||
			draft.useTrash !== saved.useTrash ||
			draft.trashRetentionDays !== saved.trashRetentionDays ||
			draft.preserveCreationDate !== saved.preserveCreationDate ||
			draft.preserveModificationDate !== saved.preserveModificationDate ||
			draft.preserveImportationDate !== saved.preserveImportationDate ||
			draft.timeZone !== saved.timeZone ||
			JSON.stringify(draft.viewerStyles) !== JSON.stringify(saved.viewerStyles)
	);
	let activeBlock = $state<Block>('profile');
	let styleTheme = $state<ViewerTheme>('light');
	onMount(() => {
		const root = document.documentElement;
		const syncTheme = () => (styleTheme = root.dataset.theme === 'dark' ? 'dark' : 'light');
		syncTheme();
		const observer = new MutationObserver(syncTheme);
		observer.observe(root, { attributes: true, attributeFilter: ['data-theme'] });
		return () => observer.disconnect();
	});
	function updateTextStyle(key: ViewerStyleKey, value: ViewerTextStyle) {
		const otherTheme: ViewerTheme = styleTheme === 'light' ? 'dark' : 'light';
		const previous = draft.viewerStyles[styleTheme][key];
		const other = draft.viewerStyles[otherTheme][key];
		draft.viewerStyles[styleTheme][key] = value;
		draft.viewerStyles[otherTheme][key] = {
			...other,
			size: value.size,
			weight: value.weight,
			italic: value.italic,
			background:
				Boolean(value.background) === Boolean(previous.background)
					? other.background
					: value.background
						? other.background || (otherTheme === 'dark' ? '#263a30' : '#e8ece9')
						: ''
		};
	}
	function updateBisLine(patch: Partial<ViewerLineStyle>) {
		const otherTheme: ViewerTheme = styleTheme === 'light' ? 'dark' : 'light';
		const current = draft.viewerStyles[styleTheme].bisLine;
		const other = draft.viewerStyles[otherTheme].bisLine;
		draft.viewerStyles[styleTheme].bisLine = { ...current, ...patch };
		draft.viewerStyles[otherTheme].bisLine = {
			...other,
			width: patch.width ?? other.width,
			pattern: patch.pattern ?? other.pattern,
			shape: patch.shape ?? other.shape
		};
	}
	let activeBlockLabel = $derived(
		blocks.find((block) => block.id === activeBlock)?.label ?? 'profilePreferences'
	);
	let mobileMenuOpen = $state(false);
	let openSelect = $state<'notation' | 'instrument' | 'chorus' | 'chords' | null>(null);
	let busy = $state(false);
	let message = $state('');
	let pendingNavigation = $state<{ url: string; delta: number | null } | null>(null);

	beforeNavigate((navigation) => {
		if (!draftInitialized || !dirty) return;
		if (navigation.willUnload) {
			navigation.cancel();
			return;
		}
		if (!navigation.to || navigation.to.url.pathname === window.location.pathname) return;
		navigation.cancel();
		pendingNavigation = {
			url: navigation.to.url.href,
			delta: navigation.type === 'popstate' ? navigation.delta : null
		};
	});
	function templateError(
		key: 'bisMarkerTemplate' | 'transposeTextTemplate',
		value: string
	): string | null {
		try {
			cleanUserPreferencesPatch({ [key]: value });
			return null;
		} catch (cause) {
			return cause instanceof Error ? cause.message : String(cause);
		}
	}
	let bisError = $derived(templateError('bisMarkerTemplate', draft.bisMarkerTemplate));
	let transposeError = $derived(
		templateError('transposeTextTemplate', draft.transposeTextTemplate)
	);
	function bisExample(repeat: number | null): string {
		if (bisError) return '—';
		return expandMetadataTemplate(
			draft.bisMarkerTemplate,
			{ 'chordrrific.bis.label': 'Tenores', 'chordrrific.bis.repeat': repeat },
			bisMetadataNames
		);
	}
	let previewShape = $state<ChordDiagramShape | null>(null);
	$effect(() => {
		const instrument = draft.defaultInstrument;
		let cancelled = false;
		void (async () => {
			try {
				const library = await import('chordsheetjs');
				const shapes = await chordDiagramShapes(library, '{title: Preview}\n[C]x', 'C', instrument);
				if (!cancelled) previewShape = shapes[0] ?? null;
			} catch {
				if (!cancelled) previewShape = null;
			}
		})();
		return () => {
			cancelled = true;
		};
	});
	let previewChords = $derived(
		Array.from(
			{ length: chordListPreviewCount(draft.defaultChordsRows, draft.defaultChordsSize) },
			() => ({
				label: 'C',
				symbol: 'C'
			})
		)
	);
	let previewShapes = $derived.by(() => {
		const shape = previewShape;
		return shape ? previewChords.map(() => [shape]) : [];
	});
	function reset() {
		draft = { ...saved, viewerStyles: cloneViewerStyles(saved.viewerStyles) };
		draft.majorChordExtensions = [...saved.majorChordExtensions];
		draft.minorChordExtensions = [...saved.minorChordExtensions];
		message = '';
		mobileMenuOpen = false;
		openSelect = null;
	}
	async function persist(
		value: UserPreferences = draft,
		successMessage: 'preferencesSaved' | 'preferencesRestored' = 'preferencesSaved'
	): Promise<boolean> {
		if (
			templateError('bisMarkerTemplate', value.bisMarkerTemplate) ||
			templateError('transposeTextTemplate', value.transposeTextTemplate) ||
			busy
		)
			return false;
		busy = true;
		message = '';
		try {
			const updated = await request<UserPreferences>('/api/auth/preferences', 'PATCH', value);
			draft = {
				...updated,
				majorChordExtensions: [...updated.majorChordExtensions],
				minorChordExtensions: [...updated.minorChordExtensions],
				viewerStyles: cloneViewerStyles(updated.viewerStyles)
			};
			saved = {
				...updated,
				majorChordExtensions: [...updated.majorChordExtensions],
				minorChordExtensions: [...updated.minorChordExtensions],
				viewerStyles: cloneViewerStyles(updated.viewerStyles)
			};
			await refreshAll();
			notifyTransient('success', t($locale, successMessage));
			return true;
		} catch (cause) {
			message = cause instanceof Error ? cause.message : String(cause);
			return false;
		} finally {
			busy = false;
		}
	}
	async function save(event: SubmitEvent) {
		event.preventDefault();
		await persist();
	}
	async function restoreDefaults() {
		if (
			busy ||
			!(await confirmAction(t($locale, 'confirmRestorePreferences'), { destructive: true }))
		)
			return;
		await persist(
			{ ...defaultUserPreferences, viewerStyles: cloneViewerStyles(defaultViewerStyles) },
			'preferencesRestored'
		);
	}
	async function continueNavigation() {
		const target = pendingNavigation;
		pendingNavigation = null;
		if (!target) return;
		if (target.delta !== null) window.history.go(target.delta);
		else await goto(target.url);
	}
	async function saveAndLeave() {
		if (await persist()) await continueNavigation();
	}
	async function leaveWithoutSaving() {
		reset();
		await continueNavigation();
	}
	function chooseBlock(block: Block) {
		activeBlock = block;
		mobileMenuOpen = false;
		openSelect = null;
	}
	function outsideMenu(event: PointerEvent) {
		if (!(event.target instanceof Element)) return;
		if (mobileMenuOpen && !event.target.closest('.preferences-mobile-navigation'))
			mobileMenuOpen = false;
		if (openSelect && !event.target.closest('.preference-select')) openSelect = null;
	}
	function escapeMenu(event: KeyboardEvent) {
		if (mobileMenuOpen && event.key === 'Escape') {
			mobileMenuOpen = false;
			event.stopImmediatePropagation();
		} else if (openSelect && event.key === 'Escape') {
			const select = openSelect;
			openSelect = null;
			document.getElementById(`preference-${select}-trigger`)?.focus();
			event.stopImmediatePropagation();
		}
	}
</script>

<svelte:window onpointerdown={outsideMenu} onkeydown={escapeMenu} />
<section class="card preferences-card">
	<div class="preferences-heading">
		<h1>{t($locale, 'preferences')}</h1>
		<div class="preferences-mobile-navigation">
			<button
				type="button"
				class="preferences-navigation-trigger"
				aria-expanded={mobileMenuOpen}
				aria-controls="preferences-mobile-menu"
				onclick={() => (mobileMenuOpen = !mobileMenuOpen)}
			>
				<svg aria-hidden="true" viewBox="0 0 20 20" fill="none">
					<path
						d="M3 5h14M3 10h14M3 15h14"
						stroke="currentColor"
						stroke-width="2"
						stroke-linecap="round"
					/>
				</svg>
				{t($locale, 'preferenceSections')}
			</button>
			{#if mobileMenuOpen}
				<nav
					id="preferences-mobile-menu"
					class="preferences-mobile-menu"
					aria-label={t($locale, 'preferenceSections')}
				>
					{#each blocks as block (block.id)}
						<button
							type="button"
							aria-current={activeBlock === block.id ? 'page' : undefined}
							class:active={activeBlock === block.id}
							onclick={() => chooseBlock(block.id)}
						>
							{t($locale, block.label)}
						</button>
					{/each}
				</nav>
			{/if}
		</div>
	</div>
	<form
		onsubmit={save}
		use:keyboardShortcuts={{
			onCancel: () => {
				if (openSelect) {
					const select = openSelect;
					openSelect = null;
					document.getElementById(`preference-${select}-trigger`)?.focus();
				} else if (mobileMenuOpen) mobileMenuOpen = false;
				else reset();
			}
		}}
	>
		<div class="preferences-layout">
			<nav class="preferences-nav" aria-label={t($locale, 'preferences')}>
				{#each blocks as block (block.id)}
					<button
						type="button"
						class:active={activeBlock === block.id}
						aria-current={activeBlock === block.id ? 'page' : undefined}
						onclick={() => chooseBlock(block.id)}
					>
						{t($locale, block.label)}
					</button>
				{/each}
			</nav>
			<div class="preferences-content">
				{#if activeBlock !== 'styles'}
					<h2 class="preferences-mobile-section-title">{t($locale, activeBlockLabel)}</h2>
				{/if}
				{#if activeBlock === 'profile'}
					<label class="preference-time-zone">
						<span>{t($locale, 'timeZonePreference')}</span>
						<select bind:value={draft.timeZone}>
							<option value="local">{t($locale, 'browserTimeZone')}</option>
							{#if draft.timeZone !== 'local' && !timeZones.includes(draft.timeZone)}
								<option value={draft.timeZone}>{draft.timeZone}</option>
							{/if}
							{#each timeZones as zone (zone)}
								<option value={zone}>{zone}</option>
							{/each}
						</select>
					</label>
				{:else if activeBlock === 'chordExtensions'}
					<p>
						{$locale === 'es'
							? 'Configura hasta seis extensiones para cada tipo de acorde. Puedes dejar las listas vacías.'
							: 'Choose up to six extensions for each chord type. Either list may be empty.'}
					</p>
					<ChordExtensionPreferences
						id="major"
						title={$locale === 'es' ? 'Mayor' : 'Major'}
						value={draft.majorChordExtensions}
						options={majorChordExtensions}
						onChange={(value) => (draft.majorChordExtensions = value)}
					/>
					<ChordExtensionPreferences
						id="minor"
						title={$locale === 'es' ? 'Menor' : 'Minor'}
						value={draft.minorChordExtensions}
						options={minorChordExtensions}
						onChange={(value) => (draft.minorChordExtensions = value)}
					/>
					<PreferenceGroup
						title={$locale === 'es' ? 'Orden del selector radial' : 'Radial picker order'}
					>
						{#each chordPickerOrders as order (order)}
							<label class="choice">
								<input
									type="radio"
									name="chord-picker-order"
									value={order}
									bind:group={draft.chordPickerOrder}
								/>{order === 'accidentals-first'
									? $locale === 'es'
										? 'Primero bemol/sostenido, después menor/mayor'
										: 'Flat/sharp first, then minor/major'
									: $locale === 'es'
										? 'Primero menor/mayor, después bemol/sostenido'
										: 'Minor/major first, then flat/sharp'}
							</label>
						{/each}
					</PreferenceGroup>
				{:else if activeBlock === 'visualization'}
					<PreferenceGroup title={t($locale, 'metadataSeparator')}>
						<input
							type="text"
							maxlength="100"
							bind:value={draft.metadataSeparator}
							aria-label={t($locale, 'metadataSeparator')}
						/>
					</PreferenceGroup>
					<PreferenceGroup title={t($locale, 'copyrightPosition')}>
						<label class="choice">
							<input
								type="radio"
								name="copyright-position"
								value="top"
								bind:group={draft.copyrightPosition}
							/>{t($locale, 'copyrightTop')}
						</label>
						<label class="choice">
							<input
								type="radio"
								name="copyright-position"
								value="bottom"
								bind:group={draft.copyrightPosition}
							/>{t($locale, 'copyrightBottom')}
						</label>
						<label class="choice">
							<input
								type="radio"
								name="copyright-position"
								value="hidden"
								bind:group={draft.copyrightPosition}
							/>{t($locale, 'copyrightHidden')}
						</label>
					</PreferenceGroup>
					<PreferenceSelect
						id="preference-notation"
						label={t($locale, 'defaultNotation')}
						value={draft.defaultNotation}
						options={viewerNotations.map((mode) => ({
							value: mode,
							label: t($locale, notationLabels[mode])
						}))}
						open={openSelect === 'notation'}
						onOpenChange={(open) => (openSelect = open ? 'notation' : null)}
						onChange={(value) => (draft.defaultNotation = value)}
					/>
					<PreferenceGroup title={t($locale, 'accidentalPreference')}>
						{#each accidentalModes as mode (mode)}
							<label class="choice">
								<input
									type="radio"
									name="accidental-mode"
									value={mode}
									bind:group={draft.accidentalMode}
								/>{t($locale, accidentalLabels[mode])}
							</label>
						{/each}
					</PreferenceGroup>
					<PreferenceGroup title={t($locale, 'transposeDisplayPreferences')}>
						<label class="choice">
							<input type="checkbox" bind:checked={draft.showTranspose} />{t(
								$locale,
								'showTranspose'
							)}
						</label>
						<label class="choice">
							<input type="checkbox" bind:checked={draft.showInitialTranspose} />{t(
								$locale,
								'showInitialTranspose'
							)}
						</label>
						<label class="choice">
							<input type="checkbox" bind:checked={draft.showTransposeArrow} />{t(
								$locale,
								'showTransposeArrow'
							)}
						</label>
						<label class="transpose-template-field">
							<span>{t($locale, 'transposeTextTemplate')}</span>
							<input
								type="text"
								maxlength="500"
								spellcheck="false"
								bind:value={draft.transposeTextTemplate}
								aria-invalid={Boolean(transposeError)}
							/>
						</label>
						{#if transposeError}<p class="error" role="alert">{transposeError}</p>{/if}
						<details class="bis-help-details">
							<summary>{t($locale, 'bisTemplateHelp')}</summary>
							<div class="bis-help">
								<div>
									<h3>{t($locale, 'bisMetadataAvailable')}</h3>
									<ul>
										{#each transposeMetadataNames as name (name)}<li>
												<code>{`%{${name}}`}</code>
											</li>{/each}
									</ul>
								</div>
								<div>
									<h3>{t($locale, 'bisUsage')}</h3>
									<ul>
										{#each bisTemplateHelp[$locale].usage as item (item.syntax)}
											<li><code>{item.syntax}</code> {item.description ?? ''}</li>
										{/each}
									</ul>
									<p>{t($locale, 'transposeDefaultValueHelp')}</p>
								</div>
							</div>
						</details>
						{#if !transposeError}
							<div class="bis-examples">
								<span>
									+2: <strong>{transposeDisplayText(draft.transposeTextTemplate, 'D', 2)}</strong>
								</span>
								<span>
									−2: <strong>{transposeDisplayText(draft.transposeTextTemplate, 'Bb', -2)}</strong>
								</span>
							</div>
						{/if}
					</PreferenceGroup>
					<PreferenceSelect
						id="preference-instrument"
						label={t($locale, 'defaultInstrument')}
						value={draft.defaultInstrument}
						options={viewerInstruments.map((instrument) => ({
							value: instrument,
							label: t($locale, instrumentLabels[instrument])
						}))}
						open={openSelect === 'instrument'}
						onOpenChange={(open) => (openSelect = open ? 'instrument' : null)}
						onChange={(value) => (draft.defaultInstrument = value)}
					/>
					<PreferenceGroup title={t($locale, 'chords')}>
						<PreferenceSelect
							id="preference-chords"
							label={t($locale, 'defaultChordsMode')}
							value={draft.defaultChordsMode}
							options={chordsModes.map((mode) => ({
								value: mode,
								label: t($locale, chordsModeLabels[mode])
							}))}
							open={openSelect === 'chords'}
							onOpenChange={(open) => (openSelect = open ? 'chords' : null)}
							onChange={(value) => (draft.defaultChordsMode = value)}
						/>
						<label class="preference-slider">
							<span>{t($locale, 'chordsSize')}</span>
							<input
								type="range"
								min={chordsSizeRange.min}
								max={chordsSizeRange.max}
								step={chordsSizeRange.step}
								bind:value={draft.defaultChordsSize}
								aria-label={t($locale, 'chordsSize')}
							/>
							<output>{draft.defaultChordsSize}%</output>
						</label>
						<label class="preference-slider">
							<span>{t($locale, 'chordsRows')}</span>
							<input
								type="range"
								min="1"
								max="6"
								value={rowsToSlider(draft.defaultChordsRows)}
								aria-label={t($locale, 'chordsRows')}
								aria-valuetext={draft.defaultChordsRows === 0
									? t($locale, 'unlimitedRows')
									: String(draft.defaultChordsRows)}
								oninput={(event) =>
									(draft.defaultChordsRows = sliderToRows(Number(event.currentTarget.value)))}
							/>
							<output>
								{draft.defaultChordsRows === 0
									? t($locale, 'unlimitedRows')
									: String(draft.defaultChordsRows)}
							</output>
						</label>
						<label class="choice">
							<input
								type="checkbox"
								role="switch"
								bind:checked={draft.defaultChordsScrollGlow}
							/>{t($locale, 'chordsScrollIndicator')}
						</label>
						<details class="chord-preview-details" open>
							<summary>{t($locale, 'preview')}</summary>
							<div
								class="chord-list-preview"
								aria-hidden="true"
								style:--chord-list-preview-max={chordListPreviewMaxWidth()}
							>
								<ChordList
									chords={previewChords}
									shapes={previewShapes}
									size={draft.defaultChordsSize}
									rows={draft.defaultChordsRows}
									scrollGlow={draft.defaultChordsScrollGlow}
								/>
							</div>
						</details>
					</PreferenceGroup>
					<PreferenceSelect
						id="preference-chorus"
						label={t($locale, 'defaultChorusMode')}
						value={draft.defaultChorusMode}
						options={chorusModes.map((mode) => ({
							value: mode,
							label: t($locale, chorusLabels[mode])
						}))}
						open={openSelect === 'chorus'}
						onOpenChange={(open) => (openSelect = open ? 'chorus' : null)}
						onChange={(value) => (draft.defaultChorusMode = value)}
					/>
					<PreferenceGroup title={t($locale, 'bisMarkerText')}>
						<input
							type="text"
							maxlength="500"
							spellcheck="false"
							bind:value={draft.bisMarkerTemplate}
							aria-label={t($locale, 'bisMarkerText')}
							aria-invalid={Boolean(bisError)}
						/>
						{#if bisError}<p class="error" role="alert">{bisError}</p>{/if}
						<details class="bis-help-details">
							<summary>{t($locale, 'bisTemplateHelp')}</summary>
							<div class="bis-help">
								<div>
									<h3>{t($locale, 'bisMetadataAvailable')}</h3>
									<ul>
										{#each bisTemplateHelp[$locale].metadata as literal (literal)}
											<li><code>{literal}</code></li>
										{/each}
									</ul>
								</div>
								<div>
									<h3>{t($locale, 'bisUsage')}</h3>
									<ul>
										{#each bisTemplateHelp[$locale].usage as item (item.syntax)}
											<li>
												<code>{item.syntax}</code>
												{#if item.description}
													{item.description}{/if}
											</li>
										{/each}
									</ul>
								</div>
								<div>
									<h3>{t($locale, 'bisExamples')}</h3>
									<ul>
										{#each bisTemplateHelp[$locale].examples as literal (literal)}
											<li><code>{literal}</code></li>
										{/each}
									</ul>
								</div>
							</div>
						</details>
						<div class="bis-examples">
							<span>{t($locale, 'bisWithoutRepeat')}: <strong>{bisExample(null)}</strong></span>
							<span>repeat=2: <strong>{bisExample(2)}</strong></span>
							<span>repeat=3: <strong>{bisExample(3)}</strong></span>
						</div>
					</PreferenceGroup>
				{:else if activeBlock === 'styles'}
					<h2 class="styles-heading">
						{t($locale, 'stylesPreferences')} - {t(
							$locale,
							styleTheme === 'dark' ? 'styleDark' : 'styleLight'
						)}
					</h2>
					<details class="style-group" open>
						<summary>{t($locale, 'styleThemeColorsGroup')}</summary>
						<div class="theme-color-fields">
							{#each themeColorFields as field (field.key)}
								<label>
									<span>{t($locale, field.label)}</span>
									<input
										type="color"
										value={draft.viewerStyles[styleTheme].palette[field.key]}
										oninput={(event) =>
											(draft.viewerStyles[styleTheme].palette[field.key] =
												event.currentTarget.value)}
									/>
									<output>{draft.viewerStyles[styleTheme].palette[field.key]}</output>
								</label>
							{/each}
						</div>
					</details>
					{#each styleGroups as group (group.title)}
						<details class="style-group" open>
							<summary>{t($locale, group.title)}</summary>
							<div class="style-group-content">
								{#each group.items as item (item.key)}
									<ViewerStyleControl
										label={t($locale, item.label)}
										value={draft.viewerStyles[styleTheme][item.key]}
										theme={styleTheme}
										onChange={(value) => updateTextStyle(item.key, value)}
									/>
								{/each}
								{#if group.title === 'styleBisGroup'}
									<fieldset class="bis-line-fields">
										<legend>{t($locale, 'styleBisLine')}</legend>
										<label>
											{t($locale, 'styleColor')}
											<input
												type="color"
												value={draft.viewerStyles[styleTheme].bisLine.color}
												oninput={(event) => updateBisLine({ color: event.currentTarget.value })}
											/>
										</label>
										<label>
											{t($locale, 'styleWeight')}
											<input
												type="number"
												min="1"
												max="8"
												step="1"
												value={draft.viewerStyles[styleTheme].bisLine.width}
												oninput={(event) =>
													updateBisLine({ width: Number(event.currentTarget.value) })}
											/>px
										</label>
										<label>
											{t($locale, 'styleLinePattern')}
											<select
												value={draft.viewerStyles[styleTheme].bisLine.pattern}
												onchange={(event) =>
													updateBisLine({
														pattern: event.currentTarget.value as ViewerLineStyle['pattern']
													})}
											>
												<option value="solid">{t($locale, 'styleSolid')}</option><option
													value="dashed"
												>
													{t($locale, 'styleDashed')}
												</option><option value="dotted">{t($locale, 'styleDotted')}</option>
											</select>
										</label>
										<label>
											{t($locale, 'styleLineShape')}
											<select
												value={draft.viewerStyles[styleTheme].bisLine.shape}
												onchange={(event) =>
													updateBisLine({
														shape: event.currentTarget.value as ViewerLineStyle['shape']
													})}
											>
												<option value="rounded">{t($locale, 'styleRounded')}</option><option
													value="square"
												>
													{t($locale, 'styleSquare')}
												</option>
											</select>
										</label>
									</fieldset>
								{/if}
							</div>
						</details>
					{/each}
				{:else if activeBlock === 'transfer'}
					<label class="choice">
						<input type="checkbox" role="switch" bind:checked={draft.exportCollections} />{t(
							$locale,
							'exportCollectionsPreference'
						)}
					</label>
					<label class="choice">
						<input type="checkbox" role="switch" bind:checked={draft.exportTags} />{t(
							$locale,
							'exportTagsPreference'
						)}
					</label>
					<label class="choice">
						<input type="checkbox" role="switch" bind:checked={draft.preserveCreationDate} />{t(
							$locale,
							'preserveCreationDatePreference'
						)}
					</label>
					<label class="choice">
						<input type="checkbox" role="switch" bind:checked={draft.preserveModificationDate} />{t(
							$locale,
							'preserveModificationDatePreference'
						)}
					</label>
					<label class="choice">
						<input type="checkbox" role="switch" bind:checked={draft.preserveImportationDate} />{t(
							$locale,
							'preserveImportationDatePreference'
						)}
					</label>
				{:else}
					<label class="choice">
						<input type="checkbox" role="switch" bind:checked={draft.useTrash} />{t(
							$locale,
							'useTrashPreference'
						)}
					</label>
					<PreferenceGroup title={t($locale, 'trashRetentionPreference')}>
						<NumericValueControl
							value={draft.trashRetentionDays}
							min={1}
							max={60}
							label={t($locale, 'trashRetentionPreference')}
							onChange={(value) => {
								if (value !== null) draft.trashRetentionDays = value;
							}}
						/>
					</PreferenceGroup>
				{/if}
			</div>
		</div>
		<div class="actions preferences-actions">
			<button
				class="danger restore-preferences"
				type="button"
				disabled={busy}
				onclick={restoreDefaults}
			>
				{t($locale, 'restoreDefaults')}
			</button>
			<button type="button" onclick={reset}>{t($locale, 'cancel')}</button>
			<button class="primary" type="submit" disabled={busy || Boolean(bisError || transposeError)}>
				{t($locale, 'save')}
			</button>
		</div>
	</form>
	{#if message}<p class="error" role="status">{message}</p>{/if}
</section>

{#if pendingNavigation}
	<UnsavedChangesDialog
		message={t($locale, 'unsavedPreferencesNavigation')}
		{busy}
		saveDisabled={Boolean(bisError || transposeError)}
		errors={[bisError, transposeError, message].filter((error): error is string => Boolean(error))}
		onStay={() => (pendingNavigation = null)}
		onLeave={leaveWithoutSaving}
		onSave={saveAndLeave}
	/>
{/if}

<style>
	.theme-color-fields {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 16rem), 1fr));
		gap: 0.6rem 1rem;
		padding: 0 0.75rem 0.75rem;
	}
	.theme-color-fields label {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: center;
		gap: 0.25rem 0.6rem;
		font-size: 0.9rem;
		font-weight: 500;
	}
	.theme-color-fields span {
		min-width: 0;
	}
	.theme-color-fields input[type='color'] {
		grid-row: span 2;
		grid-column: 2;
		width: 3rem;
		height: 2.4rem;
		padding: 0.15rem;
	}
	.theme-color-fields output {
		color: var(--muted);
		font-size: 0.8rem;
		font-variant-numeric: tabular-nums;
	}
	.styles-heading {
		margin: 0;
	}
	.style-group {
		min-width: 0;
		border: 1px solid var(--border);
		border-radius: 0.5rem;
	}
	.style-group summary {
		padding: 0.65rem;
		cursor: pointer;
		font-weight: 700;
	}
	.style-group-content {
		display: grid;
		gap: 0.7rem;
		padding: 0 0.65rem 0.7rem;
	}
	.bis-line-fields {
		display: flex;
		flex-wrap: wrap;
		align-items: end;
		gap: 0.7rem 1rem;
		min-width: 0;
		padding: 0.75rem;
		border: 1px solid var(--border);
		border-radius: 0.5rem;
	}
	.bis-line-fields legend {
		font-weight: 700;
	}
	.bis-line-fields label {
		display: flex;
		align-items: center;
		gap: 0.3rem;
		font-size: 0.85rem;
	}
	.bis-line-fields input[type='number'] {
		width: 4rem;
	}
	.bis-line-fields input[type='color'] {
		width: 2.5rem;
		height: 2rem;
		padding: 0.15rem;
	}
	.bis-line-fields select {
		width: auto;
	}
	.preferences-card {
		width: 100%;
		margin-top: 1.5rem;
	}
	.preferences-heading {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		margin-bottom: 1rem;
	}
	.preferences-heading h1 {
		margin: 0;
	}
	.preferences-mobile-section-title {
		display: none;
	}
	.preferences-layout {
		display: grid;
		grid-template-columns: minmax(12rem, 17rem) minmax(0, 1fr);
		gap: 1.5rem;
	}
	.preferences-nav {
		display: grid;
		align-content: start;
		gap: 0.25rem;
		border-right: 1px solid var(--border, #dce6df);
		padding-right: 1rem;
	}
	.preferences-nav button {
		border: 0;
		background: transparent;
		text-align: left;
	}
	.preferences-nav button.active,
	.preferences-mobile-menu button.active {
		background: var(--soft, #eaf3ec);
		color: var(--accent, #15634f);
	}
	.preferences-content {
		display: grid;
		align-content: start;
		gap: 1rem;
		max-width: 45rem;
		min-height: 19rem;
	}
	.preferences-content .choice {
		display: flex;
		align-items: center;
		gap: 0.6rem;
		font-weight: 400;
	}
	.preferences-content .choice input {
		width: auto;
		margin: 0;
	}
	.preference-time-zone,
	.transpose-template-field {
		display: grid;
		gap: 0.3rem;
		max-width: 28rem;
		font-weight: 600;
	}
	.bis-help-details {
		min-width: 0;
	}
	.bis-help-details summary,
	.chord-preview-details summary {
		width: fit-content;
		cursor: pointer;
		color: var(--accent, #15634f);
		font-weight: 600;
	}
	.bis-help-details summary:hover,
	.chord-preview-details summary:hover {
		text-decoration: underline;
	}
	.bis-help {
		display: grid;
		gap: 0.75rem;
		padding-top: 0.65rem;
		font-size: 0.9rem;
	}
	.bis-help h3 {
		margin: 0 0 0.25rem;
		font-size: inherit;
		font-weight: 600;
	}
	.bis-help ul {
		margin: 0;
		padding-left: 1.4rem;
	}
	.bis-help li {
		margin: 0.2rem 0;
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.bis-help code {
		font-size: inherit;
		overflow-wrap: anywhere;
	}
	.bis-examples {
		display: grid;
		gap: 0.25rem;
		margin-top: 0.5rem;
		font-size: 0.9rem;
	}
	.preference-slider {
		display: grid;
		grid-template-columns: auto 1fr auto;
		align-items: center;
		gap: 0.6rem;
		font-size: 0.95rem;
	}
	.preference-slider output {
		min-width: 5.5rem;
		text-align: right;
		font-variant-numeric: tabular-nums;
	}
	.chord-list-preview {
		max-width: var(--chord-list-preview-max);
		container-type: inline-size;
	}
	.preferences-actions {
		justify-content: flex-end;
		margin-top: 1.5rem;
	}
	.restore-preferences {
		margin-right: auto;
		border-color: color-mix(in srgb, var(--danger) 40%, var(--border));
		background: color-mix(in srgb, var(--danger) 8%, var(--surface));
		color: var(--danger);
	}
	.restore-preferences:hover {
		background: color-mix(in srgb, var(--danger) 15%, var(--surface));
	}
	.preferences-mobile-navigation {
		display: none;
	}
	@media (max-width: 800px) {
		.preferences-heading {
			padding-bottom: 0.8rem;
			border-bottom: 1px solid var(--border, #dce6df);
		}
		.preferences-layout {
			display: block;
		}
		.preferences-nav {
			display: none;
		}
		.preferences-mobile-section-title {
			display: block;
			margin: 0;
		}
		.preferences-mobile-navigation {
			display: block;
			position: relative;
		}
		.preferences-navigation-trigger {
			display: flex;
			align-items: center;
			gap: 0.4rem;
			border: 1px solid var(--accent, #15634f);
			border-radius: 0.5rem;
			padding: 0.4rem 0.6rem;
			background: var(--soft, #eaf3ec);
			color: var(--accent, #15634f);
			font-weight: 600;
		}
		.preferences-navigation-trigger svg {
			width: 1.1rem;
			height: 1.1rem;
			flex: none;
		}
		.preferences-mobile-menu {
			position: absolute;
			z-index: 10;
			top: calc(100% + 0.35rem);
			right: 0;
			width: min(20rem, calc(100vw - 3rem));
			max-height: min(22rem, 55dvh);
			overflow-y: auto;
			padding: 0.35rem;
			border: 1px solid var(--border, #dce6df);
			border-radius: 0.65rem;
			background: var(--surface, #fff);
			box-shadow: 0 12px 35px #0003;
		}
		.preferences-mobile-menu button {
			display: block;
			width: 100%;
			border: 0;
			background: transparent;
			text-align: left;
		}
		.preferences-mobile-menu button.active {
			background: var(--soft, #eaf3ec);
			font-weight: 700;
		}
	}
</style>
