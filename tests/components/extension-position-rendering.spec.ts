import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Song } from '../../src/lib/client/types.js';
import type { PreviewLine } from '../../src/lib/client/song-preview.js';
import { defaultUserPreferences } from '../../src/lib/core/user-preferences.js';
import CarouselChordPicker from '../../src/lib/components/CarouselChordPicker.svelte';
import ChordList from '../../src/lib/components/ChordList.svelte';
import CommentContent from '../../src/lib/components/CommentContent.svelte';
import DynamicChordRow from '../../src/lib/components/DynamicChordRow.svelte';
import SongLine from '../../src/lib/components/SongLine.svelte';
import SongTextEditor from '../../src/lib/components/SongTextEditor.svelte';
import SongViewer from '../../src/lib/components/SongViewer.svelte';

let host: HTMLDivElement;
let view: ReturnType<typeof mount> | null = null;

function show(render: () => ReturnType<typeof mount>): void {
	flushSync(() => {
		view = render();
	});
}

function extensionIn(selector: string): HTMLElement {
	const element = host.querySelector<HTMLElement>(`${selector} [data-chord-extension]`);
	if (!element) throw new Error(`No se encontró la extensión visible en ${selector}`);
	return element;
}

function click(page: string, label: string): void {
	const button = [...host.querySelectorAll<HTMLButtonElement>(`[data-tour="${page}"] button`)].find(
		(candidate) => candidate.textContent?.trim() === label
	);
	if (!button) throw new Error(`No se encontró ${label} en ${page}`);
	flushSync(() =>
		button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 0 }))
	);
}

const line: PreviewLine = {
	kind: 'line',
	hasChords: true,
	segments: [
		{ chord: 'Am7', lyrics: 'uno' },
		{ chord: 'Cmaj7/B', lyrics: 'dos' },
		{ chord: 'C', lyrics: 'tres' },
		{ chord: 'G/B', lyrics: 'cuatro' }
	]
};

const song: Song = {
	id: 'song-a',
	title: 'Ejemplo',
	content: '{title: Ejemplo}\n[Am7]uno [Cmaj7/B]dos',
	createdAt: '2026-12-23T00:00:00.000Z',
	updatedAt: '2026-12-23T00:00:00.000Z',
	importedAt: null,
	tags: [],
	collections: [],
	pinnedTone: null,
	pinnedNotation: null,
	pinnedInstrument: null,
	pinnedChorusMode: null,
	pinnedChordsMode: null,
	pinnedChordsSize: null,
	pinnedChordsRows: null,
	pinnedChordsScrollGlow: null
};

beforeEach(() => {
	host = document.createElement('div');
	document.body.append(host);
	localStorage.clear();
	HTMLDialogElement.prototype.showModal = function () {
		this.setAttribute('open', '');
	};
	HTMLDialogElement.prototype.close = function () {
		this.removeAttribute('open');
	};
	vi.stubGlobal(
		'ResizeObserver',
		class {
			observe(): void {}
			unobserve(): void {}
			disconnect(): void {}
		}
	);
	Object.defineProperty(document, 'fonts', {
		configurable: true,
		value: { ready: Promise.resolve() }
	});
	Range.prototype.getClientRects = () => document.createElement('span').getClientRects();
	Range.prototype.getBoundingClientRect = () => new DOMRect();
});

afterEach(() => {
	if (view) flushSync(() => unmount(view!));
	view = null;
	host.remove();
	localStorage.clear();
	vi.unstubAllGlobals();
});

describe('PREF-002: presentar solo la extensión en la posición elegida', () => {
	it('C03: separa 7 y maj7 de raíz, calidad y bajo en las tres posiciones pequeñas', () => {
		for (const position of ['superscript', 'subscript', 'midline']) {
			show(() => mount(SongLine, { target: host, props: { line, extensionPosition: position } }));
			const chords = [...host.querySelectorAll<HTMLElement>('.row .chord')];
			expect(chords.map((chord) => chord.textContent)).toEqual(['Am7', 'Cmaj7/B', 'C', 'G/B']);
			expect(chords[0].querySelector('[data-chord-extension]')?.textContent).toBe('7');
			expect(chords[0].querySelector<HTMLElement>('[data-chord-extension]')?.dataset.position).toBe(
				position
			);
			expect(chords[1].querySelector('[data-chord-extension]')?.textContent).toBe('maj7');
			expect(chords[1].querySelector<HTMLElement>('[data-chord-extension]')?.dataset.position).toBe(
				position
			);
			expect(chords[0].textContent?.startsWith('Am')).toBe(true);
			expect(chords[1].textContent?.endsWith('/B')).toBe(true);
			expect(chords[2].querySelector('[data-chord-extension]')).toBeNull();
			expect(chords[3].querySelector('[data-chord-extension]')).toBeNull();
			flushSync(() => unmount(view!));
			view = null;
		}
	});

	it('C03: Normal conserva el acorde completo con la fuente y posición habituales', () => {
		show(() => mount(SongLine, { target: host, props: { line, extensionPosition: 'normal' } }));
		const chords = [...host.querySelectorAll<HTMLElement>('.row .chord')];
		expect(chords.map((chord) => chord.textContent)).toEqual(['Am7', 'Cmaj7/B', 'C', 'G/B']);
		expect(chords.every((chord) => !chord.querySelector('[data-chord-extension]'))).toBe(true);
	});

	it('C04 y C05: el Visor muestra la extensión sin modificar el ChordPro de la canción', async () => {
		const preferences = {
			...defaultUserPreferences,
			defaultNotation: 'symbol' as const,
			extensionPosition: 'superscript'
		};
		show(() =>
			mount(SongViewer, {
				target: host,
				props: { song, preferences, onPinChange: async () => true }
			})
		);
		await vi.waitFor(() => expect(host.querySelector('.row .chord')).not.toBeNull(), {
			timeout: 5000
		});
		expect(extensionIn('.row .chord').textContent).toBe('7');
		expect(extensionIn('.row .chord').dataset.position).toBe('superscript');
		expect(song.content).toBe('{title: Ejemplo}\n[Am7]uno [Cmaj7/B]dos');
	});

	it('C04: las etiquetas de acordes del Visor aplican la misma posición', () => {
		show(() =>
			mount(ChordList, {
				target: host,
				props: {
					chords: [{ label: 'Am7', symbol: 'Am7' }],
					shapes: [[{ kind: 'fretted', frets: [0, 1, 0], baseFret: 1 }]],
					extensionPosition: 'subscript'
				}
			})
		);
		expect(extensionIn('.song-chord-caption').textContent).toBe('7');
		expect(extensionIn('.song-chord-caption').dataset.position).toBe('subscript');
	});

	it('C04: los acordes de comentarios del Visor aplican la misma posición', () => {
		const props = {
			parts: [{ kind: 'chord' as const, text: 'Cmaj7/B', symbolChord: 'Cmaj7/B' }],
			extensionPosition: 'midline'
		};
		show(() => mount(CommentContent, { target: host, props }));
		expect(extensionIn('.comment-chord').textContent).toBe('maj7');
		expect(extensionIn('.comment-chord').dataset.position).toBe('midline');
	});

	it('C04: la fila de acordes compartida por los editores aplica la posición', async () => {
		const props = {
			text: '{title: Ejemplo}\n[Am7]uno',
			notation: 'symbol' as const,
			onChordClick: () => undefined,
			extensionPosition: 'superscript'
		};
		show(() => mount(DynamicChordRow, { target: host, props }));
		await vi.waitFor(() => expect(host.querySelector('.dynamic-chord-row button')).not.toBeNull(), {
			timeout: 5000
		});
		expect(extensionIn('.dynamic-chord-row button').textContent).toBe('7');
	});

	it('C04: la previsualización del Modo texto aplica la posición', async () => {
		const props = {
			value: '{title: Ejemplo}\n[Am7]uno',
			label: 'Contenido',
			notation: 'symbol' as const,
			onChange: () => undefined,
			extensionPosition: 'superscript'
		};
		show(() => mount(SongTextEditor, { target: host, props }));
		await vi.waitFor(() =>
			expect(host.querySelector('.cm-assistant-chord-preview')).not.toBeNull()
		);
		expect(extensionIn('.cm-assistant-chord-preview').textContent).toBe('7');
	});

	it('C04 y C05: el selector cambia la vista previa y entrega el acorde guardable intacto', () => {
		const onSelect = vi.fn<(chord: string) => void>();
		const props = {
			notation: 'symbol' as const,
			onSelect,
			onCancel: () => undefined,
			extensionPosition: 'superscript'
		};
		show(() => mount(CarouselChordPicker, { target: host, props }));
		click('chord-root-page', 'C');
		click('chord-quality-page', 'Menor');
		click('chord-extension-page', '7');
		expect(host.querySelector('[data-tour="formed-chord"]')?.textContent?.trim()).toBe('Cm7');
		expect(extensionIn('[data-tour="formed-chord"]').textContent).toBe('7');
		const accept = host.querySelector<HTMLButtonElement>('[data-tour="chord-accept"]')!;
		flushSync(() => accept.click());
		expect(onSelect).toHaveBeenCalledExactlyOnceWith('Cm7');
	});
});
