<script lang="ts">
	import { goto, refreshAll } from '$app/navigation';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { request } from '#lib/client/api.js';
	import { authError } from '#lib/client/auth-error.js';
	import { locale, t } from '#lib/client/i18n.js';
	let token = $derived(page.url.searchParams.get('token') ?? '');
	let password = $state('');
	let passwordConfirmation = $state('');
	let message = $state('');
	let success = $state(false);
	let busy = $state(false);

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		if (password !== passwordConfirmation) {
			message = t($locale, 'passwordsDoNotMatch');
			return;
		}
		busy = true;
		message = '';
		try {
			await request('/api/auth/reset-password', 'POST', { token, password, passwordConfirmation });
			success = true;
			password = '';
			passwordConfirmation = '';
			message = t($locale, 'passwordReset');
			await refreshAll();
			await goto(resolve('/app'), { replace: true });
		} catch (cause) {
			if (!success) message = authError(cause, $locale, 'invalidAuthLink');
		} finally {
			busy = false;
		}
	}
</script>

<svelte:head>
	<title>{t($locale, 'resetPassword')} · Chordrrific</title><meta
		name="referrer"
		content="no-referrer"
	/>
</svelte:head>
<section class="auth-card">
	<h1>{t($locale, 'resetPassword')}</h1>
	{#if token && !success}
		<form onsubmit={submit}>
			<label>
				{t($locale, 'newPassword')}<input
					type="password"
					autocomplete="new-password"
					minlength={page.data.passwordPolicy.minLength}
					bind:value={password}
					required
				/>
			</label>
			<label>
				{t($locale, 'confirmNewPassword')}<input
					type="password"
					autocomplete="new-password"
					minlength={page.data.passwordPolicy.minLength}
					bind:value={passwordConfirmation}
					required
				/>
			</label>
			<p class="muted">
				{t($locale, 'passwordRequirement').replace(
					'{min}',
					String(page.data.passwordPolicy.minLength)
				)}
			</p>
			<button class="primary" disabled={busy}>{t($locale, 'save')}</button>
		</form>
	{/if}
	{#if !token}<p class="error">{t($locale, 'invalidAuthLink')}</p>{/if}
	{#if message}<p class={success ? 'success' : 'error'} role="status">{message}</p>{/if}
	<p>
		<a href={resolve(success ? '/app' : '/login')}>
			{t($locale, success ? 'privateLibrary' : 'signIn')}
		</a>
	</p>
</section>
