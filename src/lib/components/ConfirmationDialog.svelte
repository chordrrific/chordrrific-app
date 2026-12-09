<script lang="ts">
	import type { ConfirmationRequest } from '#lib/client/confirmation.js';
	import AppDialog from './AppDialog.svelte';
	import { locale, t } from '#lib/client/i18n.js';

	let { request, onResolve } = $props<{
		request: ConfirmationRequest;
		onResolve: (confirmed: boolean) => void;
	}>();
</script>

<AppDialog
	title={t($locale, 'confirmationTitle')}
	onClose={() => onResolve(false)}
	onConfirm={() => onResolve(true)}
>
	<p>{request.message}</p>
	<div class="actions dialog-actions">
		<button type="button" onclick={() => onResolve(false)}>
			{request.cancelLabel}
		</button>
		<button
			type="button"
			class:danger={request.destructive}
			class:primary={!request.destructive}
			onclick={() => onResolve(true)}
		>
			{request.confirmLabel}
		</button>
	</div>
</AppDialog>
