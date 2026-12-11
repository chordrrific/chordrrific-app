<script lang="ts">
	import { onMount } from 'svelte';
	import type * as ChordSheetLibrary from 'chordsheetjs';
	import { assistantChordRow } from '#lib/client/assistant-chord-row.js';
	import { locale } from '#lib/client/i18n.js';
	import type { Notation } from '#lib/core/viewer-preferences.js';
	import type { MinorChordDisplaySuffix } from '#lib/core/user-preferences.js';

	let {
		text,
		songContent = '',
		notation,
		songKey = '',
		minorChordDisplaySuffix = 'm',
		onChordClick
	} = $props<{
		text: string;
		songContent?: string;
		notation: Notation;
		songKey?: string;
		minorChordDisplaySuffix?: MinorChordDisplaySuffix;
		onChordClick: (chord: string) => void;
	}>();
	let library = $state.raw<typeof ChordSheetLibrary | null>(null);
	onMount(() => {
		void import('chordsheetjs').then((loaded) => (library = loaded));
	});
	let chords = $derived(
		library
			? assistantChordRow(text, songContent, notation, songKey, library, minorChordDisplaySuffix)
			: []
	);
</script>

{#if chords.length > 0}
	<div
		class="dynamic-chord-row"
		role="group"
		aria-label={$locale === 'es' ? 'Acordes de la canción' : 'Song chords'}
	>
		{#each chords as item (item.label)}
			<button
				type="button"
				aria-label={$locale === 'es' ? `Insertar ${item.label}` : `Insert ${item.label}`}
				onclick={() => onChordClick(item.chord)}
			>
				{item.label}
			</button>
		{/each}
	</div>
{/if}

<style>
	.dynamic-chord-row {
		display: flex;
		align-items: center;
		gap: 0.6rem;
		min-width: 0;
		padding-bottom: 0.5rem;
		border-bottom: 1px solid var(--border);
		overflow-x: auto;
		white-space: nowrap;
	}
	.dynamic-chord-row button {
		flex: none;
		padding: 0.1rem 0.2rem;
		border: 0;
		background: none;
		color: var(--accent);
		font-size: 1.5rem;
		font-weight: 700;
		cursor: pointer;
	}
</style>
