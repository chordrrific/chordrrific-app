<script lang="ts">
	import { goto, refreshAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { request } from '#lib/client/api.js';
	import { authError } from '#lib/client/auth-error.js';
	import { confirmAction } from '#lib/client/confirmation.js';
	import { locale, t } from '#lib/client/i18n.js';
	import { keyboardShortcuts } from '#lib/client/keyboard-shortcuts.js';
	import PreferencesSettings from '#lib/components/PreferencesSettings.svelte';
	import GoogleSignIn from '#lib/components/GoogleSignIn.svelte';
	import type { PageData } from './$types';
	let { data } = $props<{ data: PageData }>();
	let currentPassword = $state('');
	let newPassword = $state('');
	let message = $state('');
	let accountMessage = $state('');
	let accountFailed = $state(false);
	let deleting = $state(false);
	async function requestVerification() {
		accountMessage = '';
		accountFailed = false;
		try {
			await request('/api/auth/verify-email/request', 'POST', { locale: $locale });
			accountMessage = t($locale, 'verificationSent');
		} catch (cause) {
			accountFailed = true;
			accountMessage = authError(cause, $locale, 'registrationFailed');
		}
	}
	async function linkGoogle(credential: string) {
		accountMessage = '';
		accountFailed = false;
		try {
			await request('/api/auth/google/link', 'POST', { credential });
			await refreshAll();
			accountMessage = t($locale, 'googleLinked');
		} catch (cause) {
			accountFailed = true;
			accountMessage = authError(cause, $locale, 'loginFailed');
		}
	}
	async function unlinkGoogle() {
		accountMessage = '';
		accountFailed = false;
		try {
			await request('/api/auth/google/link', 'DELETE');
			await refreshAll();
			accountMessage = t($locale, 'googleUnlinked');
		} catch (cause) {
			accountFailed = true;
			accountMessage = authError(cause, $locale, 'loginFailed');
		}
	}
	async function submit(event: SubmitEvent) {
		event.preventDefault();
		message = '';
		try {
			await request('/api/auth/password', 'POST', { currentPassword, newPassword });
			await refreshAll();
			await goto(resolve('/login'), { replace: true });
		} catch (cause) {
			message = authError(cause, $locale, 'error');
		}
	}
	async function removeAccount() {
		if (
			!(await confirmAction(t($locale, 'confirmDeleteAccount'), {
				confirmLabel: t($locale, 'delete'),
				destructive: true
			}))
		)
			return;
		deleting = true;
		accountMessage = '';
		accountFailed = false;
		try {
			await request('/api/account', 'DELETE');
			await refreshAll();
			await goto(resolve('/login'), { replace: true });
		} catch (cause) {
			deleting = false;
			accountFailed = true;
			accountMessage = cause instanceof Error ? cause.message : String(cause);
		}
	}
</script>

<svelte:head><title>{t($locale, 'settings')} · Chordrrific</title></svelte:head>
<section class="card" data-tour="account-settings" style="max-width:500px">
	<h1>{t($locale, 'settings')}</h1>
	{#if data.user && !data.user.emailVerified}
		<p>{t($locale, 'emailNotVerified')}</p>
		{#if data.emailAvailable}<button type="button" onclick={requestVerification}>
				{t($locale, 'sendVerification')}
			</button>{:else}<p>{t($locale, 'emailUnavailable')}</p>{/if}
	{/if}
	{#if data.user?.hasPassword}<form
			onsubmit={submit}
			use:keyboardShortcuts={{
				onCancel: () => {
					currentPassword = '';
					newPassword = '';
					message = '';
				}
			}}
		>
			{#if data.user}
				<div class="account-email">
					<strong>{t($locale, 'email')}</strong>
					<span>{data.user.email}</span>
				</div>
			{/if}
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
					minlength={data.passwordPolicy.minLength}
					bind:value={newPassword}
					required
				/>
			</label>
			<p class="muted">
				{t($locale, 'passwordRequirement').replace('{min}', String(data.passwordPolicy.minLength))}
			</p>
			<button class="primary">{t($locale, 'changePassword')}</button>
		</form>{:else}
		<p>{t($locale, 'noPasswordYet')}</p>
		{#if data.user?.emailVerified && data.emailAvailable}<a href={resolve('/forgot-password')}>
				{t($locale, 'setPasswordByEmail')}
			</a>{/if}
	{/if}
	{#if message}<p class="error" role="alert">{message}</p>{/if}
	{#if data.googleClientId}
		<h2>{t($locale, 'googleAccess')}</h2>
		{#if data.user?.hasGoogle}
			<p>{t($locale, 'googleLinked')}</p>
			<button type="button" onclick={unlinkGoogle} disabled={!data.user.hasPassword}>
				{t($locale, 'unlinkGoogle')}
			</button>
			{#if !data.user.hasPassword}<p>{t($locale, 'setPasswordBeforeUnlink')}</p>{/if}
		{:else}
			<GoogleSignIn clientId={data.googleClientId} onCredential={linkGoogle} text="continue_with" />
		{/if}
	{/if}
	{#if accountMessage}<p class={accountFailed ? 'error' : 'success'} role="status">
			{accountMessage}
		</p>{/if}
	<div class="actions account-delete">
		<button class="danger" type="button" disabled={deleting} onclick={removeAccount}>
			{t($locale, 'deleteAccount')}
		</button>
	</div>
</section>
<PreferencesSettings user={data.user} />

<style>
	.account-email {
		display: grid;
		gap: 0.3rem;
	}
	.account-email span {
		overflow-wrap: anywhere;
	}
	.account-delete {
		margin-top: 1.5rem;
	}
</style>
