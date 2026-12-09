<script lang="ts">
	import { locale, t } from '#lib/client/i18n.js';
	import Icon from './Icon.svelte';
	type Area = 'existing' | 'selected';
	let {
		existing,
		selected,
		newValue,
		onNewValueChange,
		onExistingSelect,
		onSelectedSelect,
		onNewKeydown,
		onAdd,
		onDragStart,
		onDragEnd,
		onDragOver,
		onDrop,
		dropTarget = null,
		singularSelected = false,
		panelId,
		labelledBy
	} = $props<{
		existing: string[];
		selected: { name: string; partial?: boolean }[];
		newValue: string;
		onNewValueChange: (value: string) => void;
		onExistingSelect: (name: string) => void;
		onSelectedSelect: (name: string) => void;
		onNewKeydown?: (event: KeyboardEvent) => void;
		onAdd?: () => void;
		onDragStart?: (event: DragEvent, name: string, area: Area) => void;
		onDragEnd?: () => void;
		onDragOver?: (event: DragEvent, area: Area) => void;
		onDrop?: (event: DragEvent, area: Area) => void;
		dropTarget?: Area | null;
		singularSelected?: boolean;
		panelId?: string;
		labelledBy?: string;
	}>();
	let selectedHeading = $derived(
		singularSelected ? t($locale, 'selectedMembership') : t($locale, 'selectedMemberships')
	);
</script>

<div
	id={panelId}
	class="membership-columns"
	role={labelledBy ? 'tabpanel' : 'group'}
	aria-labelledby={labelledBy}
	aria-label={labelledBy ? undefined : t($locale, 'tags')}
>
	<div class="membership-column">
		<h3>{t($locale, 'existingMemberships')}</h3>
		<ul
			class="membership-list"
			class:drop-target={dropTarget === 'existing'}
			aria-label={t($locale, 'existingMemberships')}
			ondragover={(event) => onDragOver?.(event, 'existing')}
			ondrop={(event) => onDrop?.(event, 'existing')}
		>
			{#each existing as name (name.toLocaleLowerCase())}
				<li>
					<button
						type="button"
						class="membership-item tag-chip"
						title={name}
						aria-label={`${selectedHeading}: ${name}`}
						draggable={Boolean(onDragStart)}
						onclick={() => onExistingSelect(name)}
						ondragstart={(event) => onDragStart?.(event, name, 'existing')}
						ondragend={() => onDragEnd?.()}
					>
						{name}
					</button>
				</li>
			{/each}
		</ul>
	</div>
	<div class="membership-column">
		<h3>{selectedHeading}</h3>
		<ul
			class="membership-list"
			class:drop-target={dropTarget === 'selected'}
			aria-label={selectedHeading}
			ondragover={(event) => onDragOver?.(event, 'selected')}
			ondrop={(event) => onDrop?.(event, 'selected')}
		>
			{#each selected as entry (entry.name.toLocaleLowerCase())}
				<li>
					<button
						type="button"
						class="membership-item tag-chip"
						class:partial={entry.partial}
						title={entry.name}
						aria-label={`${t($locale, 'remove')} ${entry.name}`}
						draggable={Boolean(onDragStart)}
						onclick={() => onSelectedSelect(entry.name)}
						ondragstart={(event) => onDragStart?.(event, entry.name, 'selected')}
						ondragend={() => onDragEnd?.()}
					>
						{entry.name}
					</button>
				</li>
			{/each}
		</ul>
		<div class="membership-new-row">
			<input
				class="membership-new-input"
				type="text"
				value={newValue}
				title={t($locale, 'newMembership')}
				aria-label={t($locale, 'newMembership')}
				placeholder={t($locale, 'newMembership')}
				oninput={(event) => onNewValueChange(event.currentTarget.value)}
				onkeydown={(event) => {
					if (onAdd && event.key === 'Enter' && !event.ctrlKey && !event.metaKey) {
						event.preventDefault();
						onAdd();
					} else onNewKeydown?.(event);
				}}
			/>
			{#if onAdd}<button
					type="button"
					class="primary membership-new-add"
					disabled={!newValue.trim()}
					aria-label={t($locale, 'create')}
					onclick={onAdd}
				>
					<Icon name="plus" size={18} />
				</button>{/if}
		</div>
	</div>
</div>

<style>
	.membership-columns {
		min-height: 12rem;
	}
	.membership-list {
		min-height: 6rem;
	}
	.membership-new-row {
		display: flex;
		align-items: center;
		gap: 0.35rem;
		min-width: 0;
	}
	.membership-new-row input {
		min-width: 0;
		flex: 1;
	}
	.membership-new-add {
		flex: none;
		width: 2.6rem;
		height: 2.6rem;
		padding: 0;
		display: grid;
		place-items: center;
	}
	@media (max-width: 540px) {
		.membership-columns {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
</style>
