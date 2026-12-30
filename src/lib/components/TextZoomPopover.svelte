<script lang="ts">
	import { locale, t } from '#lib/client/i18n.js';
	import { zoomRange } from '#lib/client/zoom-preference.js';

	let { value, onChange, viewportTop } = $props<{
		value: number;
		onChange: (value: number) => void;
		viewportTop?: number;
	}>();
</script>

<div
	class="viewer-zoom-popover"
	role="group"
	aria-label={t($locale, 'zoom')}
	style={viewportTop === undefined
		? undefined
		: `position: fixed; right: 8px; top: ${viewportTop}px`}
>
	<input
		type="range"
		min={zoomRange.min}
		max={zoomRange.max}
		step={zoomRange.step}
		{value}
		aria-label={t($locale, 'zoom')}
		aria-valuetext={`${value}%`}
		oninput={(event) => onChange(Number(event.currentTarget.value))}
	/>
	<div class="viewer-zoom-footer">
		<output class="viewer-zoom-value">{value}%</output>
		<button class="viewer-zoom-reset" type="button" onclick={() => onChange(100)}>
			{t($locale, 'originalZoom')}
		</button>
	</div>
</div>
