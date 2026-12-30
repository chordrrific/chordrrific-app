<script lang="ts">
	import { onMount, tick } from 'svelte';
	import type { PageData } from './$types';
	import { ApiError, request } from '#lib/client/api.js';
	import {
		presentationTabId,
		watchPresentation,
		type PresentationSnapshot
	} from '#lib/client/presentation-network.js';
	import type { Song } from '#lib/client/types.js';
	import { defaultUserPreferences } from '#lib/core/user-preferences.js';
	import { themePaletteVariables, type ViewerTheme } from '#lib/core/viewer-styles.js';
	import { locale, t } from '#lib/client/i18n.js';
	import { notifyTransient } from '#lib/client/notifications.js';
	import { readPresentationZoom, savePresentationZoom } from '#lib/client/presentation-zoom.js';
	import Icon from '#lib/components/Icon.svelte';
	import SongViewer from '#lib/components/SongViewer.svelte';
	import TextZoomPopover from '#lib/components/TextZoomPopover.svelte';
	import ToastStack from '#lib/components/ToastStack.svelte';

	let { data } = $props<{ data: PageData }>();
	// svelte-ignore state_referenced_locally
	let presentation = $state<PresentationSnapshot>(data.presentation);
	let song = $state<Song | null>(null);
	let problem = $state<string | null>(null);
	let ended = $state(false);
	let fullscreenAvailable = $state(false);
	let fullscreenActive = $state(false);
	let localTheme = $state<ViewerTheme | null>(null);
	let localZoom = $state<number | null>(null);
	let zoomOpen = $state(false);
	let shownTheme = $derived(localTheme ?? presentation.view.themeMode ?? 'light');
	let shownZoom = $derived(localZoom ?? presentation.view.zoom);
	let screenView = $derived({ ...presentation.view, zoom: shownZoom });
	let visualPreferences = $derived(
		presentation.visualPreferences ?? data.user ?? defaultUserPreferences
	);
	let screenElement: HTMLDivElement;
	let displayId = '';
	let sequence = 0;
	let appliedRevision = -1;
	let renderedRevision = -1;
	let renderWaiters: Array<{ revision: number; resolve: () => void }> = [];
	let root = $derived(`/api/presentations/${encodeURIComponent(data.presentation.id)}`);
	let localThemeKey = $derived(`chordrrific-presentation-theme-${data.presentation.id}`);
	$effect(() => {
		if (typeof document === 'undefined') return;
		document.documentElement.dataset.theme = shownTheme;
		for (const [name, color] of themePaletteVariables(visualPreferences.viewerStyles)) {
			document.documentElement.style.setProperty(name, color);
		}
	});
	function toggleTheme(): void {
		localTheme = shownTheme === 'dark' ? 'light' : 'dark';
		sessionStorage.setItem(localThemeKey, localTheme);
	}
	function setZoom(value: number): void {
		localZoom = savePresentationZoom(data.presentation.id, value);
	}
	function closeZoomOutside(event: PointerEvent): void {
		if (
			zoomOpen &&
			event.target instanceof Element &&
			!event.target.closest('.presentation-zoom-button, .presentation-zoom-popover')
		) {
			zoomOpen = false;
		}
	}
	function closeZoomOnEscape(event: KeyboardEvent): void {
		if (!zoomOpen || event.key !== 'Escape') return;
		event.preventDefault();
		zoomOpen = false;
	}
	function updateFullscreenState(): void {
		fullscreenAvailable =
			typeof screenElement?.requestFullscreen === 'function' &&
			document.fullscreenEnabled !== false;
		fullscreenActive = document.fullscreenElement === screenElement;
	}
	function notifyFullscreenFailure(): void {
		notifyTransient('error', t($locale, 'fullscreenRequestRejected'), '', { durationMs: 6000 });
	}
	function enterFullscreen(): void {
		if (!fullscreenAvailable) return;
		try {
			void screenElement.requestFullscreen().catch(notifyFullscreenFailure);
		} catch {
			notifyFullscreenFailure();
		}
	}
	onMount(() => {
		const stored = sessionStorage.getItem(localThemeKey);
		if (stored === 'light' || stored === 'dark') localTheme = stored;
		localZoom = readPresentationZoom(data.presentation.id);
		updateFullscreenState();
		document.addEventListener('fullscreenchange', updateFullscreenState);
		return () => document.removeEventListener('fullscreenchange', updateFullscreenState);
	});
	function displayError(cause: unknown): void {
		if (ended) return;
		if (cause instanceof ApiError && (cause.status === 404 || cause.status === 409)) {
			sequence++;
			song = null;
		}
		problem = cause instanceof Error ? cause.message : String(cause);
	}

	async function refreshSong(id: string): Promise<Song> {
		const response = await fetch(`/api/songs/${encodeURIComponent(id)}`, {
			cache: 'no-store',
			headers: { Accept: 'application/json' }
		});
		if (!response.ok) throw new Error(`Song request failed (${response.status})`);
		return (await response.json()) as Song;
	}
	function markRendered(revision: number): void {
		renderedRevision = Math.max(renderedRevision, revision);
		const waiting = renderWaiters;
		renderWaiters = [];
		for (const waiter of waiting) {
			if (waiter.revision <= renderedRevision) waiter.resolve();
			else renderWaiters.push(waiter);
		}
	}
	function waitForRender(revision: number): Promise<void> {
		if (!song || renderedRevision >= revision) return Promise.resolve();
		return new Promise<void>((resolve) => renderWaiters.push({ revision, resolve }));
	}

	async function showSnapshot(next: PresentationSnapshot): Promise<void> {
		const current = ++sequence;
		try {
			const nextSong = next.songId ? await refreshSong(next.songId) : null;
			if (current !== sequence) return;
			song = nextSong;
			presentation = next;
			problem = null;
			await tick();
			await waitForRender(next.revision);
			if (current !== sequence || appliedRevision >= next.revision) return;
			await request(`${root}/applied`, 'POST', { displayId, revision: next.revision });
			appliedRevision = next.revision;
		} catch (cause) {
			if (current === sequence) displayError(cause);
		}
	}

	onMount(() => {
		displayId = presentationTabId('display');
		let unsubscribe = (): void => {};
		let lease: ReturnType<typeof setInterval> | null = null;
		let disposed = false;
		let departureSent = false;
		let claimRendering = false;
		function finishPresentation(): void {
			if (ended) return;
			ended = true;
			unsubscribe();
			unsubscribe = () => {};
			sequence++;
			song = null;
			problem = null;
			zoomOpen = false;
			if (lease) {
				clearInterval(lease);
				lease = null;
			}
			try {
				window.close();
			} catch {
				// The browser may keep a tab it did not open by script.
			}
		}
		function announceDeparture(): void {
			if (ended || departureSent || !displayId) return;
			departureSent = true;
			if (lease) {
				clearInterval(lease);
				lease = null;
			}
			const url = `${root}/leave`;
			const body = new Blob([JSON.stringify({ displayId })], { type: 'application/json' });
			let sent: boolean;
			try {
				sent = navigator.sendBeacon?.(url, body) ?? false;
			} catch {
				sent = false;
			}
			if (!sent) {
				void fetch(url, { method: 'POST', body, keepalive: true }).catch(() => undefined);
			}
		}
		function resumePage(event: PageTransitionEvent): void {
			if (ended || !event.persisted) return;
			departureSent = false;
			void claim().catch(displayError);
			if (!lease) lease = setInterval(() => void claim().catch(displayError), 5_000);
		}
		window.addEventListener('pagehide', announceDeparture);
		window.addEventListener('pageshow', resumePage);
		async function claim(): Promise<void> {
			if (disposed || departureSent || ended) return;
			const next = await request<PresentationSnapshot>(`${root}/claim`, 'POST', { displayId });
			if (disposed || departureSent || ended) return;
			problem = null;
			if (
				!claimRendering &&
				(appliedRevision < 0 || next.revision > presentation.revision || (next.songId && !song))
			) {
				claimRendering = true;
				void showSnapshot(next).finally(() => (claimRendering = false));
			}
		}
		void claim()
			.then(() => {
				if (disposed || ended) return;
				unsubscribe = watchPresentation(
					data.presentation.id,
					(next) => {
						if (next) {
							problem = null;
							if (next.revision > presentation.revision) void showSnapshot(next);
						} else finishPresentation();
					},
					() => {
						if (!ended) problem = t($locale, 'presentationConnectionLost');
					}
				);
				lease = setInterval(() => void claim().catch(displayError), 5_000);
			})
			.catch(displayError);
		return () => {
			disposed = true;
			window.removeEventListener('pagehide', announceDeparture);
			window.removeEventListener('pageshow', resumePage);
			announceDeparture();
			sequence++;
			for (const waiter of renderWaiters) waiter.resolve();
			renderWaiters = [];
			unsubscribe();
			if (lease) clearInterval(lease);
		};
	});
</script>

<svelte:window onpointerdown={closeZoomOutside} onkeydown={closeZoomOnEscape} />

<svelte:head><title>{song?.title ?? t($locale, 'preview')} · Chordrrific</title></svelte:head>
<div class="presentation-screen" bind:this={screenElement}>
	{#if !ended}
		<button
			type="button"
			class="presentation-theme-button"
			aria-label={t($locale, shownTheme === 'dark' ? 'lightMode' : 'darkMode')}
			title={t($locale, shownTheme === 'dark' ? 'lightMode' : 'darkMode')}
			onclick={toggleTheme}
		>
			<Icon name={shownTheme === 'dark' ? 'sun' : 'moon'} size={19} />
		</button>
		<button
			type="button"
			class="presentation-zoom-button"
			aria-label={`${t($locale, 'zoom')}: ${shownZoom}%`}
			title={`${t($locale, 'zoom')}: ${shownZoom}%`}
			aria-expanded={zoomOpen}
			onclick={() => (zoomOpen = !zoomOpen)}
		>
			<Icon name="search" size={19} />
		</button>
		{#if zoomOpen}
			<div class="presentation-zoom-popover">
				<TextZoomPopover value={shownZoom} onChange={setZoom} />
			</div>
		{/if}
		{#if fullscreenAvailable && !fullscreenActive}<button
				type="button"
				class="presentation-fullscreen-button"
				aria-label={t($locale, 'enterFullscreen')}
				title={t($locale, 'enterFullscreen')}
				onclick={enterFullscreen}
			>
				<Icon name="fullscreen" size={19} />
			</button>{/if}
	{/if}
	{#if ended}
		<p class="presentation-ended" role="status">
			{t($locale, 'presentationEnded')}
			{t($locale, 'presentationMayClose')}
		</p>
	{/if}
	{#if problem}<p class="error" role="alert">{problem}</p>{/if}
	{#if song}
		<SongViewer
			{song}
			preferences={visualPreferences}
			onPinChange={async () => false}
			presentationOnly
			presentationView={screenView}
			presentationRevision={presentation.revision}
			onPresentationReady={markRendered}
		/>
	{/if}
	<ToastStack />
</div>
