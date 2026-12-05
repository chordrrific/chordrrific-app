<script lang="ts">
	import type { PreviewLine, PreviewSegment } from '#lib/client/song-preview.js';
	import { highlightSegmentedText } from '#lib/client/search-highlight.js';
	import { locale, t } from '#lib/client/i18n.js';
	import HighlightedText from './HighlightedText.svelte';

	let {
		line,
		query = '',
		onChordClick
	} = $props<{
		line: PreviewLine;
		query?: string;
		onChordClick?: (label: string, symbol: string) => void;
	}>();
	let lyricsParts = $derived(
		highlightSegmentedText(
			line.segments.map((segment: PreviewSegment) => segment.lyrics),
			query
		)
	);
</script>

<div
	class="row"
	class:has-chords={line.hasChords}
	class:comment={line.commentStyle !== undefined}
	class:italic={line.commentStyle === 'italic'}
	class:box={line.commentStyle === 'box'}
>
	{#each line.segments as segment, segmentIndex (segmentIndex)}
		{@const symbolChord = segment.symbolChord}
		<div class="column">
			{#if segment.chord}
				{#if symbolChord && onChordClick}
					<button
						type="button"
						class="chord chord-button"
						aria-label={`${segment.chord}: ${t($locale, 'chordDiagram')}`}
						onclick={() => onChordClick?.(segment.chord, symbolChord)}
					>
						{segment.chord}
					</button>
				{:else}<div class="chord">{segment.chord}</div>{/if}
			{/if}
			<div class="lyrics"><HighlightedText parts={lyricsParts[segmentIndex]} /></div>
		</div>
	{/each}
</div>
