<script lang="ts">
	import { goto, refreshAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { request } from '#lib/client/api.js';
	import { authError } from '#lib/client/auth-error.js';
	import { locale, t } from '#lib/client/i18n.js';
	import GoogleSignIn from '#lib/components/GoogleSignIn.svelte';
	import type { PageData } from './$types';

	let { data } = $props<{ data: PageData }>();
	let email = $state('');
	let password = $state('');
	let busy = $state(false);
	let message = $state('');
	let failed = $state(false);

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		busy = true;
		failed = false;
		message = '';
		try {
			await request('/api/auth/register', 'POST', { email, password, locale: $locale });
			message = t($locale, 'verificationSent');
			password = '';
		} catch (cause) {
			failed = true;
			message = authError(cause, $locale, 'registrationFailed');
		} finally {
			busy = false;
		}
	}

	async function googleSignIn(credential: string) {
		busy = true;
		failed = false;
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
			failed = true;
			message = authError(cause, $locale, 'registrationFailed');
		} finally {
			busy = false;
		}
	}
</script>

<svelte:head><title>{t($locale, 'createAccount')} · Chordrrific</title></svelte:head>
<section class="auth-card">
	<h1>{t($locale, 'createAccount')}</h1>
	{#if !data.registrationOpen}
		<p>{t($locale, 'registrationClosed')}</p>
	{:else}
		{#if data.emailAvailable}
			<form onsubmit={submit}>
				<label>
					{t($locale, 'email')}<input
						type="email"
						autocomplete="email"
						bind:value={email}
						required
					/>
				</label>
				<label>
					{t($locale, 'password')}<input
						type="password"
						autocomplete="new-password"
						minlength={data.passwordPolicy.minLength}
						bind:value={password}
						required
					/>
				</label>
				<p class="muted">
					{t($locale, 'passwordRequirement').replace(
						'{min}',
						String(data.passwordPolicy.minLength)
					)}
				</p>
				<button class="primary" disabled={busy}>{t($locale, 'createAccount')}</button>
			</form>
		{:else}
			<p>{t($locale, 'emailRegistrationUnavailable')}</p>
		{/if}
		{#if data.googleClientId}<GoogleSignIn
				clientId={data.googleClientId}
				onCredential={googleSignIn}
				text="signup_with"
			/>{/if}
	{/if}
	<p><a href={resolve('/login')}>{t($locale, 'signIn')}</a></p>
	{#if message}<p class={failed ? 'error' : 'success'} role="status">{message}</p>{/if}
</section>
