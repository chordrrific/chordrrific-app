<script lang="ts">
	import { locale } from '#lib/client/i18n.js';
	import { parseSongKey } from '#lib/client/viewer-music.js';
	import { radialChordName } from '#lib/client/radial-chord.js';
	import {
		defaultMajorChordExtensions,
		defaultMinorChordExtensions
	} from '#lib/core/chord-extensions.js';
	import type { Notation } from '#lib/core/viewer-preferences.js';
	import type { ChordPickerOrder } from '#lib/core/user-preferences.js';
	let {
		notation,
		songKey = '',
		majorExtensions = defaultMajorChordExtensions,
		minorExtensions = defaultMinorChordExtensions,
		order = 'accidentals-first',
		onSelect,
		onCancel
	} = $props<{
		notation: Notation;
		songKey?: string;
		majorExtensions?: string[];
		minorExtensions?: string[];
		order?: ChordPickerOrder;
		onSelect: (chord: string) => void;
		onCancel: () => void;
	}>();
	const notes = [
		{ symbol: 'C', solfege: 'Do' },
		{ symbol: 'D', solfege: 'Re' },
		{ symbol: 'E', solfege: 'Mi' },
		{ symbol: 'F', solfege: 'Fa' },
		{ symbol: 'G', solfege: 'Sol' },
		{ symbol: 'A', solfege: 'La' },
		{ symbol: 'B', solfege: 'Si' }
	];
	const notePitch = [0, 2, 4, 5, 7, 9, 11];
	const majorSteps = [0, 2, 4, 5, 7, 9, 11];
	const minorSteps = [0, 2, 3, 5, 7, 8, 10];
	const roman = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
	let note = $state<number | null>(null);
	let accidental = $state<'b' | '' | '#'>('');
	let minor = $state(false);
	let suffix = $state<string | null>(null);
	let stage = $state(0);
	let dragging = $state(false);
	let pointerId = -1;
	// An opening pointerup can produce a click on the newly shown backdrop.
	let backdropPointerId: number | null = null;
	let svg: SVGSVGElement;
	let noteCenter = $derived(note === null ? -90 : -90 + (note * 360) / 7);
	let accidentalOffset = $derived(accidental === 'b' ? -60 : accidental === '#' ? 60 : 0);
	let qualityOffset = $derived(minor ? -45 : 45);
	let secondKind: 'accidental' | 'quality' = $derived(
		order === 'accidentals-first' ? 'accidental' : 'quality'
	);
	let thirdKind: 'accidental' | 'quality' = $derived(
		order === 'accidentals-first' ? 'quality' : 'accidental'
	);
	let thirdCenter = $derived(
		noteCenter + (secondKind === 'accidental' ? accidentalOffset : qualityOffset)
	);
	let extensionCenter = $derived(noteCenter + accidentalOffset + qualityOffset);
	let extensions = $derived(minor ? minorExtensions : majorExtensions);
	function ringOptions(kind: 'accidental' | 'quality') {
		return kind === 'accidental' ? ['b', '', '#'] : ['m', ''];
	}
	function ringLabel(kind: 'accidental' | 'quality', option: string, ring: 2 | 3) {
		if (note === null) return '';
		const alteration = kind === 'accidental' ? option : ring === 3 ? accidental : '';
		const qualifier = kind === 'quality' ? option : ring === 3 && minor ? 'm' : '';
		return `${root(note)}${alteration}${qualifier}`;
	}
	function ringSelected(kind: 'accidental' | 'quality', option: string) {
		return kind === 'accidental' ? accidental === option : (minor ? 'm' : '') === option;
	}
	function chooseRing(kind: 'accidental' | 'quality', angle: number, center: number, ring: 2 | 3) {
		const delta = angularDistance(angle, center);
		if (Math.abs(delta) > 90) return;
		if (kind === 'accidental') {
			const next = delta < -30 ? 'b' : delta > 30 ? '#' : '';
			if (next !== accidental && ring === 2) minor = false;
			accidental = next;
		} else {
			const next = delta < 0;
			if (next !== minor && ring === 2) accidental = '';
			minor = next;
		}
		suffix = null;
		stage = ring;
	}
	function degreeLabel(index: number) {
		const key = parseSongKey(songKey);
		if (!key) return notes[index].symbol;
		const delta = (notePitch[index] - key.pitchClass + 12) % 12;
		const steps = key.minor ? minorSteps : majorSteps;
		let degree = 0,
			distance = 12;
		for (let i = 0; i < 7; i++) {
			const offset = ((delta - steps[i] + 18) % 12) - 6;
			if (Math.abs(offset) < Math.abs(distance)) {
				degree = i;
				distance = offset;
			}
		}
		const prefix = notation === 'number' ? String(degree + 1) : roman[degree];
		return `${prefix}${distance === 1 ? '♯' : distance === -1 ? '♭' : ''}·${notes[index].symbol}`;
	}
	function noteLabel(index: number) {
		if (notation === 'symbol') return notes[index].symbol;
		if (notation === 'special-solfege') return notes[index].solfege.toUpperCase();
		if (notation === 'number' || notation === 'roman') return degreeLabel(index);
		return notes[index].solfege;
	}
	function root(index: number) {
		return notation === 'symbol' || notation === 'number' || notation === 'roman'
			? notes[index].symbol
			: notes[index].solfege;
	}
	function polar(radius: number, degrees: number) {
		const radians = (degrees * Math.PI) / 180;
		return { x: 180 + radius * Math.cos(radians), y: 180 + radius * Math.sin(radians) };
	}
	function sectorPath(inner: number, outer: number, start: number, end: number) {
		const a = polar(outer, start),
			b = polar(outer, end),
			c = polar(inner, end),
			d = polar(inner, start);
		return `M ${a.x} ${a.y} A ${outer} ${outer} 0 ${end - start > 180 ? 1 : 0} 1 ${b.x} ${b.y} L ${c.x} ${c.y} A ${inner} ${inner} 0 ${end - start > 180 ? 1 : 0} 0 ${d.x} ${d.y} Z`;
	}
	function angularDistance(angle: number, center: number) {
		return ((angle - center + 540) % 360) - 180;
	}
	function hit(event: PointerEvent) {
		const rect = svg.getBoundingClientRect();
		const x = ((event.clientX - rect.left) * 360) / rect.width - 180;
		const y = ((event.clientY - rect.top) * 360) / rect.height - 180;
		return { radius: Math.hypot(x, y), angle: (Math.atan2(y, x) * 180) / Math.PI };
	}
	function updateFromPointer(event: PointerEvent) {
		const { radius, angle } = hit(event);
		if (radius <= 30) return;
		if (radius < 79) {
			const index = Math.round((((angle + 90 + 360) % 360) * 7) / 360) % 7;
			if (note !== index) {
				note = index;
				accidental = '';
				minor = false;
				suffix = null;
			}
			stage = 1;
			return;
		}
		if (note === null) return;
		if (radius < 110) {
			chooseRing(secondKind, angle, noteCenter, 2);
			return;
		}
		if (radius < 140) {
			chooseRing(thirdKind, angle, thirdCenter, 3);
			return;
		}
		if (stage < 3 || !extensions.length) return;
		const delta = angularDistance(angle, extensionCenter);
		if (Math.abs(delta) <= 90) {
			const index = Math.min(
				extensions.length - 1,
				Math.floor(((delta + 90) * extensions.length) / 180)
			);
			suffix = extensions[index];
			stage = 4;
		}
	}
	function accept() {
		if (note === null) {
			onCancel();
			return;
		}
		onSelect(radialChordName(root(note), accidental, minor, suffix, stage, order));
	}
	function down(event: PointerEvent) {
		if (event.button !== 0) return;
		event.preventDefault();
		dragging = true;
		pointerId = event.pointerId;
		svg.setPointerCapture(event.pointerId);
		updateFromPointer(event);
	}
	function move(event: PointerEvent) {
		if (dragging && event.pointerId === pointerId) {
			event.preventDefault();
			updateFromPointer(event);
		}
	}
	function up(event: PointerEvent) {
		if (!dragging || event.pointerId !== pointerId) return;
		event.preventDefault();
		dragging = false;
		if (svg.hasPointerCapture(event.pointerId)) svg.releasePointerCapture(event.pointerId);
		if (hit(event).radius <= 30) onCancel();
		else {
			updateFromPointer(event);
			accept();
		}
	}
	function openDialog(node: HTMLDialogElement) {
		node.showModal();
		return {
			destroy() {
				if (node.open) node.close();
			}
		};
	}
</script>

<dialog
	class="radial-backdrop"
	data-dialog-layer
	use:openDialog
	aria-label={$locale === 'es' ? 'Seleccionar acorde' : 'Choose chord'}
	oncancel={(event) => {
		event.preventDefault();
		onCancel();
	}}
	onpointerdown={(event) => {
		backdropPointerId = event.target === event.currentTarget ? event.pointerId : null;
	}}
	onpointerup={(event) => {
		if (event.target !== event.currentTarget) backdropPointerId = null;
	}}
	onclick={(event) => {
		if (event.target === event.currentTarget && backdropPointerId !== null) onCancel();
		backdropPointerId = null;
	}}
	onpointercancel={() => (backdropPointerId = null)}
>
	<svg
		bind:this={svg}
		class="radial-picker"
		viewBox="0 0 360 360"
		role="button"
		tabindex="0"
		aria-label={$locale === 'es'
			? 'Mantén pulsado y desliza para formar un acorde'
			: 'Press and slide to build a chord'}
		onpointerdown={down}
		onpointermove={move}
		onpointerup={up}
		onpointercancel={() => {
			dragging = false;
			onCancel();
		}}
		oncontextmenu={(event) => event.preventDefault()}
		onkeydown={(event) => {
			if (event.key === 'Escape') {
				event.preventDefault();
				event.stopPropagation();
				onCancel();
			} else if (event.key === 'Enter') {
				event.preventDefault();
				accept();
			} else if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
				event.preventDefault();
				note = ((note ?? 0) + (event.key === 'ArrowRight' ? 1 : 6)) % 7;
				stage = 1;
			}
		}}
	>
		<circle class="picker-background" cx="180" cy="180" r="178" />
		{#each notes as item, index (item.symbol)}
			<g class:selected={note === index} class="sector">
				<path
					d={sectorPath(
						30,
						79,
						-90 + (index * 360) / 7 - 180 / 7,
						-90 + (index * 360) / 7 + 180 / 7
					)}
				/>
				<text x={polar(56, -90 + (index * 360) / 7).x} y={polar(56, -90 + (index * 360) / 7).y}>
					{noteLabel(index)}
				</text>
			</g>
		{/each}
		{#if note !== null}
			{#each ringOptions(secondKind) as option, index (index)}
				<g class:selected={stage >= 2 && ringSelected(secondKind, option)} class="sector">
					<path
						d={sectorPath(
							79,
							110,
							noteCenter - 90 + (index * 180) / ringOptions(secondKind).length,
							noteCenter - 90 + ((index + 1) * 180) / ringOptions(secondKind).length
						)}
					/>
					<text
						x={polar(94, noteCenter - 90 + ((index + 0.5) * 180) / ringOptions(secondKind).length)
							.x}
						y={polar(94, noteCenter - 90 + ((index + 0.5) * 180) / ringOptions(secondKind).length)
							.y}
					>
						{ringLabel(secondKind, option, 2)}
					</text>
				</g>
			{/each}
			{#if stage >= 2}{#each ringOptions(thirdKind) as option, index (index)}
					<g class:selected={stage >= 3 && ringSelected(thirdKind, option)} class="sector">
						<path
							d={sectorPath(
								110,
								140,
								thirdCenter - 90 + (index * 180) / ringOptions(thirdKind).length,
								thirdCenter - 90 + ((index + 1) * 180) / ringOptions(thirdKind).length
							)}
						/>
						<text
							x={polar(
								125,
								thirdCenter - 90 + ((index + 0.5) * 180) / ringOptions(thirdKind).length
							).x}
							y={polar(
								125,
								thirdCenter - 90 + ((index + 0.5) * 180) / ringOptions(thirdKind).length
							).y}
						>
							{ringLabel(thirdKind, option, 3)}
						</text>
					</g>
				{/each}{/if}
			{#if stage >= 3 && extensions.length}
				{#each extensions as option, index (option)}
					<g class:selected={stage >= 4 && suffix === option} class="sector extension-sector">
						<path
							d={sectorPath(
								140,
								178,
								extensionCenter - 90 + (index * 180) / extensions.length,
								extensionCenter - 90 + ((index + 1) * 180) / extensions.length
							)}
						/>
						<text
							x={polar(159, extensionCenter - 90 + ((index + 0.5) * 180) / extensions.length).x}
							y={polar(159, extensionCenter - 90 + ((index + 0.5) * 180) / extensions.length).y}
						>
							{option}
						</text>
					</g>
				{/each}
			{/if}
		{/if}
		<circle class="picker-center" cx="180" cy="180" r="30" />
	</svg>
</dialog>

<style>
	.radial-backdrop {
		position: fixed;
		inset: 0;
		width: 100vw;
		max-width: none;
		height: 100dvh;
		max-height: none;
		margin: 0;
		padding: 0;
		border: 0;
		display: grid;
		place-items: center;
		background: transparent;
	}
	.radial-backdrop::backdrop {
		background: #0009;
	}
	.radial-picker {
		display: block;
		width: min(94vw, 94dvh, 360px);
		aspect-ratio: 1;
		overflow: visible;
		border-radius: 50%;
		box-shadow: 0 16px 48px #0005;
		touch-action: none;
		user-select: none;
		cursor: crosshair;
	}
	.picker-background {
		fill: var(--surface);
	}
	.sector path {
		fill: var(--surface);
		stroke: var(--border);
		stroke-width: 1.5;
		transition: fill 0.1s;
	}
	.sector.selected path,
	.sector:hover path {
		fill: var(--soft);
		stroke: var(--accent);
	}
	.sector text {
		fill: var(--ink);
		font-size: 15px;
		font-weight: 700;
		text-anchor: middle;
		dominant-baseline: central;
		pointer-events: none;
		user-select: none;
	}
	.extension-sector text {
		font-size: 12px;
	}
	.picker-center {
		fill: var(--surface);
		stroke: var(--border);
		stroke-width: 2;
	}
</style>
