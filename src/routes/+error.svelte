<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { locale, t } from '#lib/client/i18n.js';

	$effect(() => {
		if (page.status === 404 && page.url.pathname !== resolve('/app')) {
			void goto(resolve('/app'), { replaceState: true });
		}
	});
</script>

{#if page.status === 404 && page.url.pathname !== resolve('/app')}
	<p>{t($locale, 'loading')}</p>
{:else}
	<h1>{page.status}</h1>
	<p>{page.error?.message ?? 'Error'}</p>
{/if}
