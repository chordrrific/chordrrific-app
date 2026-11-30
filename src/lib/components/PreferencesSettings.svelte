<script lang="ts">
	import { beforeNavigate, goto, refreshAll } from '$app/navigation';
	import { request } from '#lib/client/api.js';
	import { locale, t } from '#lib/client/i18n.js';
	import { keyboardShortcuts } from '#lib/client/keyboard-shortcuts.js';
	import { notifyTransient } from '#lib/client/notifications.js';
	import { expandMetadataTemplate } from '#lib/core/metadata-template.js';
	import {
		accidentalModes,
		bisMetadataNames,
		cleanUserPreferencesPatch,
		defaultUserPreferences,
		type UserPreferences
	} from '#lib/core/user-preferences.js';
	import { chorusModes, viewerInstruments, viewerNotations } from '#lib/core/viewer-preferences.js';
	import PreferenceSelect from './PreferenceSelect.svelte';

	let { user } = $props<{ user: App.Locals['user'] }>();
	type Block = 'visualization' | 'transfer';
	const blocks: { id: Block; label: 'visualizationPreferences' | 'transferPreferences' }[] = [
		{ id: 'visualization', label: 'visualizationPreferences' },
		{ id: 'transfer', label: 'transferPreferences' }
	];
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
	const accidentalLabels = {
		sharp: 'preferSharps',
		flat: 'preferFlats',
		directional: 'directionalAccidentals'
	} as const;

	function fromUser(value: App.Locals['user']): UserPreferences {
		return value
			? {
					defaultNotation: value.defaultNotation,
					accidentalMode: value.accidentalMode,
					defaultInstrument: value.defaultInstrument,
					defaultChorusMode: value.defaultChorusMode,
					bisMarkerTemplate: value.bisMarkerTemplate,
					exportCollections: value.exportCollections
				}
			: { ...defaultUserPreferences };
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
			draft.accidentalMode !== saved.accidentalMode ||
			draft.defaultInstrument !== saved.defaultInstrument ||
			draft.defaultChorusMode !== saved.defaultChorusMode ||
			draft.bisMarkerTemplate !== saved.bisMarkerTemplate ||
			draft.exportCollections !== saved.exportCollections
	);
	let activeBlock = $state<Block>('visualization');
	let mobileMenuOpen = $state(false);
	let openSelect = $state<'notation' | 'instrument' | 'chorus' | null>(null);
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
	function openNavigationDialog(node: HTMLDialogElement) {
		node.showModal();
		return {
			destroy() {
				if (node.open) node.close();
			}
		};
	}

	function templateError(value: string): string | null {
		try {
			cleanUserPreferencesPatch({ bisMarkerTemplate: value });
			return null;
		} catch (cause) {
			return cause instanceof Error ? cause.message : String(cause);
		}
	}
	let bisError = $derived(templateError(draft.bisMarkerTemplate));
	function bisExample(repeat: number | null): string {
		if (bisError) return '—';
		return expandMetadataTemplate(
			draft.bisMarkerTemplate,
			{ 'chordrrific.bis.label': 'Tenores', 'chordrrific.bis.repeat': repeat },
			bisMetadataNames
		);
	}
	function reset() {
		draft = { ...saved };
		message = '';
		mobileMenuOpen = false;
		openSelect = null;
	}
	async function persist(): Promise<boolean> {
		if (bisError || busy) return false;
		busy = true;
		message = '';
		try {
			const updated = await request<UserPreferences>('/api/auth/preferences', 'PATCH', draft);
			draft = updated;
			saved = { ...updated };
			await refreshAll();
			notifyTransient('success', t($locale, 'preferencesSaved'));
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
		<h2>{t($locale, 'preferences')}</h2>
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
				{#if activeBlock === 'visualization'}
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
					<fieldset>
						<legend>{t($locale, 'accidentalPreference')}</legend>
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
					</fieldset>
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
					<label>
						{t($locale, 'bisMarkerText')}
						<input
							type="text"
							maxlength="500"
							spellcheck="false"
							bind:value={draft.bisMarkerTemplate}
							aria-invalid={Boolean(bisError)}
						/>
					</label>
					<p class="muted preferences-help">{t($locale, 'bisMarkerHelp')}</p>
					{#if bisError}<p class="error" role="alert">{bisError}</p>{/if}
					<div class="bis-examples">
						<span>{t($locale, 'bisWithoutRepeat')}: <strong>{bisExample(null)}</strong></span>
						<span>repeat=2: <strong>{bisExample(2)}</strong></span>
						<span>repeat=3: <strong>{bisExample(3)}</strong></span>
					</div>
				{:else}
					<label class="choice">
						<input type="checkbox" role="switch" bind:checked={draft.exportCollections} />{t(
							$locale,
							'exportCollectionsPreference'
						)}
					</label>
				{/if}
			</div>
		</div>
		<div class="actions preferences-actions">
			<button type="button" onclick={reset}>{t($locale, 'cancel')}</button>
			<button class="primary" type="submit" disabled={busy || Boolean(bisError)}>
				{t($locale, 'save')}
			</button>
		</div>
	</form>
	{#if message}<p class="error" role="status">{message}</p>{/if}
</section>

{#if pendingNavigation}
	<dialog
		class="unsaved-dialog confirmation-dialog preferences-navigation-dialog"
		use:openNavigationDialog
		use:keyboardShortcuts={{
			onSave: () => void saveAndLeave(),
			onCancel: () => (pendingNavigation = null)
		}}
		role="alertdialog"
		aria-modal="true"
		aria-label={t($locale, 'unsavedPreferencesNavigation')}
		oncancel={(event) => {
			event.preventDefault();
			pendingNavigation = null;
		}}
	>
		<p>{t($locale, 'unsavedPreferencesNavigation')}</p>
		{#if bisError}<p class="error" role="alert">{bisError}</p>{/if}
		{#if message}<p class="error" role="alert">{message}</p>{/if}
		<div class="actions dialog-actions preferences-navigation-actions">
			<button type="button" disabled={busy} onclick={() => (pendingNavigation = null)}>
				{t($locale, 'stayOnPage')}
			</button>
			<button type="button" class="danger" disabled={busy} onclick={leaveWithoutSaving}>
				{t($locale, 'leaveWithoutSaving')}
			</button>
			<button
				type="button"
				class="primary"
				disabled={busy || Boolean(bisError)}
				onclick={saveAndLeave}
			>
				{t($locale, 'saveAndLeave')}
			</button>
		</div>
	</dialog>
{/if}

<style>
	.preferences-navigation-dialog {
		width: min(540px, calc(100vw - 2rem));
		container-type: inline-size;
	}
	.preferences-navigation-actions {
		flex-wrap: nowrap;
	}
	.preferences-navigation-actions button {
		white-space: nowrap;
	}
	@container (max-width: 405px) {
		.preferences-navigation-actions {
			flex-direction: column;
			align-items: stretch;
		}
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
	.preferences-heading h2 {
		margin: 0;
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
	.preferences-content fieldset {
		display: grid;
		gap: 0.45rem;
		margin: 0;
		padding: 0;
		border: 0;
	}
	.preferences-content legend {
		margin-bottom: 0.45rem;
		font-weight: 600;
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
	.preferences-help {
		margin: -0.45rem 0 0;
		font-size: 0.9rem;
	}
	.bis-examples {
		display: grid;
		gap: 0.5rem;
		font-size: 0.9rem;
	}
	.preferences-actions {
		justify-content: flex-end;
		margin-top: 1.5rem;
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
