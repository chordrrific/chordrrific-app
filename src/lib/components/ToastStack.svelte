<script lang="ts">
	import { locale, t } from '#lib/client/i18n.js';
	import {
		dismissToast,
		holdToast,
		notifyTransient,
		resumeToast,
		toasts,
		type AppNotification
	} from '#lib/client/notifications.js';
	import Icon from './Icon.svelte';
	let busyActions = $state<string[]>([]);
	async function runAction(entry: AppNotification) {
		if (!entry.action || busyActions.includes(entry.id)) return;
		holdToast(entry.id);
		busyActions = [...busyActions, entry.id];
		try {
			await entry.action.run();
			dismissToast(entry.id, true);
		} catch (cause) {
			resumeToast(entry);
			notifyTransient(
				'error',
				t($locale, 'error'),
				cause instanceof Error ? cause.message : String(cause)
			);
		} finally {
			busyActions = busyActions.filter((id) => id !== entry.id);
		}
	}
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
					{#if entry.action}<button
							type="button"
							class="toast-action"
							disabled={busyActions.includes(entry.id)}
							onclick={() => runAction(entry)}
						>
							{entry.action.label}
						</button>{/if}
				</div>
				<button
					type="button"
					class="icon-button"
					disabled={busyActions.includes(entry.id)}
					onclick={() => dismissToast(entry.id)}
					aria-label={t($locale, 'close')}
				>
					<Icon name="close" size={17} />
				</button>
			</div>
		{/each}
	</div>{/if}
