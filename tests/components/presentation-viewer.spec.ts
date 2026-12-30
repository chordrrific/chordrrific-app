import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import SongViewer from '../../src/lib/components/SongViewer.svelte';
import Icon from '../../src/lib/components/Icon.svelte';
import type { Song } from '../../src/lib/client/types.js';
import { defaultUserPreferences } from '../../src/lib/core/user-preferences.js';
import type { PresentationView } from '../../src/lib/core/presentation.js';

const song: Song = {
	id: 'presentation-song',
	title: 'Presentada',
	content:
		'{title: Presentada}\n{key: C}\n{start_of_chorus}\n[C]Estribillo\n{end_of_chorus}\n{chorus}',
	createdAt: '2026-12-28T00:00:00.000Z',
	updatedAt: '2026-12-28T00:00:00.000Z',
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

const presentedView: PresentationView = {
	semitones: 0,
	notation: 'symbol',
	instrument: 'guitar',
	chorusMode: 'label',
	referenceModes: {},
	chordsMode: 'hidden',
	chordsSize: 100,
	chordsRows: 0,
	chordsScrollGlow: true,
	zoom: 150,
	query: '',
	scroll: { blockId: null, offsetRatio: 0, fallbackRatio: 0 }
};

let host: HTMLDivElement;
let mounted: ReturnType<typeof mount> | null = null;

function render(props: Record<string, unknown>): void {
	flushSync(() => {
		mounted = mount(SongViewer, {
			target: host,
			props: { song, preferences: defaultUserPreferences, onPinChange: async () => true, ...props }
		});
	});
}

function press(button: HTMLButtonElement): void {
	flushSync(() =>
		button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
	);
}

beforeEach(() => {
	host = document.createElement('div');
	document.body.append(host);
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
	if (mounted) flushSync(() => unmount(mounted!));
	mounted = null;
	host.remove();
	localStorage.clear();
	vi.unstubAllGlobals();
});

describe('PRES-001: el visor y sus iconos de presentación', () => {
	it('C13: «play» aparece inmediatamente después del zoom y usa el color del tema', () => {
		const start = vi.fn();
		render({ presentationAction: { kind: 'start', onClick: start } });
		const zoom = host.querySelector('.viewer-zoom-control');
		const action = zoom?.nextElementSibling;
		expect(action?.classList.contains('viewer-presentation-control')).toBe(true);
		const button = action?.querySelector('button');
		expect(button?.getAttribute('aria-label')).toMatch(/presentaci[oó]n/i);
		expect(button?.getAttribute('aria-pressed')).toBeNull();
		expect(button?.querySelector('svg')?.getAttribute('stroke')).toBe('currentColor');
		press(button!);
		expect(start).toHaveBeenCalledTimes(1);
	});

	it('C13 y C10: el mando queda junto a la lupa y los botones flotantes solo en el controlador', () => {
		const end = vi.fn();
		const advance = vi.fn();
		const toggle = vi.fn();
		render({
			presentationEndAction: end,
			presentationAdvanceAction: { onClick: advance, disabled: false },
			presentationAction: { kind: 'control', pressed: true, onClick: toggle }
		});
		const zoom = host.querySelector('.viewer-zoom-control');
		const remote = zoom?.nextElementSibling?.querySelector<HTMLButtonElement>('button');
		const endButton = host.querySelector<HTMLButtonElement>('.viewer-presentation-fab-end');
		const advanceButton = host.querySelector<HTMLButtonElement>('.viewer-presentation-fab-advance');
		expect(remote?.getAttribute('aria-label')).toBe('Controlar presentación');
		expect(remote?.getAttribute('aria-pressed')).toBe('true');
		expect(remote?.querySelector('svg')?.getAttribute('stroke')).toBe('currentColor');
		expect(endButton?.getAttribute('aria-label')).toBe('Terminar presentación');
		expect(advanceButton?.getAttribute('aria-label')).toBe('Avanzar presentación');
		expect(advanceButton?.disabled).toBe(false);
		expect(host.querySelector('.toolbar button[aria-label="Terminar presentación"]')).toBeNull();
		press(endButton!);
		expect(end).toHaveBeenCalledOnce();
		press(advanceButton!);
		expect(advance).toHaveBeenCalledOnce();
		press(remote!);
		expect(toggle).toHaveBeenCalledOnce();
		flushSync(() => unmount(mounted!));
		mounted = null;
		host.replaceChildren();
		render({ presentationAction: { kind: 'control', pressed: false, onClick: toggle } });
		expect(host.querySelector('.viewer-presentation-fab-end')).toBeNull();
		expect(host.querySelector('.viewer-presentation-fab-advance')).toBeNull();
		expect(
			host
				.querySelector<HTMLButtonElement>(
					'.viewer-presentation-control button[aria-label="Controlar presentación"]'
				)
				?.getAttribute('aria-pressed')
		).toBe('false');
	});

	it('C13: los iconos play y mando son distintos y siguen currentColor', () => {
		flushSync(() => {
			mounted = mount(Icon, { target: host, props: { name: 'play' } });
		});
		const play = host.querySelector('svg');
		const playShape = play?.innerHTML;
		expect(play?.getAttribute('stroke')).toBe('currentColor');
		flushSync(() => unmount(mounted!));
		mounted = null;
		host.replaceChildren();
		flushSync(() => {
			mounted = mount(Icon, { target: host, props: { name: 'remote' } });
		});
		const remote = host.querySelector('svg');
		expect(remote?.getAttribute('stroke')).toBe('currentColor');
		expect(remote?.innerHTML).not.toBe(playShape);
	});

	it('C03, C08 y C09: avisa al entrar en el visor con el estado efectivo de la canción', async () => {
		const onViewStateChange = vi.fn<(view: PresentationView) => void>();
		render({
			onViewStateChange,
			song: { ...song, pinnedTone: 2, pinnedNotation: 'solfege', pinnedChorusMode: 'expanded' }
		});
		await vi.waitFor(() => expect(onViewStateChange).toHaveBeenCalled(), { timeout: 5000 });
		expect(onViewStateChange.mock.lastCall?.[0]).toMatchObject({
			semitones: 2,
			notation: 'solfege',
			chorusMode: 'expanded',
			zoom: 100
		});
		flushSync(() => unmount(mounted!));
		mounted = null;
		host.replaceChildren();
		onViewStateChange.mockClear();
		render({
			onViewStateChange,
			song: { ...song, content: '{title: Presentada}\n[D]Texto editado' }
		});
		await vi.waitFor(() => expect(onViewStateChange).toHaveBeenCalled(), { timeout: 5000 });
		const lyrics = [...host.querySelectorAll('.row .lyrics')]
			.map((piece) => piece.textContent ?? '')
			.join('')
			.replace(/\s+/g, ' ')
			.trim();
		expect(lyrics).toContain('Texto editado');
		expect(lyrics).not.toContain('Estribillo');
	});

	it('C04: comunica el desplazamiento del visor para seguirlo en otra anchura', async () => {
		const onViewStateChange = vi.fn<(view: PresentationView) => void>();
		render({ onViewStateChange });
		await vi.waitFor(() => expect(host.querySelector('.chord-sheet')).not.toBeNull(), {
			timeout: 5000
		});
		const viewer = host.querySelector<HTMLElement>('.viewer');
		expect(viewer).not.toBeNull();
		Object.defineProperties(viewer!, {
			scrollTop: { configurable: true, value: 120 },
			scrollHeight: { configurable: true, value: 500 },
			clientHeight: { configurable: true, value: 200 }
		});
		viewer!.dispatchEvent(new Event('scroll', { bubbles: true }));
		await vi.waitFor(
			() => expect(onViewStateChange.mock.lastCall?.[0].scroll.fallbackRatio).toBeCloseTo(0.4),
			{ timeout: 5000 }
		);
	});

	it('C01, C06 y C07: la pantalla usa la vista recibida sin mostrar ni guardar controles', async () => {
		localStorage.setItem('chordrrific-viewer-zoom', '125');
		render({
			presentationOnly: true,
			presentationView: { ...presentedView, query: 'Estribillo' }
		});
		await vi.waitFor(() => expect(host.textContent).toContain('Estribillo'), { timeout: 5000 });
		expect(host.querySelector('.toolbar')).toBeNull();
		expect(host.querySelector('.chorus-toggle')).toBeNull();
		expect(host.querySelector('.viewer-presentation-control')).toBeNull();
		expect(host.querySelector('.chord-sheet')?.getAttribute('style')).toContain(
			'--viewer-zoom: 1.5'
		);
		expect(host.querySelector('.search-highlight')?.textContent).toBe('Estribillo');
		expect(localStorage.getItem('chordrrific-viewer-zoom')).toBe('125');
	});
});
