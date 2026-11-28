<script lang="ts">
	import type { ChordDiagramShape, PianoChordShape } from '#lib/client/chord-diagram-types.js';
	import { locale, t } from '#lib/client/i18n.js';
	import Icon from './Icon.svelte';

	let {
		label,
		symbol,
		shapes,
		loading = false,
		onClose
	}: {
		label: string;
		symbol: string;
		shapes: readonly ChordDiagramShape[];
		loading?: boolean;
		onClose: () => void;
	} = $props();
	let position = $state(0);
	let pointerStart: { id: number; x: number; y: number } | null = null;
	let shape = $derived(shapes[position] ?? null);
	let stringIndexes = $derived(
		shape?.kind === 'fretted' ? shape.frets.map((_, index) => index) : []
	);
	let stringCount = $derived(shape?.kind === 'fretted' ? shape.frets.length : 0);
	let diagramWidth = $derived(60 + Math.max(0, stringCount - 1) * 24);
	let fretCount = $derived(
		shape?.kind === 'fretted'
			? Math.max(4, ...shape.frets.map((fret) => (fret === null ? 0 : fret - shape.baseFret + 1)))
			: 4
	);
	let diagramHeight = $derived(62 + fretCount * 30);
	let pianoOctaves = $derived(
		shape?.kind === 'piano' ? Math.max(2, Math.floor(Math.max(0, ...shape.notes) / 12) + 1) : 2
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

	function openDialog(node: HTMLDialogElement) {
		node.showModal();
		node.querySelector<HTMLButtonElement>('.chord-diagram-close')?.focus();
		return {
			destroy() {
				if (node.open) node.close();
			}
		};
	}
	function movePosition(delta: number) {
		if (shapes.length < 2) return;
		position = Math.max(0, Math.min(shapes.length - 1, position + delta));
	}
	function startSwipe(event: PointerEvent) {
		if (event.pointerType === 'mouse' && event.button !== 0) return;
		pointerStart = { id: event.pointerId, x: event.clientX, y: event.clientY };
		(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
	}
	function endSwipe(event: PointerEvent) {
		if (pointerStart?.id !== event.pointerId) return;
		const dx = event.clientX - pointerStart.x;
		const dy = event.clientY - pointerStart.y;
		pointerStart = null;
		if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.2) movePosition(dx < 0 ? 1 : -1);
	}
</script>

<dialog
	class="chord-diagram-dialog"
	use:openDialog
	aria-label={`${t($locale, 'chordDiagram')}: ${label}`}
	onclick={(event) => {
		if (event.target !== event.currentTarget) return;
		const bounds = event.currentTarget.getBoundingClientRect();
		if (
			event.clientX < bounds.left ||
			event.clientX > bounds.right ||
			event.clientY < bounds.top ||
			event.clientY > bounds.bottom
		)
			onClose();
	}}
	oncancel={(event) => {
		event.preventDefault();
		onClose();
	}}
	onkeydown={(event) => {
		event.stopPropagation();
		if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
			event.preventDefault();
			movePosition(event.key === 'ArrowRight' ? 1 : -1);
		}
	}}
>
	<div class="chord-diagram-header">
		<div>
			<strong>{label}</strong>
			{#if label !== symbol}<span>{symbol}</span>{/if}
		</div>
		<button
			type="button"
			class="icon-button chord-diagram-close"
			aria-label={t($locale, 'close')}
			onclick={onClose}
		>
			<Icon name="close" size={18} />
		</button>
	</div>
	{#if shape}
		<div
			class="chord-diagram-swipe"
			role="group"
			aria-label={`${t($locale, 'chordShape')} ${position + 1}/${shapes.length}`}
			onpointerdown={startSwipe}
			onpointerup={endSwipe}
			onpointercancel={() => (pointerStart = null)}
		>
			{#if shape.kind === 'fretted'}<svg
					viewBox={`0 0 ${diagramWidth} ${diagramHeight}`}
					role="img"
					aria-label={`${label}, ${t($locale, 'chordShape')} ${position + 1}/${shapes.length}`}
				>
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
				</svg>{:else}<svg
					class="piano"
					viewBox={`0 0 ${24 + pianoWhiteKeys.length * 30} 142`}
					role="img"
					aria-label={`${label}, ${t($locale, 'chordShape')} ${position + 1}/${shapes.length}`}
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
				</svg>{/if}
		</div>
		{#if shapes.length > 1}
			<div class="chord-diagram-pages" role="group" aria-label={t($locale, 'chordShapes')}>
				{#each shapes.keys() as index (index)}
					<button
						type="button"
						class:active={position === index}
						aria-label={`${t($locale, 'chordShape')} ${index + 1}/${shapes.length}`}
						aria-current={position === index ? 'true' : undefined}
						onclick={() => (position = index)}
					></button>
				{/each}
			</div>
		{/if}
	{:else if loading}
		<p class="chord-diagram-empty">{t($locale, 'loading')}</p>
	{:else}
		<p class="chord-diagram-empty">{t($locale, 'chordDiagramUnavailable')}</p>
	{/if}
</dialog>
