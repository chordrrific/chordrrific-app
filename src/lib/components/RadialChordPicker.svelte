<script lang="ts">
	import { locale } from '#lib/client/i18n.js';
	import {
		radialChordDisplayName,
		radialChordName,
		radialNotes
	} from '#lib/client/radial-chord.js';
	import {
		chordExtensionLabel,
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

	type RingKind = 'accidental' | 'quality';
	const notes = radialNotes;
	let note = $state<number | null>(null);
	let secondChoice = $state<string | null>(null);
	let thirdChoice = $state<string | null>(null);
	let suffix = $state<string | null>(null);
	let svg: SVGSVGElement;
	let backdropPointerId: number | null = null;
	let secondKind = $derived<RingKind>(order === 'accidentals-first' ? 'accidental' : 'quality');
	let thirdKind = $derived<RingKind>(order === 'accidentals-first' ? 'quality' : 'accidental');
	let accidental = $derived<'b' | '' | '#'>(
		((secondKind === 'accidental' ? secondChoice : thirdChoice) ?? '') as 'b' | '' | '#'
	);
	let minor = $derived((secondKind === 'quality' ? secondChoice : thirdChoice) === 'minor');
	let extensions = $derived(minor ? minorExtensions : majorExtensions);
	let stage = $derived(
		note === null
			? 0
			: secondChoice === null
				? 1
				: thirdChoice === null
					? 2
					: suffix === null
						? 3
						: 4
	);
	let candidate = $derived(
		note === null
			? ''
			: radialChordName(notes[note].symbol, accidental, minor, suffix, stage, order)
	);
	let candidateLabel = $derived(
		note === null
			? ''
			: radialChordDisplayName(
					notes[note].symbol,
					accidental,
					minor,
					stage === 4 ? suffix : null,
					notation,
					songKey
				)
	);

	function polar(radius: number, degrees: number) {
		const radians = (degrees * Math.PI) / 180;
		return { x: 180 + radius * Math.cos(radians), y: 180 + radius * Math.sin(radians) };
	}
	function sectorPath(inner: number, outer: number, start: number, end: number) {
		const a = polar(outer, start);
		const b = polar(outer, end);
		const c = polar(inner, end);
		const d = polar(inner, start);
		return (
			'M ' +
			a.x +
			' ' +
			a.y +
			' A ' +
			outer +
			' ' +
			outer +
			' 0 ' +
			(end - start > 180 ? 1 : 0) +
			' 1 ' +
			b.x +
			' ' +
			b.y +
			' L ' +
			c.x +
			' ' +
			c.y +
			' A ' +
			inner +
			' ' +
			inner +
			' 0 ' +
			(end - start > 180 ? 1 : 0) +
			' 0 ' +
			d.x +
			' ' +
			d.y +
			' Z'
		);
	}
	function ringOptions(kind: RingKind): readonly string[] {
		return kind === 'quality' ? ['major', 'minor'] : ['#', 'b'];
	}
	function ringLabel(kind: RingKind, option: string) {
		if (kind === 'accidental') return option === '#' ? '♯' : '♭';
		if ($locale === 'es') return option === 'major' ? 'Mayor' : 'Menor';
		return option === 'major' ? 'Major' : 'Minor';
	}
	function selectNote(index: number) {
		if (note === index) note = null;
		else note = index;
		secondChoice = null;
		thirdChoice = null;
		suffix = null;
	}
	function selectSecond(option: string) {
		secondChoice = secondChoice === option ? null : option;
		thirdChoice = null;
		suffix = null;
	}
	function selectThird(option: string) {
		thirdChoice = thirdChoice === option ? null : option;
		suffix = null;
	}
	function selectExtension(option: string) {
		suffix = suffix === option ? null : option;
	}
	function accept() {
		if (candidate) onSelect(candidate);
	}
	function hit(event: MouseEvent) {
		const rect = svg.getBoundingClientRect();
		const x = ((event.clientX - rect.left) * 360) / rect.width - 180;
		const y = ((event.clientY - rect.top) * 360) / rect.height - 180;
		return { radius: Math.hypot(x, y), angle: (Math.atan2(y, x) * 180) / Math.PI };
	}
	function choose(event: MouseEvent) {
		const { radius, angle } = hit(event);
		if (radius > 178) {
			onCancel();
			return;
		}
		if (radius <= 30) {
			accept();
			return;
		}
		if (radius < 79) {
			const index = Math.round((((angle + 90 + 360) % 360) * 7) / 360) % 7;
			selectNote(index);
			return;
		}
		if (note === null) return;
		if (radius < 110) {
			selectSecond(angle < 0 ? ringOptions(secondKind)[0] : ringOptions(secondKind)[1]);
			return;
		}
		if (secondChoice === null) return;
		if (radius < 140) {
			selectThird(angle < 0 ? ringOptions(thirdKind)[0] : ringOptions(thirdKind)[1]);
			return;
		}
		if (thirdChoice === null || extensions.length === 0) return;
		const normalized = ((angle + 90 + 360) % 360) / 360;
		selectExtension(
			extensions[Math.min(extensions.length - 1, Math.floor(normalized * extensions.length))]
		);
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
	<div class="radial-container">
		<button
			type="button"
			class="radial-close"
			aria-label={$locale === 'es' ? 'Cancelar selección' : 'Cancel selection'}
			onclick={onCancel}
		>
			×
		</button>
		<svg
			bind:this={svg}
			class="radial-picker"
			viewBox="0 0 360 360"
			role="button"
			tabindex="0"
			aria-label={$locale === 'es'
				? 'Elige las partes del acorde y pulsa el centro para aceptar'
				: 'Choose chord parts and press the center to confirm'}
			onclick={choose}
			onkeydown={(event) => {
				if (event.key === 'Escape') {
					event.preventDefault();
					event.stopPropagation();
					onCancel();
				} else if (event.key === 'Enter' && candidate) {
					event.preventDefault();
					accept();
				} else if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
					event.preventDefault();
					const next =
						((note ?? (event.key === 'ArrowRight' ? -1 : 0)) +
							(event.key === 'ArrowRight' ? 1 : 6)) %
						7;
					selectNote(next);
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
						{radialChordDisplayName(item.symbol, '', false, null, notation, songKey)}
					</text>
				</g>
			{/each}
			{#if note !== null}
				{#each ringOptions(secondKind) as option, index (option)}
					<g class:selected={secondChoice === option} class="sector">
						<path d={sectorPath(79, 110, -180 + index * 180, index * 180)} />
						<text x={polar(94, -90 + index * 180).x} y={polar(94, -90 + index * 180).y}>
							{ringLabel(secondKind, option)}
						</text>
					</g>
				{/each}
				{#if secondChoice !== null}
					{#each ringOptions(thirdKind) as option, index (option)}
						<g class:selected={thirdChoice === option} class="sector">
							<path d={sectorPath(110, 140, -180 + index * 180, index * 180)} />
							<text x={polar(125, -90 + index * 180).x} y={polar(125, -90 + index * 180).y}>
								{ringLabel(thirdKind, option)}
							</text>
						</g>
					{/each}
					{#if thirdChoice !== null}
						{#each extensions as option, index (option)}
							<g class:selected={suffix === option} class="sector extension-sector">
								<path
									d={sectorPath(
										140,
										178,
										-90 + (index * 360) / extensions.length,
										-90 + ((index + 1) * 360) / extensions.length
									)}
								/>
								<text
									x={polar(159, -90 + ((index + 0.5) * 360) / extensions.length).x}
									y={polar(159, -90 + ((index + 0.5) * 360) / extensions.length).y}
								>
									{chordExtensionLabel(option, minor)}
								</text>
							</g>
						{/each}
					{/if}
				{/if}
			{/if}
			<circle class="picker-center" cx="180" cy="180" r="30" />
			{#if candidate}
				<text class="picker-check" x="180" y="180" aria-hidden="true">✓</text>
			{/if}
		</svg>
		{#if candidateLabel}<div class="radial-candidate" role="status">{candidateLabel}</div>{/if}
	</div>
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
	.radial-container {
		position: relative;
	}
	.radial-picker {
		display: block;
		width: min(94vw, 94dvh, 360px);
		aspect-ratio: 1;
		overflow: visible;
		border-radius: 50%;
		box-shadow: 0 16px 48px #0005;
		touch-action: manipulation;
		user-select: none;
		cursor: pointer;
	}
	.radial-close {
		position: absolute;
		z-index: 1;
		top: -2.25rem;
		right: -0.5rem;
		width: 2rem;
		height: 2rem;
		padding: 0;
		border-radius: 50%;
		font-size: 1.5rem;
		line-height: 1;
	}
	.radial-candidate {
		position: absolute;
		top: 100%;
		left: 50%;
		transform: translateX(-50%);
		margin-top: 0.35rem;
		padding: 0.15rem 0.5rem;
		border-radius: 0.25rem;
		background: var(--surface);
		color: var(--ink);
		font-weight: 700;
		pointer-events: none;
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
	.picker-check {
		fill: #16803c;
		font-size: 30px;
		font-weight: 800;
		text-anchor: middle;
		dominant-baseline: central;
		pointer-events: none;
	}
</style>
