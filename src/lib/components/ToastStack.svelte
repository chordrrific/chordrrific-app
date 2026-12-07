<script lang="ts">
	import { locale, t } from '#lib/client/i18n.js';
	import { dismissToast, toasts } from '#lib/client/notifications.js';
	import Icon from './Icon.svelte';
</script>

{#if $toasts.length}<div class="toast-stack" aria-live="polite">
		{#each $toasts as entry (entry.id)}
			<div
				class="notification-toast"
				class:error-kind={entry.kind === 'error'}
				role={entry.kind === 'error' ? 'alert' : 'status'}
			>
				<div>
					<strong>{entry.title}</strong>{#if entry.body}<p>{entry.body}</p>{/if}
				</div>
				<button
					type="button"
					class="icon-button"
					onclick={() => dismissToast(entry.id)}
					aria-label={t($locale, 'close')}
				>
					<Icon name="close" size={17} />
				</button>
			</div>
		{/each}
	</div>{/if}
