<script lang="ts">
	import { tick } from 'svelte';
	import PreferenceSelect from './PreferenceSelect.svelte';
	import Icon from './Icon.svelte';
	import { locale } from '#lib/client/i18n.js';
	import { chordExtensionLabel } from '#lib/core/chord-extensions.js';

	let { id, title, value, options, onChange } = $props<{
		id: 'major' | 'minor';
		title: string;
		value: string[];
		options: readonly string[];
		onChange: (value: string[]) => void;
	}>();
	let expanded = $state(true);
	let openIndex = $state<number | null>(null);
	let nextOption = $derived(options.find((option: string) => !value.includes(option)));
	function selectId(index: number) {
		return `chord-extension-${id}-${index}`;
	}
	function displaySuffix(suffix: string) {
		return chordExtensionLabel(suffix, id === 'minor');
	}
	async function add() {
		if (!nextOption || value.length >= 6) return;
		const index = value.length;
		onChange([...value, nextOption]);
		expanded = true;
		await tick();
		document.getElementById(`${selectId(index)}-trigger`)?.click();
	}
	function remove(index: number) {
		openIndex = null;
		onChange(value.filter((_: string, position: number) => position !== index));
	}
</script>

<section class="template-section chord-extension-section">
	<div class="template-section-header">
		<button
			type="button"
			class="template-section-toggle"
			aria-expanded={expanded}
			aria-controls={`${id}-chord-extensions-panel`}
			onclick={() => {
				expanded = !expanded;
				if (!expanded) openIndex = null;
			}}
		>
			<Icon name="chevron" size={18} />{title}
		</button>
		<button
			type="button"
			class="primary new-song-button"
			disabled={!nextOption || value.length >= 6}
			aria-label={$locale === 'es' ? `Añadir extensión ${title}` : `Add ${title} extension`}
			title={$locale === 'es' ? 'Añadir extensión' : 'Add extension'}
			onclick={add}
		>
			<Icon name="plus" size={20} />
		</button>
	</div>
	<div id={`${id}-chord-extensions-panel`} hidden={!expanded}>
		{#each value as suffix, index (suffix)}
			<div class="template-row extension-row">
				<span class="extension-number" aria-hidden="true">{index + 1}</span>
				<PreferenceSelect
					id={selectId(index)}
					label={`${title} ${index + 1}`}
					labelVisible={false}
					value={suffix}
					options={options
						.filter((option: string) => option === suffix || !value.includes(option))
						.map((option: string) => ({ value: option, label: displaySuffix(option) }))}
					open={openIndex === index}
					onOpenChange={(open) => (openIndex = open ? index : null)}
					onChange={(next) =>
						onChange(
							value.map((item: string, position: number) => (position === index ? next : item))
						)}
				/>
				<button
					type="button"
					class="icon-button danger"
					aria-label={$locale === 'es'
						? `Quitar ${displaySuffix(suffix)}`
						: `Remove ${displaySuffix(suffix)}`}
					title={$locale === 'es' ? 'Eliminar' : 'Delete'}
					onclick={() => remove(index)}
				>
					<Icon name="trash" size={20} />
				</button>
			</div>
		{/each}
	</div>
</section>

<style>
	.chord-extension-section {
		min-width: 0;
	}
	.chord-extension-section + .chord-extension-section {
		margin-top: 0;
	}
	.extension-row {
		min-width: 0;
	}
	.extension-number {
		flex: none;
		width: 1.4rem;
		text-align: center;
		color: var(--muted);
		font-weight: 600;
	}
	.extension-row :global(.preference-select) {
		flex: 1;
		min-width: 0;
		max-width: none;
	}
	.extension-row :global(.preference-select-trigger) {
		min-height: 2.25rem;
	}
</style>
