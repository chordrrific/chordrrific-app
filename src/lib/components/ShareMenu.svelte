<script lang="ts">
	import { locale, t } from '#lib/client/i18n.js';
	import Icon from './Icon.svelte';

	let {
		open,
		variant = 'card',
		title,
		onToggle,
		onSelect
	} = $props<{
		open: boolean;
		variant?: 'card' | 'bulk' | 'viewer';
		title?: string;
		onToggle: () => void;
		onSelect: () => void;
	}>();
	let trigger: HTMLButtonElement;
	let menuTop = $state(0);
	let menuLeft = $state(0);

	function toggleMenu() {
		if (!open) {
			const rect = trigger.getBoundingClientRect();
			menuTop = rect.bottom + 6 + 48 <= window.innerHeight ? rect.bottom + 6 : rect.top - 54;
			menuLeft = Math.max(8, Math.min(window.innerWidth - 136, rect.right - 128));
		}
		onToggle();
	}
</script>

<div class="song-share-control">
	<button
		bind:this={trigger}
		type="button"
		class={variant === 'bulk' ? 'bulk-action share-action' : 'icon-button share-action'}
		aria-label={title ? `${t($locale, 'share')}: ${title}` : t($locale, 'share')}
		title={t($locale, 'share')}
		aria-haspopup="menu"
		aria-expanded={open}
		onclick={toggleMenu}
	>
		<Icon name="share" size={variant === 'viewer' ? 20 : 18} />
		{#if variant === 'bulk'}<span class="bulk-action-label">{t($locale, 'share')}</span>{/if}
	</button>
	{#if open}<div
			class="song-share-menu"
			role="menu"
			aria-label={t($locale, 'share')}
			style:top={`${menuTop}px`}
			style:left={`${menuLeft}px`}
		>
			<button type="button" role="menuitem" onclick={onSelect}>ChordPro</button>
		</div>{/if}
</div>
