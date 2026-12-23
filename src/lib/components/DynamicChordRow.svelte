<script lang="ts">
	import { onMount } from 'svelte';
	import type * as ChordSheetLibrary from 'chordsheetjs';
	import { assistantChordRow } from '#lib/client/assistant-chord-row.js';
	import { locale } from '#lib/client/i18n.js';
	import type { Notation } from '#lib/core/viewer-preferences.js';
	import type { MinorChordDisplaySuffix } from '#lib/core/user-preferences.js';
	import ChordLabel from './ChordLabel.svelte';

	let {
		text,
		songContent = '',
		completeSongContent = false,
		notation,
		songKey = '',
		minorChordDisplaySuffix = 'm',
		extensionPosition = 'normal',
		onChordClick,
		onChordDrag
	} = $props<{
		text: string;
		songContent?: string;
		completeSongContent?: boolean;
		notation: Notation;
		songKey?: string;
		minorChordDisplaySuffix?: MinorChordDisplaySuffix;
		extensionPosition?: string;
		onChordClick: (chord: string) => void;
		onChordDrag?: (state: {
			chord: string;
			label: string;
			x: number;
			y: number;
			release: boolean;
		}) => void;
	}>();
	let pointer = $state<{
		id: number;
		chord: string;
		label: string;
		x: number;
		y: number;
		dragging: boolean;
	} | null>(null);
	let suppressClick = false;
	function pointerDown(event: PointerEvent, chord: string, label: string) {
		if (event.button !== 0 || !onChordDrag) return;
		pointer = {
			id: event.pointerId,
			chord,
			label,
			x: event.clientX,
			y: event.clientY,
			dragging: false
		};
		(event.currentTarget as HTMLButtonElement).setPointerCapture(event.pointerId);
	}
	function pointerMove(event: PointerEvent) {
		if (!pointer || pointer.id !== event.pointerId) return;
		if (!pointer.dragging && Math.hypot(event.clientX - pointer.x, event.clientY - pointer.y) > 6)
			pointer.dragging = true;
		if (pointer.dragging)
			onChordDrag?.({
				chord: pointer.chord,
				label: pointer.label,
				x: event.clientX,
				y: event.clientY,
				release: false
			});
	}
	function pointerUp(event: PointerEvent) {
		if (!pointer || pointer.id !== event.pointerId) return;
		if (pointer.dragging) {
			suppressClick = true;
			onChordDrag?.({
				chord: pointer.chord,
				label: pointer.label,
				x: event.clientX,
				y: event.clientY,
				release: true
			});
			setTimeout(() => (suppressClick = false), 0);
		}
		pointer = null;
	}
	function pointerCancel() {
		if (pointer?.dragging)
			onChordDrag?.({ chord: pointer.chord, label: pointer.label, x: -1, y: -1, release: false });
		pointer = null;
	}
	let library = $state.raw<typeof ChordSheetLibrary | null>(null);
	onMount(() => {
		void import('chordsheetjs').then((loaded) => (library = loaded));
	});
	let chords = $derived(
		library
			? assistantChordRow(
					text,
					songContent,
					notation,
					songKey,
					library,
					minorChordDisplaySuffix,
					completeSongContent
				)
			: []
	);
</script>

{#if chords.length > 0}
	<div
		class="dynamic-chord-row"
		data-tour="dynamic-chords"
		role="group"
		aria-label={$locale === 'es' ? 'Acordes de la canción' : 'Song chords'}
	>
		{#each chords as item (item.label)}
			<button
				type="button"
				class:dragging={pointer?.dragging && pointer.label === item.label}
				aria-label={$locale === 'es' ? `Insertar ${item.label}` : `Insert ${item.label}`}
				onpointerdown={(event) => pointerDown(event, item.chord, item.label)}
				onpointermove={pointerMove}
				onpointerup={pointerUp}
				onpointercancel={pointerCancel}
				oncontextmenu={(event) => event.preventDefault()}
				onclick={() => {
					if (!suppressClick) onChordClick(item.chord);
				}}
			>
				<ChordLabel label={item.label} {extensionPosition} />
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
		touch-action: pan-x;
		user-select: none;
		-webkit-touch-callout: none;
	}
	.dynamic-chord-row button.dragging {
		border-radius: 0.35rem;
		background: var(--soft);
		box-shadow: inset 0 0 0 2px var(--accent);
	}
</style>
