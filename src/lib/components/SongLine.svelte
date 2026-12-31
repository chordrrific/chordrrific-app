<script lang="ts">
	import type { PreviewLine, PreviewSegment } from '#lib/client/song-preview.js';
	import { highlightSegmentedText } from '#lib/client/search-highlight.js';
	import { groupLineSegments } from '#lib/client/song-line-groups.js';
	import { locale, t } from '#lib/client/i18n.js';
	import HighlightedText from './HighlightedText.svelte';
	import CommentContent from './CommentContent.svelte';
	import ChordLabel from './ChordLabel.svelte';

	let {
		line,
		extensionPosition = 'normal',
		query = '',
		layoutStyle,
		onChordClick
	} = $props<{
		line: PreviewLine;
		extensionPosition?: string;
		query?: string;
		layoutStyle?: string;
		onChordClick?: (label: string, symbol: string) => void;
	}>();
	let layout = $derived.by(() => {
		const groups = groupLineSegments(line.segments);
		const parts = highlightSegmentedText(
			groups.flat().map((segment: PreviewSegment) => segment.lyrics),
			query
		);
		const offsets: number[] = [];
		let offset = 0;
		for (const group of groups) {
			offsets.push(offset);
			offset += group.length;
		}
		return { groups, parts, offsets };
	});
</script>

{#snippet segmentColumn(segment: PreviewSegment, pieceIndex: number)}
	<div class="column">
		{#if segment.chord}
			{#if segment.symbolChord && onChordClick}
				{@const symbolChord = segment.symbolChord}
				<button
					type="button"
					class="chord chord-button"
					aria-label={`${segment.chord}: ${t($locale, 'chordDiagram')}`}
					onclick={() => onChordClick?.(segment.chord, symbolChord)}
				>
					<ChordLabel label={segment.chord} {extensionPosition} />
				</button>
			{:else}<div class="chord"><ChordLabel label={segment.chord} {extensionPosition} /></div>{/if}
		{:else if segment.annotation}<div class="chord chord-annotation">
				{segment.annotation}
			</div>{/if}
		<div class="lyrics"><HighlightedText parts={layout.parts[pieceIndex]} /></div>
	</div>
{/snippet}

<div
	class="row"
	style={layoutStyle}
	class:has-chords={line.hasChords}
	class:comment={line.commentStyle !== undefined}
	class:italic={line.commentStyle === 'italic'}
	class:box={line.commentStyle === 'box'}
>
	{#if line.commentParts}
		<span class="comment-content">
			<CommentContent parts={line.commentParts} {query} {onChordClick} {extensionPosition} />
		</span>
	{:else}{#each layout.groups as group, groupIndex (groupIndex)}
			{#if group.length === 1}
				{@render segmentColumn(group[0], layout.offsets[groupIndex])}
			{:else}
				<div class="column-group">
					{#each group as segment, segmentIndex (segmentIndex)}
						{@render segmentColumn(segment, layout.offsets[groupIndex] + segmentIndex)}
					{/each}
				</div>
			{/if}
		{/each}{/if}
</div>
