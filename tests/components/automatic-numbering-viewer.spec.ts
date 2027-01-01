import { flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { locale } from '#lib/client/i18n.js';
import type { Song } from '#lib/client/types.js';
import SongViewer from '#lib/components/SongViewer.svelte';
import { defaultUserPreferences } from '#lib/core/user-preferences.js';

// Texto exacto destinado a tests/components/automatic-numbering-viewer.spec.ts.
type Format = 'decimal' | 'roman' | 'cardinal' | 'ordinal-masculine' | 'ordinal-feminine';
type Kind = 'chorus' | 'verse' | 'bridge';
type Numbering = Record<Kind, { enabled: boolean; format: Format; labelSeparator: string }>;

const defaults: Numbering = {
	chorus: { enabled: false, format: 'decimal', labelSeparator: ' — ' },
	verse: { enabled: true, format: 'decimal', labelSeparator: ' — ' },
	bridge: { enabled: false, format: 'decimal', labelSeparator: ' — ' }
};
const allEnabled: Numbering = {
	chorus: { ...defaults.chorus, enabled: true },
	verse: { ...defaults.verse },
	bridge: { ...defaults.bridge, enabled: true }
};
const baseSong: Song = {
	id: 'automatic-numbering-song',
	title: 'Numeración',
	content: '',
	createdAt: '2026-12-31T00:00:00.000Z',
	updatedAt: '2026-12-31T00:00:00.000Z',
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

let host: HTMLDivElement;
let mounted: ReturnType<typeof mount> | null = null;
let shownSong: Song;

function close(): void {
	if (mounted) flushSync(() => unmount(mounted!));
	mounted = null;
	host.replaceChildren();
}

async function show(
	content: string,
	numbering: Numbering = defaults,
	mode: 'label' | 'expanded' | 'hidden' = 'label',
	presentationOnly = false
): Promise<void> {
	const preferences = {
		...defaultUserPreferences,
		defaultChorusMode: mode,
		automaticNumbering: numbering
	};
	shownSong = { ...baseSong, content };
	flushSync(() => {
		mounted = mount(SongViewer, {
			target: host,
			props: {
				song: shownSong,
				preferences,
				presentationOnly,
				onPinChange: async () => true
			}
		});
	});
	await vi.waitFor(() => expect(host.querySelector('.chord-sheet')).not.toBeNull(), {
		timeout: 5000
	});
}

function labels(kind: Kind): string[] {
	return [...host.querySelectorAll<HTMLElement>(`.section-label.label-${kind}`)].map(
		(element) => element.textContent?.trim() ?? ''
	);
}

function verseSource(label: string): string {
	return `{start_of_verse: ${label}}\n${label}\n{end_of_verse}`;
}

beforeEach(() => {
	host = document.createElement('div');
	document.body.append(host);
	locale.set('es');
	localStorage.clear();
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
	close();
	host.remove();
	localStorage.clear();
	vi.unstubAllGlobals();
});

describe('PREF-004: numeración en Visor y presentación', () => {
	it('C01, C02, C08 y C09: cuenta cada tipo por canción y omite los pasajes sin directiva', async () => {
		const source =
			'{title: A}\n{start_of_verse}\nUno\n{end_of_verse}\n' +
			'{start_of_chorus}\nA\n{end_of_chorus}\n' +
			'{start_of_verse}\nDos\n{end_of_verse}\n' +
			'{start_of_bridge}\nB\n{end_of_bridge}\n' +
			'{start_of_chorus}\nC\n{end_of_chorus}\n' +
			'{start_of_bridge}\nD\n{end_of_bridge}';
		await show(source, allEnabled);
		expect(
			[...host.querySelectorAll<HTMLElement>('.section-label')].map((node) =>
				node.textContent?.trim()
			)
		).toEqual(['1', '1', '2', '1', '2', '2']);
		close();
		await show('{title: B}\n{start_of_chorus}\nB\n{end_of_chorus}', allEnabled);
		expect(labels('chorus')).toEqual(['1']);
		close();
		await show(source, allEnabled, 'label', true);
		expect(
			[...host.querySelectorAll<HTMLElement>('.section-label')].map((node) =>
				node.textContent?.trim()
			)
		).toEqual(['1', '1', '2', '1', '2', '2']);
		close();
		await show(
			'{start_of_verse}\nPrimero\n{end_of_verse}\nSueltos\n\n' +
				'{start_of_verse}\nSegundo\n{end_of_verse}'
		);
		expect(labels('verse')).toEqual(['1', '2']);
		expect(host.querySelectorAll('.paragraph')).toHaveLength(3);
		expect(host.querySelectorAll('.section-label')).toHaveLength(2);
	});

	it('C03, C04 y C06: aplica el separador solo al rótulo y recalcula tras reordenar', async () => {
		const slash: Numbering = {
			...defaults,
			verse: { ...defaults.verse, labelSeparator: ' / ' }
		};
		await show(`${verseSource('Entrada')}\n{start_of_verse}\nOtra\n{end_of_verse}`, slash);
		expect(labels('verse')).toEqual(['1 / Entrada', '2']);
		close();
		await show(verseSource('Entrada'), {
			...defaults,
			verse: { ...defaults.verse, labelSeparator: '' }
		});
		expect(labels('verse')).toEqual(['1Entrada']);
		close();
		await show('{start_of_chorus: Final}\nFinal\n{end_of_chorus}', {
			...defaults,
			chorus: { enabled: false, format: 'roman', labelSeparator: ' / ' }
		});
		expect(labels('chorus')).toEqual(['Final']);
		close();
		await show('{start_of_chorus: Final}\nFinal\n{end_of_chorus}', {
			...defaults,
			chorus: { enabled: true, format: 'roman', labelSeparator: ' / ' }
		});
		expect(labels('chorus')).toEqual(['I / Final']);
		close();
		await show(`${verseSource('A')}\n${verseSource('B')}`);
		expect(labels('verse')).toEqual(['1 — A', '2 — B']);
		close();
		const reordered = `${verseSource('B')}\n${verseSource('A')}`;
		await show(reordered);
		expect(labels('verse')).toEqual(['1 — B', '2 — A']);
		expect(shownSong.content).toBe(reordered);
		close();
		await show(reordered, defaults, 'label', true);
		expect(labels('verse')).toEqual(['1 — B', '2 — A']);
	});

	it('C05: las palabras cambian con el idioma sin cambiar el formato guardado', async () => {
		const source = `${verseSource('A')}\n${verseSource('B')}\n${verseSource('C')}`;
		for (const [format, expected] of [
			['decimal', ['1', '2', '3']],
			['roman', ['I', 'II', 'III']]
		] as const) {
			await show(source.replaceAll(/: [ABC]/g, ''), {
				...defaults,
				verse: { ...defaults.verse, format }
			});
			expect(labels('verse')).toEqual(expected);
			close();
		}
		for (const [format, spanish, english] of [
			['cardinal', ['Uno', 'Dos', 'Tres'], ['One', 'Two', 'Three']],
			['ordinal-masculine', ['Primero', 'Segundo', 'Tercero'], ['First', 'Second', 'Third']],
			['ordinal-feminine', ['Primera', 'Segunda', 'Tercera'], ['First', 'Second', 'Third']]
		] as const) {
			await show(source.replaceAll(/: [ABC]/g, ''), {
				...defaults,
				verse: { ...defaults.verse, format }
			});
			expect(labels('verse')).toEqual(spanish);
			locale.set('en');
			await tick();
			expect(labels('verse')).toEqual(english);
			close();
			locale.set('es');
		}
	});

	it('C07: las referencias visibles reutilizan el número del estribillo original', async () => {
		const source =
			'{start_of_chorus: Inicio}\nUno\n{end_of_chorus}\n' +
			'{start_of_chorus: Final}\nDos\n{end_of_chorus}\n' +
			'{chorus: label="Final"}\n{chorus: label="Final"}';
		for (const mode of ['label', 'expanded', 'hidden'] as const) {
			await show(source, { ...defaults, chorus: { ...defaults.chorus, enabled: true } }, mode);
			expect(labels('chorus')).toEqual(['1 — Inicio', '2 — Final']);
			const references = [...host.querySelectorAll<HTMLElement>('.chorus-reference')];
			expect(references).toHaveLength(mode === 'hidden' ? 0 : 2);
			for (const reference of references)
				expect(reference.textContent?.trim()).toBe('Estribillo 2 — Final');
			expect(host.querySelectorAll('.paragraph.recalled')).toHaveLength(
				mode === 'expanded' ? 2 : 0
			);
			close();
		}
	});

	it('C03: representa el separador como texto, sin interpretar HTML', async () => {
		await show(verseSource('Final'), {
			...defaults,
			verse: { ...defaults.verse, labelSeparator: '<b>' }
		});
		expect(labels('verse')).toEqual(['1<b>Final']);
		expect(host.querySelector('.section-label b')).toBeNull();
	});
});
