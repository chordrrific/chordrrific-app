<script lang="ts">
	import { locale, t } from '#lib/client/i18n.js';
	import AppDialog from './AppDialog.svelte';

	let {
		message,
		busy = false,
		saveDisabled = false,
		errors = [],
		onStay,
		onLeave,
		onSave
	} = $props<{
		message: string;
		busy?: boolean;
		saveDisabled?: boolean;
		errors?: string[];
		onStay: () => void;
		onLeave: () => void | Promise<void>;
		onSave: () => void | Promise<void>;
	}>();
</script>

<AppDialog
	title={t($locale, 'unsavedChanges')}
	onClose={() => {
		if (!busy) onStay();
	}}
	onConfirm={() => {
		if (!busy && !saveDisabled) void onSave();
	}}
>
	<p>{message}</p>
	{#each errors as error, index (index)}<p class="error" role="alert">{error}</p>{/each}
	<div class="actions dialog-actions unsaved-choice-actions">
		<button type="button" disabled={busy} onclick={onStay}>{t($locale, 'stayOnPage')}</button>
		<button type="button" class="danger" disabled={busy} onclick={onLeave}>
			{t($locale, 'leaveWithoutSaving')}
		</button>
		<button type="button" class="primary" disabled={busy || saveDisabled} onclick={onSave}>
			{t($locale, 'saveAndLeave')}
		</button>
	</div>
</AppDialog>

<style>
	.unsaved-choice-actions {
		flex-wrap: nowrap;
	}
	.unsaved-choice-actions button {
		white-space: nowrap;
	}
	@media (max-width: 560px) {
		.unsaved-choice-actions {
			flex-direction: column;
			align-items: stretch;
		}
	}
</style>
