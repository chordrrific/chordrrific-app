<script lang="ts">
	import { locale, t } from '#lib/client/i18n.js';
	import {
		blockBorderSides,
		nextBlockBorderStyle,
		type BlockBorders,
		type BlockBorderSide,
		type BlockBorderStyle
	} from '#lib/core/viewer-styles.js';

	let { value, onChange } = $props<{
		value: BlockBorders;
		onChange: (value: BlockBorders) => void;
	}>();

	const sideLabels = {
		top: 'borderTop',
		right: 'borderRight',
		bottom: 'borderBottom',
		left: 'borderLeft'
	} as const;
	const stateLabels = {
		off: 'borderOff',
		thin: 'borderThin',
		medium: 'borderMedium',
		thick: 'borderThick',
		double: 'borderDouble'
	} as const;

	function width(style: BlockBorderStyle): string {
		return style === 'off' ? '0px' : style === 'thin' ? '1px' : style === 'medium' ? '2px' : '3px';
	}
	function lineStyle(style: BlockBorderStyle): string {
		return style === 'off' ? 'none' : style === 'double' ? 'double' : 'solid';
	}
	function update(side: BlockBorderSide): void {
		onChange({ ...value, [side]: nextBlockBorderStyle(value[side]) });
	}
	function accessibleLabel(side: BlockBorderSide): string {
		const state: BlockBorderStyle = value[side];
		return `${t($locale, sideLabels[side])}: ${t($locale, stateLabels[state])}`;
	}
</script>

<div class="border-control">
	<div class="border-control-box">
		<span>{t($locale, 'styleBorders')}</span>
		{#each blockBorderSides as side (side)}
			<button
				type="button"
				class={`border-side ${side}`}
				data-border-side={side}
				aria-label={accessibleLabel(side)}
				style={`border-${side}-width:${width(value[side])};border-${side}-style:${lineStyle(value[side])}`}
				onclick={() => update(side)}
			></button>
		{/each}
	</div>
</div>

<style>
	.border-control {
		padding: 0.3rem;
	}
	.border-control-box {
		position: relative;
		display: grid;
		place-items: center;
		width: 9rem;
		height: 5rem;
		color: var(--ink);
		background: var(--surface);
		outline: 1px dashed var(--border);
	}
	.border-control-box span {
		pointer-events: none;
		font-size: 0.85rem;
	}
	.border-side {
		position: absolute;
		z-index: 1;
		padding: 0;
		border: 0;
		border-color: var(--accent);
		background: transparent;
		cursor: pointer;
	}
	.border-side:hover,
	.border-side:focus-visible {
		background: var(--soft);
		outline: 2px solid var(--accent);
		outline-offset: 1px;
	}
	.border-side.top,
	.border-side.bottom {
		left: 0;
		width: 100%;
		height: 1.5rem;
	}
	.border-side.top {
		top: 0;
	}
	.border-side.bottom {
		bottom: 0;
	}
	.border-side.left,
	.border-side.right {
		top: 0;
		width: 1.5rem;
		height: 100%;
	}
	.border-side.left {
		left: 0;
	}
	.border-side.right {
		right: 0;
	}
</style>
