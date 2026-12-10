<script lang="ts">
	import { locale } from '#lib/client/i18n.js';
	import {
		carouselChord,
		isCarouselDoubleTap,
		type CarouselNote,
		type CarouselTap
	} from '#lib/client/carousel-chord.js';
	import { radialChordDisplayName, radialNotes } from '#lib/client/radial-chord.js';
	import {
		chordExtensionLabel,
		majorChordExtensions,
		minorChordExtensions
	} from '#lib/core/chord-extensions.js';
	import type { Notation } from '#lib/core/viewer-preferences.js';

	let {
		notation,
		songKey = '',
		onSelect,
		onCancel
	} = $props<{
		notation: Notation;
		songKey?: string;
		onSelect: (chord: string) => void;
		onCancel: () => void;
	}>();

	const accidentals = ['', '#', 'b'] as const;
	let note = $state<CarouselNote | null>(null);
	let quality = $state<'major' | 'minor' | null>(null);
	let majorSuffix = $state<string | null>(null);
	let minorSuffix = $state<string | null>(null);
	let bassEnabled = $state(false);
	let bass = $state<CarouselNote | null>(null);
	let active = $state(0);
	let gesture: { pointerId: number; x: number; y: number } | null = null;
	let suppressClick = false;
	let lastOptionTap: CarouselTap | null = null;
	let backdropPointerId: number | null = null;

	let minor = $derived(quality === 'minor');
	let extensions = $derived(minor ? minorChordExtensions : majorChordExtensions);
	let suffix = $derived(minor ? minorSuffix : majorSuffix);
	let chord = $derived(
		carouselChord(note, quality, suffix, bassEnabled ? bass : null, notation, songKey)
	);
	let pages = $derived(
		$locale === 'es'
			? ['Nota', 'Calidad', 'Extensión', ...(bassEnabled ? ['Bajo'] : [])]
			: ['Note', 'Quality', 'Extension', ...(bassEnabled ? ['Bass'] : [])]
	);

	function goTo(index: number) {
		if (index < 0 || index >= pages.length || (active === 0 && index > 0 && !note)) return;
		active = index;
	}
	function selectNote(root: string, accidental: CarouselNote['accidental'], isBass = false) {
		const selected = { root, accidental };
		if (isBass) bass = selected;
		else {
			note = selected;
			goTo(1);
		}
	}
	function selectQuality(next: 'major' | 'minor') {
		quality = next;
		goTo(2);
	}
	function selectExtension(next: string) {
		if (minor) minorSuffix = minorSuffix === next ? null : next;
		else majorSuffix = majorSuffix === next ? null : next;
		if (bassEnabled) goTo(3);
	}
	function toggleBass() {
		lastOptionTap = null;
		bassEnabled = !bassEnabled;
		if (bassEnabled) active = 3;
		else if (active > 2) active = note ? 2 : 0;
	}
	function pointerDown(event: PointerEvent) {
		if (event.pointerType === 'mouse' && event.button !== 0) return;
		gesture = { pointerId: event.pointerId, x: event.clientX, y: event.clientY };
	}
	function pointerUp(event: PointerEvent) {
		if (gesture?.pointerId !== event.pointerId) return;
		const dx = event.clientX - gesture.x;
		const dy = event.clientY - gesture.y;
		gesture = null;
		if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy) * 1.25) return;
		suppressClick = true;
		lastOptionTap = null;
		goTo(active + (dx < 0 ? 1 : -1));
		setTimeout(() => (suppressClick = false), 0);
	}
	function optionClickCapture(event: MouseEvent) {
		if (suppressClick) {
			event.preventDefault();
			event.stopPropagation();
			suppressClick = false;
			return;
		}
		if (event.detail === 0) return;
		const tap = { x: event.clientX, y: event.clientY, time: performance.now() };
		if (lastOptionTap && isCarouselDoubleTap(lastOptionTap, tap) && chord) {
			event.preventDefault();
			event.stopPropagation();
			lastOptionTap = null;
			onSelect(chord.stored);
			return;
		}
		lastOptionTap =
			event.target instanceof Element &&
			event.target.closest('.note-row button, .large-choices button')
				? tap
				: null;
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
	class="carousel-backdrop"
	data-dialog-layer
	use:openDialog
	aria-label={$locale === 'es' ? 'Seleccionar acorde' : 'Choose chord'}
	oncancel={(event) => {
		event.preventDefault();
		event.stopPropagation();
		onCancel();
	}}
	onpointerdown={(event) => {
		event.stopPropagation();
		backdropPointerId = event.target === event.currentTarget ? event.pointerId : null;
	}}
	onpointermove={(event) => event.stopPropagation()}
	onpointerup={(event) => {
		event.stopPropagation();
		if (event.target !== event.currentTarget) backdropPointerId = null;
	}}
	onpointercancel={(event) => {
		event.stopPropagation();
		backdropPointerId = null;
	}}
	onclick={(event) => {
		event.stopPropagation();
		if (event.target === event.currentTarget && backdropPointerId !== null) onCancel();
		backdropPointerId = null;
	}}
	onwheel={(event) => event.stopPropagation()}
	ontouchstart={(event) => event.stopPropagation()}
	ontouchmove={(event) => event.stopPropagation()}
	ontouchend={(event) => event.stopPropagation()}
	onkeydown={(event) => {
		event.stopPropagation();
		if (event.key === 'ArrowLeft') {
			event.preventDefault();
			goTo(active - 1);
		} else if (event.key === 'ArrowRight') {
			event.preventDefault();
			goTo(active + 1);
		}
	}}
	onkeyup={(event) => event.stopPropagation()}
>
	<div class="carousel-shell">
		<header>
			<h2>{$locale === 'es' ? 'Insertar acorde' : 'Insert chord'}</h2>
		</header>
		<nav
			class="carousel-steps"
			aria-label={$locale === 'es' ? 'Niveles del acorde' : 'Chord steps'}
		>
			{#each pages as page, index (page)}
				<button
					type="button"
					class:active={active === index}
					aria-current={active === index ? 'step' : undefined}
					disabled={active === 0 && index > 0 && !note}
					onclick={() => {
						lastOptionTap = null;
						goTo(index);
					}}
				>
					{page}
				</button>
			{/each}
		</nav>
		<div
			class="carousel-viewport"
			role="group"
			aria-label={$locale === 'es' ? 'Opciones del acorde' : 'Chord options'}
			onpointerdown={pointerDown}
			onpointerup={pointerUp}
			onpointercancel={() => (gesture = null)}
			onclickcapture={optionClickCapture}
		>
			<div class="carousel-track" style:transform={'translateX(-' + active * 100 + '%)'}>
				<section
					class="carousel-page"
					aria-label={pages[0]}
					aria-hidden={active !== 0}
					inert={active !== 0}
				>
					<div class="note-choices">
						{#each radialNotes as item (item.symbol)}
							<div class="note-row">
								{#each accidentals as accidental (accidental)}
									<button
										type="button"
										class:selected={note?.root === item.symbol && note.accidental === accidental}
										aria-pressed={note?.root === item.symbol && note.accidental === accidental}
										onclick={() => selectNote(item.symbol, accidental)}
									>
										{radialChordDisplayName(
											item.symbol,
											accidental,
											false,
											null,
											notation,
											songKey
										)}
									</button>
								{/each}
							</div>
						{/each}
					</div>
				</section>
				<section
					class="carousel-page"
					aria-label={pages[1]}
					aria-hidden={active !== 1}
					inert={active !== 1}
				>
					<div class="large-choices">
						<button
							type="button"
							class:selected={quality === 'major'}
							aria-pressed={quality === 'major'}
							onclick={() => selectQuality('major')}
						>
							{$locale === 'es' ? 'Mayor' : 'Major'}
						</button>
						<button
							type="button"
							class:selected={quality === 'minor'}
							aria-pressed={quality === 'minor'}
							onclick={() => selectQuality('minor')}
						>
							{$locale === 'es' ? 'Menor' : 'Minor'}
						</button>
					</div>
				</section>
				<section
					class="carousel-page"
					aria-label={pages[2]}
					aria-hidden={active !== 2}
					inert={active !== 2}
				>
					<div class="large-choices">
						{#each extensions as option (option)}
							<button
								type="button"
								class:selected={suffix === option}
								aria-pressed={suffix === option}
								onclick={() => selectExtension(option)}
							>
								{chordExtensionLabel(option, minor)}
							</button>
						{/each}
					</div>
				</section>
				{#if bassEnabled}
					<section
						class="carousel-page"
						aria-label={pages[3]}
						aria-hidden={active !== 3}
						inert={active !== 3}
					>
						<div class="note-choices">
							{#each radialNotes as item (item.symbol)}
								<div class="note-row">
									{#each accidentals as accidental (accidental)}
										<button
											type="button"
											class:selected={bass?.root === item.symbol && bass.accidental === accidental}
											aria-pressed={bass?.root === item.symbol && bass.accidental === accidental}
											onclick={() => selectNote(item.symbol, accidental, true)}
										>
											{radialChordDisplayName(
												item.symbol,
												accidental,
												false,
												null,
												notation,
												songKey
											)}
										</button>
									{/each}
								</div>
							{/each}
						</div>
					</section>
				{/if}
			</div>
		</div>
		<footer>
			<button
				type="button"
				class="action-button cancel"
				aria-label={$locale === 'es' ? 'Cancelar' : 'Cancel'}
				onclick={onCancel}
			>
				×
			</button>
			<div class="chord-summary">
				<button
					type="button"
					class="bass-toggle"
					class:active={bassEnabled}
					aria-pressed={bassEnabled}
					aria-label={$locale === 'es' ? 'Añadir bajo' : 'Add bass note'}
					onclick={toggleBass}
				>
					/
				</button>
				<div class="formed-chord" role="status">{chord?.display ?? ' '}</div>
			</div>
			<button
				type="button"
				class="action-button accept"
				aria-label={$locale === 'es' ? 'Aceptar acorde' : 'Accept chord'}
				disabled={!chord}
				onclick={() => {
					if (chord) onSelect(chord.stored);
				}}
			>
				✓
			</button>
		</footer>
	</div>
</dialog>

<style>
	.carousel-backdrop {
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
	.carousel-backdrop::backdrop {
		background: #0009;
	}
	.carousel-shell {
		display: flex;
		flex-direction: column;
		gap: 0.65rem;
		box-sizing: border-box;
		width: min(96vw, 40rem);
		height: min(94dvh, 48rem);
		min-height: 0;
		padding: 0.75rem;
		border: 1px solid var(--border);
		border-radius: 1rem;
		background: var(--surface);
		color: var(--ink);
		box-shadow: 0 16px 48px #0005;
		overflow: hidden;
	}
	header {
		text-align: center;
	}
	h2 {
		margin: 0;
		font-size: 1.1rem;
	}
	.carousel-steps {
		display: flex;
		gap: 0.2rem;
		min-width: 0;
	}
	.carousel-steps button {
		flex: 1;
		min-width: 0;
		min-height: 2.7rem;
		padding: 0.2rem;
		border: 1px solid var(--border);
		border-radius: 0.5rem;
		background: var(--surface);
		color: var(--ink);
		font-size: 0.85rem;
		font-weight: 600;
	}
	.carousel-steps button.active {
		border-color: var(--accent);
		background: var(--soft);
		color: var(--accent);
	}
	.carousel-viewport {
		flex: 1;
		min-height: 0;
		overflow: hidden;
		touch-action: pan-y;
		user-select: none;
	}
	.carousel-track {
		display: flex;
		width: 100%;
		height: 100%;
		transition: transform 0.2s ease;
	}
	.carousel-page {
		box-sizing: border-box;
		flex: 0 0 100%;
		height: 100%;
		min-width: 0;
		padding: 0.2rem 0.25rem 0.75rem;
		overflow-y: auto;
		overscroll-behavior: contain;
	}
	.note-choices {
		display: grid;
		gap: 0.4rem;
	}
	.note-row {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 0.4rem;
	}
	.note-row button,
	.large-choices button {
		min-height: 3.4rem;
		padding: 0.35rem;
		border: 2px solid var(--border);
		border-radius: 0.65rem;
		background: var(--surface);
		color: var(--ink);
		font-size: 1.2rem;
		font-weight: 700;
		touch-action: manipulation;
	}
	.note-row button.selected,
	.large-choices button.selected {
		border-color: var(--accent);
		background: var(--soft);
		color: var(--accent);
	}
	.large-choices {
		display: grid;
		gap: 0.5rem;
	}
	footer {
		display: grid;
		grid-template-columns: 4.25rem minmax(0, 1fr) 4.25rem;
		align-items: center;
		gap: 0.5rem;
	}
	.action-button {
		width: 4rem;
		height: 4rem;
		padding: 0;
		border: 0;
		border-radius: 50%;
		color: white;
		font-size: 2rem;
		font-weight: 700;
		line-height: 1;
	}
	.action-button.cancel {
		background: var(--danger);
	}
	.action-button.accept {
		background: var(--accent);
	}
	.action-button.accept:disabled {
		opacity: 0.4;
	}
	.chord-summary {
		display: grid;
		justify-items: center;
		gap: 0.2rem;
		min-width: 0;
	}
	.bass-toggle {
		width: 3rem;
		height: 3rem;
		padding: 0;
		border: 2px solid var(--border);
		border-radius: 50%;
		background: color-mix(in srgb, var(--ink) 12%, var(--surface));
		color: var(--ink);
		font-size: 1.7rem;
		font-weight: 700;
		line-height: 1;
	}
	.bass-toggle.active {
		border-color: var(--accent);
		background: var(--soft);
		color: var(--accent);
	}
	.formed-chord {
		min-height: 2rem;
		max-width: 100%;
		color: var(--ink);
		font-size: 1.5rem;
		font-weight: 700;
		text-align: center;
		overflow-wrap: anywhere;
	}
	@media (prefers-reduced-motion: reduce) {
		.carousel-track {
			transition: none;
		}
	}
</style>
