<script lang="ts">
	import type { Snippet } from 'svelte';
	import { locale, t } from '#lib/client/i18n.js';
	import Icon from './Icon.svelte';
	import { appBackDialog } from '#lib/client/app-back.js';
	let {
		title,
		onClose,
		onConfirm,
		wide = false,
		fixedHeight = false,
		fullScreenMobile = false,
		contentScroll = true,
		headerActions,
		children
	} = $props<{
		title: string;
		onClose: () => void;
		onConfirm?: () => void;
		wide?: boolean;
		fixedHeight?: boolean;
		fullScreenMobile?: boolean;
		contentScroll?: boolean;
		headerActions?: Snippet;
		children: Snippet;
	}>();
	function openDialog(node: HTMLDialogElement) {
		node.showModal();
		return {
			destroy() {
				if (node.open) node.close();
			}
		};
	}
</script>

<dialog
	class="app-dialog"
	class:wide
	class:fixed-height={fixedHeight}
	class:full-screen-mobile={fullScreenMobile}
	data-dialog-layer
	use:openDialog
	use:appBackDialog={onClose}
	aria-label={title}
	oncancel={(event) => {
		event.preventDefault();
		onClose();
	}}
	onkeydown={(event) => {
		if (event.key === 'Escape') {
			event.preventDefault();
			event.stopPropagation();
			onClose();
		} else if (event.key === 'Enter' && (event.ctrlKey || event.metaKey) && onConfirm) {
			event.preventDefault();
			event.stopPropagation();
			onConfirm();
		}
	}}
>
	<div class="app-dialog-header">
		<strong>{title}</strong>
		{#if headerActions}<div class="app-dialog-header-actions">{@render headerActions()}</div>{/if}
		<button type="button" class="icon-button" aria-label={t($locale, 'close')} onclick={onClose}>
			<Icon name="close" size={18} />
		</button>
	</div>
	<div class="app-dialog-content" class:no-scroll={!contentScroll}>{@render children()}</div>
</dialog>

<style>
	.app-dialog {
		position: fixed;
		inset: 50% auto auto 50%;
		width: min(540px, calc(100vw - 2rem));
		max-width: calc(100vw - 2rem);
		max-height: min(92dvh, 900px);
		margin: 0;
		padding: 0;
		transform: translate(-50%, -50%);
		border: 1px solid var(--border);
		border-radius: 0.85rem;
		background: var(--surface);
		color: var(--ink);
		box-shadow: 0 20px 55px #0004;
	}
	.app-dialog.wide {
		width: min(800px, calc(100vw - 2rem));
	}
	.app-dialog.fixed-height {
		display: flex;
		flex-direction: column;
		height: 66.6667dvh;
		overflow: hidden;
	}
	.app-dialog::backdrop {
		background: #091712ae;
	}
	.app-dialog-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem;
		padding: 0.55rem 1rem;
		border-bottom: 1px solid var(--border);
	}
	.app-dialog-header strong {
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.app-dialog-header-actions {
		display: flex;
		flex: 1;
		align-items: center;
		justify-content: space-between;
		gap: 0.25rem;
		min-width: 0;
	}
	.app-dialog-header > .icon-button {
		margin-left: auto;
	}
	.app-dialog-header-actions + .icon-button {
		margin-left: 0;
	}
	.app-dialog-content {
		padding: 1rem;
		overflow: auto;
		max-height: calc(92dvh - 3.5rem);
	}
	.app-dialog-content.no-scroll {
		overflow: hidden;
	}
	.app-dialog.fixed-height .app-dialog-content {
		display: flex;
		flex: 1;
		flex-direction: column;
		min-height: 0;
	}
	.app-dialog.fixed-height .app-dialog-content :global(.membership-columns) {
		min-height: 0;
	}
	.app-dialog.fixed-height .app-dialog-content :global(.membership-list) {
		min-height: 0;
	}
	@media (max-width: 800px) {
		.app-dialog.full-screen-mobile {
			inset: 0;
			width: 100vw;
			max-width: 100vw;
			height: 100dvh;
			max-height: 100dvh;
			transform: none;
			border-radius: 0;
		}
		.app-dialog.full-screen-mobile .app-dialog-content {
			max-height: none;
			height: calc(100dvh - 3.5rem);
		}
	}
</style>
