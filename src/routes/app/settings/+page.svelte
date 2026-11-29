<script lang="ts">
	import { goto, refreshAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { request } from '#lib/client/api.js';
	import { locale, t } from '#lib/client/i18n.js';
	import { keyboardShortcuts } from '#lib/client/keyboard-shortcuts.js';
	import { notifyTransient } from '#lib/client/notifications.js';
	import type { PageData } from './$types';
	let { data } = $props<{ data: PageData }>();
	let currentPassword = $state('');
	let newPassword = $state('');
	let message = $state('');
	let preferenceDraft = $state<boolean | null>(null);
	let exportCollections = $derived(preferenceDraft ?? data.user?.exportCollections ?? true);
	let savingPreference = $state(false);
	let preferenceError = $state('');
	async function submit(event: SubmitEvent) {
		event.preventDefault();
		message = '';
		try {
			await request('/api/auth/password', 'POST', { currentPassword, newPassword });
			await refreshAll();
			await goto(resolve('/login'));
		} catch (cause) {
			message = cause instanceof Error ? cause.message : String(cause);
		}
	}
	async function savePreference(event: SubmitEvent) {
		event.preventDefault();
		if (savingPreference) return;
		savingPreference = true;
		preferenceError = '';
		try {
			await request('/api/auth/preferences', 'PATCH', { exportCollections });
			await refreshAll();
			preferenceDraft = null;
			notifyTransient('success', t($locale, 'saved'));
		} catch (cause) {
			preferenceError = cause instanceof Error ? cause.message : String(cause);
		} finally {
			savingPreference = false;
		}
	}
</script>

<svelte:head><title>{t($locale, 'settings')} · Chordrrific</title></svelte:head>
<section class="card" style="max-width:500px">
	<h1>{t($locale, 'settings')}</h1>
	<form
		onsubmit={submit}
		use:keyboardShortcuts={{
			onCancel: () => {
				currentPassword = '';
				newPassword = '';
				message = '';
			}
		}}
	>
		<label>
			{t($locale, 'currentPassword')}<input
				type="password"
				autocomplete="current-password"
				bind:value={currentPassword}
				required
			/>
		</label>
		<label>
			{t($locale, 'newPassword')}<input
				type="password"
				autocomplete="new-password"
				minlength="12"
				bind:value={newPassword}
				required
			/>
		</label>
		<button class="primary">{t($locale, 'changePassword')}</button>
	</form>
	{#if message}<p class="error" role="alert">{message}</p>{/if}
</section>
<section class="card account-preferences">
	<h2>{t($locale, 'exportCollectionsSetting')}</h2>
	<p>{t($locale, 'exportCollectionsDescription')}</p>
	<form onsubmit={savePreference}>
		<label class="checkbox-label">
			<input
				type="checkbox"
				checked={exportCollections}
				onchange={(event) => (preferenceDraft = event.currentTarget.checked)}
			/>
			{t($locale, 'exportCollectionsSetting')}
		</label>
		<div class="actions account-preferences-actions">
			<button class="primary" disabled={savingPreference}>{t($locale, 'save')}</button>
		</div>
	</form>
	{#if preferenceError}<p class="error" role="alert">{preferenceError}</p>{/if}
</section>
