<script lang="ts">
	import { resolve } from '$app/paths';
	import { request } from '#lib/client/api.js';
	import { authError } from '#lib/client/auth-error.js';
	import { locale, t } from '#lib/client/i18n.js';
	import type { PageData } from './$types';
	let { data } = $props<{ data: PageData }>();
	let email = $state('');
	let message = $state('');
	let failed = $state(false);
	let busy = $state(false);

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		busy = true;
		failed = false;
		message = '';
		try {
			await request('/api/auth/reset-password/request', 'POST', { email, locale: $locale });
			message = t($locale, 'resetLinkRequested');
		} catch (cause) {
			failed = true;
			message = authError(cause, $locale, 'resetFailed');
		} finally {
			busy = false;
		}
	}
</script>

<svelte:head><title>{t($locale, 'forgotPassword')} · Chordrrific</title></svelte:head>
<section class="auth-card">
	<h1>{t($locale, 'forgotPassword')}</h1>
	{#if data.emailAvailable}<form onsubmit={submit}>
			<label>
				{t($locale, 'email')}<input type="email" autocomplete="email" bind:value={email} required />
			</label>
			<button class="primary" disabled={busy}>{t($locale, 'sendResetLink')}</button>
		</form>{:else}<p>{t($locale, 'emailUnavailable')}</p>{/if}
	{#if message}<p class={failed ? 'error' : 'success'} role="status">{message}</p>{/if}
	<p><a href={resolve('/login')}>{t($locale, 'signIn')}</a></p>
</section>
