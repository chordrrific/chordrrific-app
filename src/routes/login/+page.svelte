<script lang="ts">
	import { goto, refreshAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { request } from '#lib/client/api.js';
	import { authError } from '#lib/client/auth-error.js';
	import { locale, t } from '#lib/client/i18n.js';
	import { keyboardShortcuts } from '#lib/client/keyboard-shortcuts.js';
	import GoogleSignIn from '#lib/components/GoogleSignIn.svelte';
	import type { PageData } from './$types';
	let { data } = $props<{ data: PageData }>();
	let email = $state('');
	let password = $state('');
	let message = $state('');
	let busy = $state(false);

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		busy = true;
		message = '';
		try {
			await request('/api/auth/login', 'POST', { email, password, locale: $locale });
			await refreshAll();
			await goto(resolve('/app'), { replace: true });
		} catch (cause) {
			message = authError(cause, $locale, 'loginFailed');
		} finally {
			busy = false;
		}
	}

	async function googleSignIn(credential: string) {
		busy = true;
		message = '';
		try {
			const result = await request<{ status: 'pending' | 'signedIn' }>('/api/auth/google', 'POST', {
				credential,
				locale: $locale
			});
			if (result.status === 'pending') {
				message = t($locale, 'verificationSent');
			} else {
				await refreshAll();
				await goto(resolve('/app'), { replace: true });
			}
		} catch (cause) {
			message = authError(cause, $locale, 'loginFailed');
		} finally {
			busy = false;
		}
	}
</script>

<svelte:head><title>{t($locale, 'signIn')} · Chordrrific</title></svelte:head>
<section class="auth-card">
	<h1>{t($locale, 'privateLibrary')}</h1>
	<p>{t($locale, 'intro')}</p>
	<form
		onsubmit={submit}
		use:keyboardShortcuts={{
			onCancel: () => {
				email = '';
				password = '';
				message = '';
			}
		}}
	>
		<label>
			{t($locale, 'email')}<input
				type="email"
				autocomplete="username"
				bind:value={email}
				required
			/>
		</label>
		<label>
			{t($locale, 'password')}<input
				type="password"
				autocomplete="current-password"
				bind:value={password}
				required
			/>
		</label>
		<button class="primary" disabled={busy}>{t($locale, 'signIn')}</button>
	</form>
	{#if data.googleClientId}<GoogleSignIn
			clientId={data.googleClientId}
			onCredential={googleSignIn}
		/>{/if}
	{#if data.emailAvailable}<p>
			<a href={resolve('/forgot-password')}>{t($locale, 'forgotPassword')}</a>
		</p>{/if}
	{#if data.registrationOpen}
		<p><a href={resolve('/register')}>{t($locale, 'createAccount')}</a></p>
	{:else}
		<p class="muted">{t($locale, 'registrationClosed')}</p>
	{/if}
	{#if message}<p class="error" role="alert">{message}</p>{/if}
</section>
