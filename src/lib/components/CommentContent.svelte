<script lang="ts">
	import type { PreviewCommentToken } from '#lib/client/song-preview.js';
	import { locale, t } from '#lib/client/i18n.js';
	import HighlightedText from './HighlightedText.svelte';

	let {
		parts,
		query = '',
		onChordClick
	} = $props<{
		parts: readonly PreviewCommentToken[];
		query?: string;
		onChordClick?: (label: string, symbol: string) => void;
	}>();
</script>

{#each parts as part, index (index)}
	{@const symbolChord = part.symbolChord}
	{#if part.kind === 'chord' && part.text && symbolChord && onChordClick}
		<button
			type="button"
			class="comment-chord comment-chord-button"
			aria-label={`${part.text}: ${t($locale, 'chordDiagram')}`}
			onclick={() => onChordClick?.(part.text, symbolChord)}
		>
			<HighlightedText text={part.text} {query} />
		</button>
	{:else if part.kind === 'chord'}
		<span class="comment-chord"><HighlightedText text={part.text} {query} /></span>
	{:else}<HighlightedText text={part.text} {query} />{/if}
{/each}
