<script lang="ts">
	import type { ChordDiagramShape, PianoChordShape } from '#lib/client/chord-diagram-types.js';

	let {
		shape,
		ariaLabel
	}: {
		shape: ChordDiagramShape;
		ariaLabel: string;
	} = $props();

	let stringIndexes = $derived(
		shape.kind === 'fretted' ? shape.frets.map((_, index) => index) : []
	);
	let stringCount = $derived(shape.kind === 'fretted' ? shape.frets.length : 0);
	let diagramWidth = $derived(60 + Math.max(0, stringCount - 1) * 24);
	let fretCount = $derived(
		shape.kind === 'fretted'
			? Math.max(4, ...shape.frets.map((fret) => (fret === null ? 0 : fret - shape.baseFret + 1)))
			: 4
	);
	let diagramHeight = $derived(62 + fretCount * 30);
	let pianoOctaves = $derived(
		shape.kind === 'piano' ? Math.max(2, Math.floor(Math.max(0, ...shape.notes) / 12) + 1) : 2
	);
	let pianoWhiteKeys = $derived(
		Array.from({ length: pianoOctaves * 7 }, (_, index) => ({
			pitch: [0, 2, 4, 5, 7, 9, 11][index % 7] + Math.floor(index / 7) * 12,
			index
		}))
	);
	let pianoBlackKeys = $derived(
		Array.from({ length: pianoOctaves }, (_, octave) =>
			[1, 3, 6, 8, 10].map((pitch, index) => ({
				pitch: pitch + octave * 12,
				previousWhiteIndex: [0, 1, 3, 4, 5][index] + octave * 7
			}))
		).flat()
	);

	function isBassKey(current: PianoChordShape, note: number): boolean {
		if (current.bassPitchClass === null) return false;
		const matches = current.notes.filter((candidate) => candidate % 12 === current.bassPitchClass);
		return note === (matches.length ? Math.min(...matches) : current.bassPitchClass);
	}
	function isPlayedKey(current: PianoChordShape, note: number): boolean {
		return current.notes.includes(note) || isBassKey(current, note);
	}
</script>

{#if shape.kind === 'fretted'}
	<svg viewBox={`0 0 ${diagramWidth} ${diagramHeight}`} role="img" aria-label={ariaLabel}>
		{#each stringIndexes as stringIndex (stringIndex)}
			<line
				x1={30 + stringIndex * 24}
				y1="48"
				x2={30 + stringIndex * 24}
				y2={48 + fretCount * 30}
				class="chord-diagram-string"
			/>
		{/each}
		{#each Array.from({ length: fretCount + 1 }, (_, index) => index) as fretLine (fretLine)}
			<line
				x1="30"
				y1={48 + fretLine * 30}
				x2={30 + (stringCount - 1) * 24}
				y2={48 + fretLine * 30}
				class={fretLine === 0 && shape.baseFret === 1
					? 'chord-diagram-fret chord-diagram-nut'
					: 'chord-diagram-fret'}
			/>
		{/each}
		{#if shape.baseFret > 1}
			<text x="3" y="68" class="chord-diagram-base">{shape.baseFret}fr</text>
		{/if}
		{#each shape.barres ?? [] as barre, index (index)}
			<rect
				x={30 + Math.min(barre.fromString, barre.toString) * 24 - 9}
				y={48 + (barre.fret - shape.baseFret + 0.5) * 30 - 9}
				width={Math.abs(barre.toString - barre.fromString) * 24 + 18}
				height="18"
				rx="9"
				class="chord-diagram-barre"
			/>
		{/each}
		{#each stringIndexes as stringIndex (stringIndex)}
			{@const fret = shape.frets[stringIndex]}
			{#if fret === null}
				<text x={30 + stringIndex * 24} y="34" class="chord-diagram-muted">×</text>
			{:else if fret === 0}
				<circle cx={30 + stringIndex * 24} cy="29" r="5" class="chord-diagram-open" />
			{:else}
				<circle
					cx={30 + stringIndex * 24}
					cy={48 + (fret - shape.baseFret + 0.5) * 30}
					r="9"
					class="chord-diagram-dot"
				/>
				{#if shape.fingers?.[stringIndex]}
					<text
						x={30 + stringIndex * 24}
						y={52 + (fret - shape.baseFret + 0.5) * 30}
						class="chord-diagram-finger"
					>
						{shape.fingers?.[stringIndex]}
					</text>
				{/if}
			{/if}
		{/each}
	</svg>
{:else}
	<svg
		class="piano"
		viewBox={`0 0 ${24 + pianoWhiteKeys.length * 30} 142`}
		role="img"
		aria-label={ariaLabel}
	>
		{#each pianoWhiteKeys as key (key.index)}
			<rect
				x={12 + key.index * 30}
				y="12"
				width="30"
				height="112"
				rx="3"
				class="chord-piano-white"
				class:played={isPlayedKey(shape, key.pitch)}
				class:bass={isBassKey(shape, key.pitch)}
			/>
		{/each}
		{#each pianoBlackKeys as key (key.pitch)}
			<rect
				x={34 + key.previousWhiteIndex * 30}
				y="12"
				width="16"
				height="70"
				rx="2"
				class="chord-piano-black"
				class:played={isPlayedKey(shape, key.pitch)}
				class:bass={isBassKey(shape, key.pitch)}
			/>
		{/each}
	</svg>
{/if}
