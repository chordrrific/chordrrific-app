<script lang="ts">
	import { locale, t } from '#lib/client/i18n.js';
	import { keyboardShortcuts } from '#lib/client/keyboard-shortcuts.js';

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

	function openDialog(node: HTMLDialogElement) {
		node.showModal();
		node.querySelector<HTMLButtonElement>('button')?.focus();
		return {
			destroy() {
				if (node.open) node.close();
			}
		};
	}
</script>

<dialog
	class="unsaved-dialog confirmation-dialog unsaved-choice-dialog"
	use:openDialog
	use:keyboardShortcuts={{
		onSave: () => {
			if (!busy && !saveDisabled) void onSave();
		},
		onCancel: () => {
			if (!busy) onStay();
		}
	}}
	role="alertdialog"
	aria-modal="true"
	aria-label={message}
	oncancel={(event) => {
		event.preventDefault();
		if (!busy) onStay();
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
</dialog>

<style>
	.unsaved-choice-dialog {
		width: min(540px, calc(100vw - 2rem));
		container-type: inline-size;
	}
	.unsaved-choice-actions {
		flex-wrap: nowrap;
	}
	.unsaved-choice-actions button {
		white-space: nowrap;
	}
	@container (max-width: 405px) {
		.unsaved-choice-actions {
			flex-direction: column;
			align-items: stretch;
		}
	}
</style>
