<script lang="ts">
	import AppDialog from './AppDialog.svelte';
	import TagMembershipSelector from './TagMembershipSelector.svelte';
	import { locale, t } from '#lib/client/i18n.js';
	let { options, selected, onSelect, onClear, onClose } = $props<{
		options: string[];
		selected: string;
		onSelect: (label: string) => void;
		onClear: () => void;
		onClose: () => void;
	}>();
	function initialOptions() {
		return [...options];
	}
	let available = $state(initialOptions());
	let draft = $state('');
	function addLabel() {
		const name = draft.trim();
		if (!name) return;
		onSelect(
			available.find((option: string) => option.toLocaleLowerCase() === name.toLocaleLowerCase()) ??
				name
		);
	}
</script>

<AppDialog
	title={t($locale, 'assistantBlockLabel')}
	{onClose}
	onConfirm={addLabel}
	contentScroll={false}
	fixedHeight
>
	<TagMembershipSelector
		existing={available.filter(
			(option: string) => option.toLocaleLowerCase() !== selected.toLocaleLowerCase()
		)}
		selected={selected ? [{ name: selected }] : []}
		newValue={draft}
		onNewValueChange={(value) => (draft = value)}
		onExistingSelect={onSelect}
		onSelectedSelect={onClear}
		onAdd={addLabel}
		singularSelected
	/>
</AppDialog>
