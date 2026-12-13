<script lang="ts">
	import { onMount } from 'svelte';
	import { goto, refreshAll } from '$app/navigation';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { request } from '#lib/client/api.js';
	import { authError } from '#lib/client/auth-error.js';
	import { locale, t } from '#lib/client/i18n.js';
	import GoogleSignIn from '#lib/components/GoogleSignIn.svelte';
	import type { PageData } from './$types';
	let { data } = $props<{ data: PageData }>();
	let token = $derived(page.url.searchParams.get('token') ?? '');
	let method = $derived(page.url.searchParams.get('method') ?? 'existing');
	let password = $state('');
	let message = $state('');
	let success = $state(false);
	let busy = $state(false);

	async function confirm(credential?: string) {
		if (busy || success) return;
		busy = true;
		message = '';
		try {
			await request('/api/auth/verify-email', 'POST', {
				token,
				password: method === 'email' ? password : undefined,
				credential
			});
			password = '';
			success = true;
			message = t($locale, 'emailVerified');
			await refreshAll();
			await goto(resolve('/app'), { replace: true });
		} catch (cause) {
			if (!success) message = authError(cause, $locale, 'invalidAuthLink');
		} finally {
			busy = false;
		}
	}
	function submit(event: SubmitEvent) {
		event.preventDefault();
		void confirm();
	}
	onMount(() => {
		if (token && method === 'existing') void confirm();
	});
</script>

<svelte:head>
	<title>{t($locale, 'verifyEmail')} · Chordrrific</title><meta
		name="referrer"
		content="no-referrer"
	/>
</svelte:head>
<section class="auth-card">
	<h1>{t($locale, 'verifyEmail')}</h1>
	{#if token && !success}
		{#if method === 'email'}
			<p>{t($locale, 'registrationPasswordHint')}</p>
			<form onsubmit={submit}>
				<label>
					{t($locale, 'password')}<input
						type="password"
						autocomplete="current-password"
						bind:value={password}
						required
					/>
				</label>
				<button class="primary" disabled={busy}>{t($locale, 'verifyEmail')}</button>
			</form>
		{:else if method === 'google'}
			<p>{t($locale, 'googleConfirmationHint')}</p>
			{#if data.googleClientId}<GoogleSignIn
					clientId={data.googleClientId}
					onCredential={confirm}
					text="continue_with"
				/>{:else}<p>{t($locale, 'googleUnavailable')}</p>{/if}
		{:else}
			{#if busy}<p role="status">{t($locale, 'verifyingEmail')}</p>{/if}
		{/if}
	{/if}
	{#if !token}<p class="error">{t($locale, 'invalidAuthLink')}</p>{/if}
	{#if message}<p class={success ? 'success' : 'error'} role="status">{message}</p>{/if}
	<p>
		<a href={resolve(success ? '/app' : '/login')}>
			{t($locale, success ? 'privateLibrary' : 'signIn')}
		</a>
	</p>
</section>
