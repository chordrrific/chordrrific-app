<script lang="ts">
	import type { ChordDiagramShape } from '#lib/client/chord-diagram-types.js';
	import {
		chordListColumns,
		chordListEntries,
		chordListSizeValue,
		type ChordListEntry
	} from '#lib/client/chord-list.js';
	import ChordDiagram from './ChordDiagram.svelte';
	import ChordLabel from './ChordLabel.svelte';

	let {
		chords,
		shapes = [],
		size = 100,
		rows = 0,
		width,
		scrollGlow = true,
		extensionPosition = 'normal',
		onChordClick
	}: {
		chords: readonly { label: string; symbol: string }[];
		shapes?: readonly ChordDiagramShape[][];
		size?: number;
		rows?: number;
		width?: string;
		scrollGlow?: boolean;
		extensionPosition?: string;
		onChordClick?: (chord: { label: string; symbol: string }) => void;
	} = $props();

	let entries = $derived(chordListEntries(chords, shapes));
	let wrapperElement: HTMLDivElement | null = $state(null);
	let listElement: HTMLUListElement | null = $state(null);
	let probeElement: HTMLDivElement | null = $state(null);
	let columns = $state<number | null>(null);
	let scrollStart = $state(false);
	let scrollEnd = $state(false);

	function probeColumns(): number {
		const probe = probeElement;
		if (!probe) return 0;
		const tracks = getComputedStyle(probe).gridTemplateColumns;
		if (!tracks || tracks === 'none') return 0;
		return tracks.split(' ').filter(Boolean).length;
	}

	function evaluate() {
		if (scrollGlow) {
			const node = listElement;
			if (node) {
				const limit = node.scrollWidth - node.clientWidth;
				scrollStart = node.scrollLeft > 1;
				scrollEnd = node.scrollLeft < limit - 1;
			}
		} else {
			scrollStart = false;
			scrollEnd = false;
		}
		if (rows <= 0 || entries.length === 0) {
			columns = null;
			return;
		}
		const natural = probeColumns();
		if (natural < 1) return;
		columns = chordListColumns(entries.length, rows, natural);
	}

	$effect(() => {
		evaluate();
		const node = listElement;
		const wrapper = wrapperElement;
		if (!node || !wrapper) return;
		if (scrollGlow) node.addEventListener('scroll', evaluate, { passive: true });
		const resizeObserver = new ResizeObserver(evaluate);
		resizeObserver.observe(node);
		const mutationObserver = new MutationObserver(evaluate);
		mutationObserver.observe(wrapper, { childList: true, subtree: true, attributes: true });
		return () => {
			node.removeEventListener('scroll', evaluate);
			resizeObserver.disconnect();
			mutationObserver.disconnect();
		};
	});
</script>

{#snippet itemBody(entry: ChordListEntry)}
	<ChordDiagram shape={entry.shape} ariaLabel={entry.chord.label} />
	<span class="song-chord-caption">
		<ChordLabel label={entry.chord.label} {extensionPosition} />
	</span>
{/snippet}

{#if entries.length > 0}
	<div
		bind:this={wrapperElement}
		class="song-chord-scroll"
		class:scroll-start={scrollStart}
		class:scroll-end={scrollEnd}
		style:--chord-list-width={width}
		style:--chord-list-size={chordListSizeValue(size)}
		style:--chord-list-columns={columns ?? undefined}
	>
		{#if rows > 0}
			<div class="song-chord-probe" aria-hidden="true" bind:this={probeElement}><span></span></div>
		{/if}
		<ul
			bind:this={listElement}
			class="song-chord-list"
			class:limited={columns !== null}
			role="list"
		>
			{#each entries as entry, index (index)}
				<li class="song-chord-item">
					{#if onChordClick}
						<button
							type="button"
							class="song-chord-entry"
							onclick={() => onChordClick(entry.chord)}
						>
							{@render itemBody(entry)}
						</button>
					{:else}
						<div class="song-chord-entry">{@render itemBody(entry)}</div>
					{/if}
				</li>
			{/each}
		</ul>
	</div>
{/if}

<style>
	.song-chord-scroll {
		position: relative;
		contain: inline-size;
		width: max(100%, 100cqw);
		margin-block: 0 1rem;
		margin-inline: min(0px, calc(50% - 50cqw)) 0;
		max-width: var(--chord-list-width, none);
		--chord-scroll-glow: rgba(76, 210, 138, 0.85);
	}
	.song-chord-scroll.scroll-start {
		box-shadow: inset 20px 0 18px -12px var(--chord-scroll-glow);
	}
	.song-chord-scroll.scroll-end {
		box-shadow: inset -20px 0 18px -12px var(--chord-scroll-glow);
	}
	.song-chord-scroll.scroll-start.scroll-end {
		box-shadow:
			inset 20px 0 18px -12px var(--chord-scroll-glow),
			inset -20px 0 18px -12px var(--chord-scroll-glow);
	}
	.song-chord-probe {
		position: absolute;
		top: 0;
		left: 0;
		width: 100%;
		display: grid;
		gap: 0.75em 0.5em;
		grid-template-columns: repeat(auto-fill, var(--chord-list-size));
		visibility: hidden;
		pointer-events: none;
	}
	.song-chord-list {
		display: grid;
		gap: 0.75em 0.5em;
		margin: 0;
		padding: 0;
		list-style: none;
		overflow-x: auto;
		grid-template-columns: repeat(auto-fit, var(--chord-list-size));
		justify-content: center;
		justify-content: safe center;
	}
	.song-chord-list.limited {
		grid-template-columns: repeat(var(--chord-list-columns), var(--chord-list-size));
	}
	.song-chord-item {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.25em;
		min-width: 0;
	}
	.song-chord-entry {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.25em;
		min-width: 0;
		width: 100%;
		padding: 0;
		border: 0;
		background: none;
		font: inherit;
		color: inherit;
	}
	button.song-chord-entry {
		cursor: pointer;
	}
	.song-chord-entry :global(svg) {
		display: block;
		width: 100%;
		height: auto;
		max-width: var(--chord-list-size);
		stroke: var(--ink);
	}
	.song-chord-caption {
		font-size: 0.8em;
		text-align: center;
	}
</style>
