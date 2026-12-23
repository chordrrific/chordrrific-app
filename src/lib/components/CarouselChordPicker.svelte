<script lang="ts">
	import { onDestroy } from 'svelte';
	import { locale } from '#lib/client/i18n.js';
	import { appBackDialog } from '#lib/client/app-back.js';
	import {
		carouselChord,
		isCarouselNoteAvailable,
		isCarouselDoubleTap,
		selectedCarouselExtension,
		type CarouselNote,
		type CarouselTap
	} from '#lib/client/carousel-chord.js';
	import { radialChordDisplayName, radialNotes } from '#lib/client/radial-chord.js';
	import {
		chordExtensionOptions,
		chordExtensionSuffix,
		type ChordExtensionCategory,
		type ChordQuality
	} from '#lib/core/chord-extensions.js';
	import type { Notation } from '#lib/core/viewer-preferences.js';
	import type { MinorChordDisplaySuffix } from '#lib/core/user-preferences.js';
	import ChordLabel from './ChordLabel.svelte';

	let {
		notation,
		mode = 'chord',
		songKey = '',
		minorChordDisplaySuffix = 'm',
		extensionPosition = 'normal',
		onSelect,
		onCancel
	} = $props<{
		notation: Notation;
		mode?: 'chord' | 'key';
		songKey?: string;
		minorChordDisplaySuffix?: MinorChordDisplaySuffix;
		extensionPosition?: string;
		onSelect: (chord: string) => void;
		onCancel: () => void;
	}>();

	const accidentals = ['b', '', '#'] as const;
	const categories = ['basic', 'suspended', 'altered'] as const;
	let note = $state<CarouselNote | null>(null);
	let quality = $state<ChordQuality | null>(null);
	let majorSuffix = $state<string | null>(null);
	let minorSuffix = $state<string | null>(null);
	let specialSuffix = $state<string | null>(null);
	let categoryEnabled = $state<Record<ChordExtensionCategory, boolean>>({
		basic: true,
		suspended: true,
		altered: true
	});
	let bassEnabled = $state(false);
	let bass = $state<CarouselNote | null>(null);
	let active = $state(0);
	let gesture: { pointerId: number; x: number; y: number } | null = null;
	let suppressClick = false;
	let lastOptionTap: CarouselTap | null = null;
	let pointerOptionClick = false;
	let pendingAdvance: ReturnType<typeof setTimeout> | null = null;
	let backdropPointerId: number | null = null;

	let categoryLabels = $derived(
		$locale === 'es'
			? { basic: 'Básico', suspended: 'Suspendido', altered: 'Alterado' }
			: { basic: 'Basic', suspended: 'Suspended', altered: 'Altered' }
	);
	let extensions = $derived(
		chordExtensionOptions[quality ?? 'major'].filter(
			(option) => quality === 'special' || !option.category || categoryEnabled[option.category]
		)
	);
	let suffix = $derived(
		quality === 'minor' ? minorSuffix : quality === 'special' ? specialSuffix : majorSuffix
	);
	let chord = $derived(
		carouselChord(
			note,
			quality,
			mode === 'key' ? null : suffix,
			mode === 'chord' && bassEnabled ? bass : null,
			notation,
			songKey,
			minorChordDisplaySuffix
		)
	);
	let pages = $derived(
		$locale === 'es'
			? [
					'Raíz',
					'Calidad',
					...(mode === 'chord' ? ['Extensión', ...(bassEnabled ? ['Bajo'] : [])] : [])
				]
			: [
					'Root',
					'Quality',
					...(mode === 'chord' ? ['Extension', ...(bassEnabled ? ['Bass'] : [])] : [])
				]
	);

	function goTo(index: number) {
		if (index < 0 || index >= pages.length || (active === 0 && index > 0 && !note)) return;
		active = index;
	}
	function cancelPendingAdvance() {
		if (pendingAdvance !== null) clearTimeout(pendingAdvance);
		pendingAdvance = null;
	}
	function advanceAfterSelect(index: number) {
		cancelPendingAdvance();
		if (!pointerOptionClick) {
			goTo(index);
			return;
		}
		pendingAdvance = setTimeout(() => {
			pendingAdvance = null;
			lastOptionTap = null;
			goTo(index);
		}, 350);
	}
	onDestroy(cancelPendingAdvance);
	function selectNote(root: string, accidental: CarouselNote['accidental'], isBass = false) {
		const selected = { root, accidental };
		if (isBass) bass = selected;
		else {
			note = selected;
			advanceAfterSelect(1);
		}
	}
	function selectQuality(next: ChordQuality) {
		quality = next;
		if (mode === 'chord') advanceAfterSelect(2);
	}
	function setExtension(next: string | null) {
		if (quality === 'minor') minorSuffix = next;
		else if (quality === 'special') specialSuffix = next;
		else majorSuffix = next;
	}
	function selectExtension(next: string) {
		cancelPendingAdvance();
		const selected = selectedCarouselExtension(suffix, next, false);
		if (pointerOptionClick && selected === null) {
			pendingAdvance = setTimeout(() => {
				pendingAdvance = null;
				lastOptionTap = null;
				setExtension(null);
				if (bassEnabled) goTo(3);
			}, 350);
			return;
		}
		setExtension(selected);
		if (bassEnabled) advanceAfterSelect(3);
	}
	function acceptChord(
		selectedNote: CarouselNote | null,
		selectedQuality: ChordQuality | null,
		selectedSuffix: string | null,
		selectedBass: CarouselNote | null
	) {
		const selected = carouselChord(
			selectedNote,
			selectedQuality,
			mode === 'key' ? null : selectedSuffix,
			mode === 'key' ? null : selectedBass,
			notation,
			songKey,
			minorChordDisplaySuffix
		);
		if (selected) onSelect(selected.stored);
	}
	function toggleCategory(category: ChordExtensionCategory) {
		cancelPendingAdvance();
		lastOptionTap = null;
		categoryEnabled[category] = !categoryEnabled[category];
	}
	function toggleBass() {
		cancelPendingAdvance();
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
		cancelPendingAdvance();
		lastOptionTap = null;
		goTo(active + (dx < 0 ? 1 : -1));
		setTimeout(() => (suppressClick = false), 0);
	}
	function optionClickCapture(event: MouseEvent) {
		pointerOptionClick = false;
		if (suppressClick) {
			event.preventDefault();
			event.stopPropagation();
			suppressClick = false;
			return;
		}
		if (event.detail === 0) {
			cancelPendingAdvance();
			lastOptionTap = null;
			return;
		}
		const option =
			event.target instanceof Element &&
			event.target.closest('.note-row button, .large-choices button, .extension-row button');
		if (!option) {
			lastOptionTap = null;
			return;
		}
		const tap = { x: event.clientX, y: event.clientY, time: performance.now() };
		if (lastOptionTap && isCarouselDoubleTap(lastOptionTap, tap) && note) {
			cancelPendingAdvance();
			lastOptionTap = null;
			event.preventDefault();
			event.stopPropagation();
			if (mode === 'chord' && active === 1 && quality === 'special') {
				goTo(2);
				return;
			}
			acceptChord(note, quality, suffix, bassEnabled ? bass : null);
			return;
		}
		pointerOptionClick = true;
		lastOptionTap = tap;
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
	data-tour="chord-picker"
	data-dialog-layer
	use:openDialog
	use:appBackDialog={onCancel}
	aria-label={$locale === 'es'
		? mode === 'key'
			? 'Seleccionar tonalidad'
			: 'Seleccionar acorde'
		: mode === 'key'
			? 'Choose key'
			: 'Choose chord'}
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
	<div class="carousel-shell" data-tour="chord-shell">
		<header>
			<h2>
				{$locale === 'es'
					? mode === 'key'
						? 'Insertar tonalidad'
						: 'Insertar acorde'
					: mode === 'key'
						? 'Insert key'
						: 'Insert chord'}
			</h2>
		</header>
		<nav
			class="carousel-steps"
			data-tour="chord-levels"
			aria-label={$locale === 'es' ? 'Partes del acorde' : 'Parts of a chord'}
		>
			{#each pages as page, index (page)}
				<button
					type="button"
					class:active={active === index}
					aria-current={active === index ? 'step' : undefined}
					disabled={active === 0 && index > 0 && !note}
					onclick={() => {
						cancelPendingAdvance();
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
			data-tour="chord-options"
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
					data-tour="chord-root-page"
					aria-label={pages[0]}
					aria-hidden={active !== 0}
					inert={active !== 0}
				>
					<div class="note-choices" data-tour="chord-notes">
						{#each radialNotes as item (item.symbol)}
							<div class="note-row">
								{#each accidentals as accidental (accidental)}
									{#if isCarouselNoteAvailable(item.symbol, accidental)}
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
									{:else}
										<span aria-hidden="true"></span>
									{/if}
								{/each}
							</div>
						{/each}
					</div>
				</section>
				<section
					class="carousel-page"
					data-tour="chord-quality-page"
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
						{#if mode === 'chord'}<button
								type="button"
								class:selected={quality === 'special'}
								aria-pressed={quality === 'special'}
								onclick={() => selectQuality('special')}
							>
								{$locale === 'es' ? 'Especial' : 'Special'}
							</button>{/if}
					</div>
				</section>
				{#if mode === 'chord'}<section
						class="carousel-page"
						data-tour="chord-extension-page"
						aria-label={pages[2]}
						aria-hidden={active !== 2}
						inert={active !== 2}
					>
						<div class="extension-page">
							{#if quality !== 'special'}
								<div
									class="category-filters"
									role="group"
									aria-label={$locale === 'es' ? 'Filtrar extensiones' : 'Filter extensions'}
								>
									{#each categories as category (category)}
										<button
											type="button"
											role="switch"
											class:on={categoryEnabled[category]}
											aria-checked={categoryEnabled[category]}
											onclick={() => toggleCategory(category)}
										>
											<span class="switch-track" aria-hidden="true">
												<span class="switch-thumb"></span>
											</span>
											<span>{categoryLabels[category]}</span>
										</button>
									{/each}
								</div>
							{/if}
							<div class="extension-choices">
								{#each extensions as option, index (option.value)}
									<div
										class="extension-row"
										class:priority-break={index > 0 &&
											option.priority !== extensions[index - 1]?.priority}
									>
										{#each [option.value, ...(option.variant ? [option.variant] : [])] as label (label)}
											<button
												type="button"
												class:selected={suffix === chordExtensionSuffix(quality ?? 'major', label)}
												aria-pressed={suffix === chordExtensionSuffix(quality ?? 'major', label)}
												onclick={() =>
													selectExtension(chordExtensionSuffix(quality ?? 'major', label))}
											>
												{label}
											</button>
										{/each}
									</div>
								{/each}
							</div>
						</div>
					</section>{/if}
				{#if mode === 'chord' && bassEnabled}
					<section
						class="carousel-page"
						data-tour="chord-bass-page"
						aria-label={pages[3]}
						aria-hidden={active !== 3}
						inert={active !== 3}
					>
						<div class="note-choices">
							{#each radialNotes as item (item.symbol)}
								<div class="note-row">
									{#each accidentals as accidental (accidental)}
										{#if isCarouselNoteAvailable(item.symbol, accidental)}
											<button
												type="button"
												class:selected={bass?.root === item.symbol &&
													bass.accidental === accidental}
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
										{:else}
											<span aria-hidden="true"></span>
										{/if}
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
				data-tour="chord-cancel"
				aria-label={$locale === 'es' ? 'Cancelar' : 'Cancel'}
				onclick={onCancel}
			>
				×
			</button>
			<div class="chord-summary">
				{#if mode === 'chord'}<button
						type="button"
						class="bass-toggle"
						data-tour="chord-bass"
						class:active={bassEnabled}
						aria-pressed={bassEnabled}
						aria-label={$locale === 'es' ? 'Añadir bajo' : 'Add bass note'}
						onclick={toggleBass}
					>
						/
					</button>{/if}
				<div class="formed-chord" data-tour="formed-chord" role="status">
					<ChordLabel label={chord?.display ?? ' '} {extensionPosition} />
				</div>
			</div>
			<button
				type="button"
				class="action-button accept"
				data-tour="chord-accept"
				aria-label={$locale === 'es'
					? mode === 'key'
						? 'Aceptar tonalidad'
						: 'Aceptar acorde'
					: mode === 'key'
						? 'Accept key'
						: 'Accept chord'}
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
		gap: 0.35rem;
		min-width: 0;
		padding: 0.4rem;
		border: 1px solid var(--border);
		border-radius: 0.7rem;
		background: color-mix(in srgb, var(--ink) 10%, var(--surface));
	}
	.carousel-steps button {
		flex: 1;
		min-width: 0;
		min-height: 2.7rem;
		padding: 0.2rem;
		border: 1px solid var(--border);
		border-radius: 0.5rem;
		background: color-mix(in srgb, var(--ink) 5%, var(--surface));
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
	.large-choices button,
	.extension-row button {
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
	.large-choices button.selected,
	.extension-row button.selected {
		border-color: var(--accent);
		background: var(--soft);
		color: var(--accent);
	}
	.large-choices {
		display: grid;
		gap: 0.5rem;
	}
	.extension-page {
		display: grid;
		gap: 0.65rem;
	}
	.category-filters {
		position: sticky;
		top: -0.2rem;
		z-index: 1;
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 0.3rem;
		padding: 0.4rem;
		border: 1px solid var(--border);
		border-radius: 0.7rem;
		background: color-mix(in srgb, var(--ink) 10%, var(--surface));
	}
	.category-filters button {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 0.3rem;
		min-width: 0;
		min-height: 3.8rem;
		padding: 0.3rem 0.15rem;
		border: 1px solid var(--border);
		border-radius: 0.55rem;
		background: var(--surface);
		color: var(--ink);
		font-size: 0.8rem;
		font-weight: 600;
		touch-action: manipulation;
	}
	.category-filters button.on {
		border-color: var(--accent);
		color: var(--accent);
	}
	.switch-track {
		display: flex;
		align-items: center;
		width: 2rem;
		height: 1.15rem;
		padding: 0.12rem;
		border-radius: 1rem;
		background: color-mix(in srgb, var(--ink) 30%, var(--surface));
		transition: background 0.15s ease;
	}
	.switch-thumb {
		width: 0.9rem;
		height: 0.9rem;
		border-radius: 50%;
		background: var(--surface);
		box-shadow: 0 1px 3px #0004;
		transition: transform 0.15s ease;
	}
	.category-filters button.on .switch-track {
		background: var(--accent);
	}
	.category-filters button.on .switch-thumb {
		transform: translateX(0.85rem);
	}
	.extension-choices {
		display: grid;
		gap: 0.4rem;
	}
	.extension-row {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 0.35rem;
	}
	.extension-row.priority-break {
		margin-top: 0.4rem;
		padding-top: 0.8rem;
		border-top: 2px solid var(--border);
	}
	.extension-row button {
		min-width: 0;
		min-height: 3.1rem;
		padding: 0.25rem 0.15rem;
		font-size: clamp(0.8rem, 3.2vw, 1rem);
		overflow-wrap: anywhere;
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
