<script lang="ts">
	import { onMount } from 'svelte';
	import { goto, refreshAll } from '$app/navigation';
	import { page } from '$app/state';
	import { asset, resolve } from '$app/paths';
	import { locale, initLocale, setLocale, t } from '#lib/client/i18n.js';
	import { request } from '#lib/client/api.js';
	import Icon from '#lib/components/Icon.svelte';
	import NotificationCenter from '#lib/components/NotificationCenter.svelte';
	import ToastStack from '#lib/components/ToastStack.svelte';
	import ConfirmationDialog from '#lib/components/ConfirmationDialog.svelte';
	import AppBackNavigation from '#lib/components/AppBackNavigation.svelte';
	import TutorialManager from '#lib/components/TutorialManager.svelte';
	import { confirmation, resolveConfirmation } from '#lib/client/confirmation.js';
	import { registerAppBackHandler } from '#lib/client/app-back.js';
	import { openTutorial } from '#lib/client/tutorial-control.js';
	import { initializeNotifications } from '#lib/client/notifications.js';
	import { refreshCatalog } from '#lib/client/catalog-state.js';
	import { chordProFileAccept } from '#lib/client/song-import.js';
	import { themeChangedEvent } from '#lib/client/theme.js';
	import { importSongsWithReport } from '#lib/client/song-import-flow.js';
	import {
		defaultViewerStyles,
		editorStyleVariables,
		themePaletteVariables
	} from '#lib/core/viewer-styles.js';
	import './layout.css';

	let { data, children } = $props();
	let isPresentation = $derived(page.url.pathname.startsWith('/app/present/'));
	let dark = $state(false);
	let openMenu = $state<'language' | 'notifications' | 'user' | null>(null);
	let importing = $state(false);
	let importFileAccept = $state(chordProFileAccept);
	let importReady = $state(false);
	let importCheckId = 0;
	let importInput: HTMLInputElement;
	onMount(() => {
		const unregisterBack = registerAppBackHandler(() => {
			if (!openMenu) return false;
			openMenu = null;
			return true;
		}, 10);
		initLocale();
		dark = localStorage.getItem('chordrrific-theme') === 'dark';
		window.addEventListener('chordrrific-providers-changed', refreshImportFileAccept);
		return () => {
			unregisterBack();
			window.removeEventListener('chordrrific-providers-changed', refreshImportFileAccept);
		};
	});
	$effect(() => {
		if (data.user?.id) void refreshImportFileAccept();
		else {
			importFileAccept = chordProFileAccept;
			importReady = false;
		}
	});
	$effect(() => {
		if (typeof window !== 'undefined') void initializeNotifications(data.user?.id ?? null);
	});
	$effect(() => {
		if (typeof document === 'undefined') return;
		if (isPresentation) return;
		document.documentElement.dataset.theme = dark ? 'dark' : 'light';
		const styles = data.user?.viewerStyles ?? defaultViewerStyles;
		for (const [name, color] of themePaletteVariables(styles))
			document.documentElement.style.setProperty(name, color);
		for (const [name, value] of editorStyleVariables(styles, dark ? 'dark' : 'light'))
			document.documentElement.style.setProperty(name, value);
	});
	function toggleTheme() {
		dark = !dark;
		document.documentElement.dataset.theme = dark ? 'dark' : 'light';
		localStorage.setItem('chordrrific-theme', dark ? 'dark' : 'light');
		window.dispatchEvent(new Event(themeChangedEvent));
	}
	function toggleMenu(menu: 'language' | 'notifications' | 'user') {
		openMenu = openMenu === menu ? null : menu;
		if (openMenu === 'user' && data.user) void refreshImportFileAccept();
	}
	function outsideMenu(event: PointerEvent) {
		if (openMenu && event.target instanceof Element && !event.target.closest('.header-menu'))
			openMenu = null;
	}
	function closeMenuOnEscape(event: KeyboardEvent) {
		if (openMenu && event.key === 'Escape') {
			openMenu = null;
			event.stopImmediatePropagation();
		}
	}
	function chooseLanguage(value: 'es' | 'en') {
		setLocale(value);
		openMenu = null;
		if (data.user?.id) {
			void request('/api/auth/locale', 'PATCH', { locale: value }).catch(() => undefined);
		}
	}
	async function refreshImportFileAccept() {
		const checkId = ++importCheckId;
		importReady = false;
		try {
			const providers =
				await request<{ formats: { extensions: string[] }[] }[]>('/api/import/providers');
			const extensions = providers.flatMap((provider) =>
				provider.formats.flatMap((format) => format.extensions)
			);
			if (checkId === importCheckId)
				importFileAccept = [...new Set([...chordProFileAccept.split(','), ...extensions])].join(
					','
				);
		} catch {
			if (checkId === importCheckId) importFileAccept = chordProFileAccept;
		} finally {
			if (checkId === importCheckId) importReady = true;
		}
	}
	function openImportPicker() {
		openMenu = null;
		importInput.click();
	}
	async function importSelected(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		const files = Array.from(input.files ?? []);
		input.value = '';
		if (!files.length) return;
		importing = true;
		try {
			const imported = await importSongsWithReport(files, $locale);
			if (imported) {
				sessionStorage.setItem('chordrrific-select-import-songId', imported);
				refreshCatalog();
				if (window.location.pathname.replace(/\/$/, '') !== resolve('/app'))
					await goto(resolve('/app'));
			}
		} finally {
			importing = false;
		}
	}
	async function signOut() {
		openMenu = null;
		await request('/api/auth/logout', 'POST');
		await initializeNotifications(null);
		await refreshAll();
		await goto(resolve('/login'), { replace: true });
	}
</script>

<svelte:window onpointerdown={outsideMenu} onkeydown={closeMenuOnEscape} />
{#if !isPresentation}
	{#if data.user}<AppBackNavigation />{/if}
	{#if data.user}{#key `${data.user.id}:${data.user.isAdmin}:${$locale}`}<TutorialManager
				userId={data.user.id}
				language={$locale}
				isAdmin={data.user.isAdmin}
			/>{/key}{/if}
	<header class="site-header">
		<a class="brand" data-tour="brand-logo" href={resolve(data.user ? '/app' : '/login')}>
			<img
				class="brand-logo"
				src={asset('chordrrific-logo.png')}
				alt="Chordrrific"
				width="600"
				height="200"
			/>
		</a>
		<nav class="header-actions" aria-label="Main navigation">
			<button
				class="icon-button"
				type="button"
				data-tour="theme-button"
				onclick={toggleTheme}
				aria-label={t($locale, dark ? 'lightMode' : 'darkMode')}
				title={t($locale, dark ? 'lightMode' : 'darkMode')}
			>
				<Icon name={dark ? 'sun' : 'moon'} />
			</button>
			<div class="header-menu">
				<button
					class="icon-button"
					type="button"
					data-tour="language-button"
					aria-label={t($locale, 'language')}
					title={t($locale, 'language')}
					aria-expanded={openMenu === 'language'}
					onclick={() => toggleMenu('language')}
				>
					<Icon name="globe" />
				</button>
				{#if openMenu === 'language'}<div class="header-dropdown language-options">
						<button
							type="button"
							class:active={$locale === 'es'}
							onclick={() => chooseLanguage('es')}
						>
							Español
						</button><button
							type="button"
							class:active={$locale === 'en'}
							onclick={() => chooseLanguage('en')}
						>
							English
						</button>
					</div>{/if}
			</div>
			{#if data.user}
				<NotificationCenter
					open={openMenu === 'notifications'}
					onToggle={() => toggleMenu('notifications')}
					onClose={() => (openMenu = null)}
				/>
				<div class="header-menu">
					<button
						class="icon-button"
						type="button"
						data-tour="user-menu-trigger"
						aria-label={t($locale, 'userMenu')}
						title={t($locale, 'userMenu')}
						aria-expanded={openMenu === 'user'}
						onclick={() => toggleMenu('user')}
					>
						<Icon name="user" />
					</button>
					{#if openMenu === 'user'}
						<div class="header-dropdown user-dropdown">
							<a
								class="menu-email menu-entry"
								data-tour="settings-entry"
								href={resolve('/app/settings')}
								aria-label={`${t($locale, 'settings')}: ${data.user.email}`}
								title={data.user.email}
								onclick={() => (openMenu = null)}
							>
								<Icon name="settings" size={18} /><span class="menu-settings-label">
									<strong>{t($locale, 'settings')}</strong><small>{data.user.email}</small>
								</span>
							</a>
							{#if data.user.isAdmin}
								<a
									class="menu-entry-no-icon"
									href={resolve('/app/admin')}
									onclick={() => (openMenu = null)}
								>
									{t($locale, 'admin')}
								</a>
							{/if}
							<button
								class="menu-entry"
								type="button"
								onclick={() => {
									openMenu = null;
									openTutorial();
								}}
							>
								<Icon name="document" size={18} /><span>Tutorial</span>
							</button>
							<button
								class="menu-entry"
								type="button"
								data-tour="import-entry"
								disabled={importing || !importReady}
								onclick={openImportPicker}
							>
								<Icon name="import-file" size={18} />
								<span>
									{t(
										$locale,
										importing ? 'importingSongs' : importReady ? 'importSongs' : 'checkingProviders'
									)}
								</span>
							</button>
							<a
								class="menu-entry"
								href="https://chordrrific.fider.io/"
								target="_blank"
								rel="noopener noreferrer"
								onclick={() => (openMenu = null)}
							>
								<Icon name="message" size={18} /><span>{t($locale, 'suggestions')}</span>
							</a>
							<button class="menu-entry" type="button" onclick={signOut}>
								<Icon name="sign-out" size={18} /><span>{t($locale, 'signOut')}</span>
							</button>
						</div>
					{/if}
				</div>
			{/if}
		</nav>
	</header>
{/if}
<input
	bind:this={importInput}
	type="file"
	accept={importFileAccept}
	multiple
	hidden
	aria-label={t($locale, 'importSongs')}
	onchange={importSelected}
/>
<main class:presentation-main={isPresentation}>{@render children()}</main>
{#if !isPresentation}<ToastStack />{/if}
{#if !isPresentation && $confirmation}<ConfirmationDialog
		request={$confirmation}
		onResolve={resolveConfirmation}
	/>{/if}
