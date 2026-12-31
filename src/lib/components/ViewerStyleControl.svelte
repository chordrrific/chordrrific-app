<script lang="ts">
	import { locale, t } from '#lib/client/i18n.js';
	import type { BlockSpacing, ViewerTextStyle, ViewerTheme } from '#lib/core/viewer-styles.js';
	import StyleColorPicker from './StyleColorPicker.svelte';
	import BlockBorderControl from './BlockBorderControl.svelte';
	let {
		label,
		value,
		theme,
		editableColors,
		previewBackground,
		colorsOnly = false,
		layout = false,
		onRequestCustom,
		onChange
	} = $props<{
		label: string;
		value: ViewerTextStyle;
		theme: ViewerTheme;
		editableColors: boolean;
		previewBackground?: string;
		colorsOnly?: boolean;
		layout?: boolean;
		onRequestCustom: () => void;
		onChange: (value: ViewerTextStyle) => void;
	}>();
	function update(patch: Partial<ViewerTextStyle>) {
		onChange({ ...value, ...patch });
	}
</script>

<fieldset class="viewer-style-control">
	<legend>{label}</legend>
	<div class="style-fields">
		<StyleColorPicker
			label={t($locale, colorsOnly ? 'styleEditorForeground' : 'styleColor')}
			value={value.color}
			disabled={!editableColors}
			{onRequestCustom}
			onChange={(color) => update({ color })}
		/>
		{#if !colorsOnly}<label>
				{t($locale, 'styleSize')}
				<input
					type="number"
					min="50"
					max="300"
					step="1"
					value={value.size}
					oninput={(event) => update({ size: Number(event.currentTarget.value) })}
				/>%
			</label>
			<label>
				{t($locale, 'styleWeight')}
				<select
					value={String(value.weight)}
					onchange={(event) => update({ weight: Number(event.currentTarget.value) })}
				>
					<option value="400">400</option><option value="500">500</option><option value="600">
						600
					</option><option value="700">700</option><option value="800">800</option><option
						value="900"
					>
						900
					</option>
				</select>
			</label>
			<label class="style-check">
				<input
					type="checkbox"
					checked={value.italic}
					onchange={(event) => update({ italic: event.currentTarget.checked })}
				/>
				{t($locale, 'styleItalic')}
			</label>
			<label class="style-check">
				<input
					type="checkbox"
					checked={Boolean(value.background)}
					disabled={!editableColors}
					onchange={(event) =>
						update({
							background: event.currentTarget.checked
								? theme === 'dark'
									? '#263a30'
									: '#e8ece9'
								: ''
						})}
				/>
				{t($locale, 'styleBackground')}
			</label>{/if}
		{#if value.background}<StyleColorPicker
				label={t($locale, 'styleBackground')}
				value={value.background}
				disabled={!editableColors}
				{onRequestCustom}
				onChange={(background) => update({ background })}
			/>{/if}
		{#if layout}
			<label>
				{t($locale, 'styleSpacing')}
				<select
					value={value.spacing ?? 'normal'}
					onchange={(event) => update({ spacing: event.currentTarget.value as BlockSpacing })}
				>
					<option value="normal">{t($locale, 'spacingNormal')}</option>
					<option value="large">{t($locale, 'spacingLarge')}</option>
					<option value="very-large">{t($locale, 'spacingVeryLarge')}</option>
					<option value="extra-large">{t($locale, 'spacingExtraLarge')}</option>
				</select>
			</label>
		{/if}
	</div>
	{#if layout && value.borders}
		<BlockBorderControl value={value.borders} onChange={(borders) => update({ borders })} />
	{/if}
	<div
		class="style-example"
		style={`color:${value.color};background:${value.background || previewBackground || (theme === 'dark' ? '#1d2926' : '#ffffff')};font-size:${value.size}%;font-weight:${value.weight};font-style:${value.italic ? 'italic' : 'normal'}`}
	>
		{label}
	</div>
</fieldset>

<style>
	.viewer-style-control {
		min-width: 0;
		margin: 0;
		padding: 0.75rem;
		border: 1px solid var(--border);
		border-radius: 0.5rem;
	}
	legend {
		padding: 0 0.25rem;
		font-weight: 700;
	}
	.style-fields {
		display: flex;
		flex-wrap: wrap;
		align-items: end;
		gap: 0.5rem 1rem;
	}
	.style-fields label {
		display: flex;
		align-items: center;
		gap: 0.3rem;
		font-size: 0.85rem;
		font-weight: 500;
	}
	.style-fields input[type='number'] {
		width: 4.5rem;
	}
	.style-fields input[type='checkbox'] {
		width: auto;
		margin: 0;
	}
	.style-fields select {
		width: auto;
	}
	.style-example {
		width: fit-content;
		max-width: 100%;
		margin-top: 0.7rem;
		padding: 0.15rem 0.35rem;
		overflow-wrap: anywhere;
	}
</style>
