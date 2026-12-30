import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import PresenterPage from '../../src/routes/app/present/[id]/+page.svelte';
import type { PageData } from '../../src/routes/app/present/[id]/$types.js';
import type { PresentationSnapshot } from '../../src/lib/client/presentation-network.js';
import type { Song } from '../../src/lib/client/types.js';
import { defaultUserPreferences } from '../../src/lib/core/user-preferences.js';
import { locale } from '../../src/lib/client/i18n.js';

const song: Song = {
	id: 'display-controls-song',
	title: 'Prueba',
	content: '{title: Prueba}\n[C]Primera línea',
	createdAt: '2026-12-29T00:00:00.000Z',
	updatedAt: '2026-12-29T00:00:00.000Z',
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

function snapshot(
	id = 'display-controls-session',
	zoom = 120,
	songId: string | null = song.id
): PresentationSnapshot {
	return {
		id,
		songId,
		view: {
			semitones: 0,
			notation: 'symbol',
			instrument: 'guitar',
			chorusMode: 'label',
			referenceModes: {},
			chordsMode: 'hidden',
			chordsSize: 100,
			chordsRows: 0,
			chordsScrollGlow: true,
			zoom,
			query: '',
			scroll: { blockId: null, offsetRatio: 0, fallbackRatio: 0 }
		},
		revision: 1,
		appliedRevision: 0,
		displayTabId: null,
		displayConnected: false,
		controllerTabId: 'controller-a',
		controlEpoch: 1,
		expiresAt: '2026-12-30T00:00:00.000Z'
	};
}

class FakeEventSource {
	static latest: FakeEventSource | null = null;
	onmessage: ((event: MessageEvent<string>) => void) | null = null;
	onerror: (() => void) | null = null;
	private endedListeners: Array<() => void> = [];
	constructor() {
		FakeEventSource.latest = this;
	}
	addEventListener(type: string, listener: () => void): void {
		if (type === 'ended') this.endedListeners.push(listener);
	}
	close(): void {}
	emit(next: PresentationSnapshot): void {
		this.onmessage?.(new MessageEvent('message', { data: JSON.stringify(next) }));
	}
	end(): void {
		for (const listener of this.endedListeners) listener();
	}
}

let host: HTMLDivElement;
let mounted: ReturnType<typeof mount> | null = null;
let currentSnapshot: PresentationSnapshot;
let currentSong: Song;
let fetchMock: ReturnType<typeof vi.fn<(input: RequestInfo | URL) => Promise<Response>>>;

async function render(next = snapshot()): Promise<void> {
	currentSnapshot = next;
	flushSync(() => {
		mounted = mount(PresenterPage, {
			target: host,
			props: { data: { presentation: next, user: defaultUserPreferences } as unknown as PageData }
		});
	});
	await vi.waitFor(() => expect(FakeEventSource.latest).not.toBeNull());
	if (next.songId)
		await vi.waitFor(() => expect(host.querySelector('.chord-sheet')).not.toBeNull());
}

async function receive(next: PresentationSnapshot): Promise<void> {
	currentSnapshot = next;
	flushSync(() => FakeEventSource.latest?.emit(next));
	await vi.waitFor(() => expect(host.querySelector('.presentation-screen')).not.toBeNull());
}

function displayedZoom(): string | null {
	return host.querySelector('.chord-sheet')?.getAttribute('style') ?? null;
}

function displayedLyrics(): string {
	return [...host.querySelectorAll('.row .lyrics')]
		.map((piece) => piece.textContent ?? '')
		.join('')
		.replace(/\s+/g, ' ')
		.trim();
}

function openZoom(): HTMLInputElement {
	flushSync(() => host.querySelector<HTMLButtonElement>('.presentation-zoom-button')?.click());
	const input = host.querySelector<HTMLInputElement>('.viewer-zoom-popover input[type="range"]');
	if (!input) throw new Error('No se abrió el control Tamaño del texto');
	return input;
}

function chooseZoom(input: HTMLInputElement, value: number): void {
	flushSync(() => {
		input.value = String(value);
		input.dispatchEvent(new Event('input', { bubbles: true }));
	});
}

beforeEach(() => {
	host = document.createElement('div');
	document.body.append(host);
	currentSnapshot = snapshot();
	currentSong = song;
	FakeEventSource.latest = null;
	locale.set('es');
	localStorage.clear();
	sessionStorage.clear();
	vi.stubGlobal('EventSource', FakeEventSource);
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
	fetchMock = vi.fn(async (input: RequestInfo | URL): Promise<Response> => {
		const path = String(input);
		if (path.startsWith('/api/songs/')) return Response.json(currentSong);
		if (path.endsWith('/claim')) return Response.json(currentSnapshot);
		if (path.endsWith('/applied') || path.endsWith('/leave')) return Response.json({ ok: true });
		throw new Error(`Solicitud inesperada: ${path}`);
	});
	vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
	if (mounted) flushSync(() => unmount(mounted!));
	mounted = null;
	host.remove();
	localStorage.clear();
	sessionStorage.clear();
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
});

describe('CP-04, CP-05 y CP-07 a CP-11: pantalla de presentación', () => {
	it('CP-04: al terminar la sesión intenta cerrar la pestaña', async () => {
		const close = vi.spyOn(window, 'close').mockImplementation(() => undefined);
		await render(snapshot('close-session', 120, null));
		flushSync(() => FakeEventSource.latest?.end());
		expect(close).toHaveBeenCalledOnce();
	});

	it('CP-05: si la pestaña sigue abierta, informa del fin sin error de conexión', async () => {
		vi.spyOn(window, 'close').mockImplementation(() => undefined);
		await render(snapshot('manual-tab', 120, null));
		flushSync(() => FakeEventSource.latest?.end());
		await vi.waitFor(() => expect(host.textContent).toContain('La presentación ha terminado'));
		expect(host.textContent).not.toContain('Se ha perdido la conexión');
	});

	it('CP-07: la lupa aparece junto al modo de color sin canción y sigue al controlador', async () => {
		await render(snapshot('following-session', 120, null));
		const theme = host.querySelector('.presentation-theme-button');
		const zoom = host.querySelector<HTMLButtonElement>('.presentation-zoom-button');
		expect(theme?.nextElementSibling).toBe(zoom);
		expect(zoom?.getAttribute('aria-label')).toBe('Tamaño del texto: 120%');
		await receive({
			...currentSnapshot,
			songId: song.id,
			revision: 2,
			view: { ...currentSnapshot.view, zoom: 145 }
		});
		await vi.waitFor(() => expect(displayedZoom()).toContain('--viewer-zoom: 1.45'), {
			timeout: 5000
		});
		expect(openZoom().value).toBe('145');
	});

	it('CP-08: la lupa reutiliza intervalo y restablecimiento sin cambiar el Visor', async () => {
		localStorage.setItem('chordrrific-viewer-zoom', '125');
		await render();
		const input = openZoom();
		expect([input.min, input.max, input.step]).toEqual(['50', '250', '5']);
		chooseZoom(input, 175);
		await vi.waitFor(() => expect(displayedZoom()).toContain('--viewer-zoom: 1.75'));
		expect(host.querySelector('.viewer-zoom-value')?.textContent).toBe('175%');
		expect(localStorage.getItem('chordrrific-viewer-zoom')).toBe('125');
		expect(fetchMock.mock.calls.some(([path]) => /\/commands|\/control/.test(String(path)))).toBe(
			false
		);
		flushSync(() => host.querySelector<HTMLButtonElement>('.viewer-zoom-reset')?.click());
		await vi.waitFor(() => expect(displayedZoom()).toContain('--viewer-zoom: 1'));
		expect(host.querySelector('.viewer-zoom-value')?.textContent).toBe('100%');
	});

	it('CP-09: el ajuste local sobrevive a nuevos cambios de canción y tamaño del controlador', async () => {
		await render();
		chooseZoom(openZoom(), 175);
		await vi.waitFor(() => expect(displayedZoom()).toContain('--viewer-zoom: 1.75'));
		currentSong = { ...song, content: '{title: Prueba}\n[D]Segunda línea' };
		await receive({ ...currentSnapshot, revision: 2, view: { ...currentSnapshot.view, zoom: 90 } });
		await vi.waitFor(() => expect(displayedLyrics()).toContain('Segunda línea'), { timeout: 5000 });
		expect(displayedZoom()).toContain('--viewer-zoom: 1.75');
		expect(
			host.querySelector<HTMLInputElement>('.viewer-zoom-popover input[type="range"]')?.value
		).toBe('175');
	});

	it('CP-10: una sesión nueva comienza siguiendo el tamaño del controlador', async () => {
		await render(snapshot('first-session', 120));
		chooseZoom(openZoom(), 175);
		flushSync(() => unmount(mounted!));
		mounted = null;
		host.replaceChildren();
		FakeEventSource.latest = null;
		await render(snapshot('second-session', 135));
		await vi.waitFor(() => expect(displayedZoom()).toContain('--viewer-zoom: 1.35'));
		expect(openZoom().value).toBe('135');
	});

	it('CP-11: recargar la misma sesión recupera solo el ajuste local', async () => {
		await render(snapshot('reload-session', 120));
		chooseZoom(openZoom(), 175);
		flushSync(() => unmount(mounted!));
		mounted = null;
		host.replaceChildren();
		FakeEventSource.latest = null;
		await render(snapshot('reload-session', 95));
		await vi.waitFor(() => expect(displayedZoom()).toContain('--viewer-zoom: 1.75'));
		expect(openZoom().value).toBe('175');
		expect(currentSnapshot.view.zoom).toBe(95);
	});

	it('C18: la lupa se cierra fuera, con Escape y al volver a pulsarla, pero no con scroll', async () => {
		await render();
		const input = openZoom();
		chooseZoom(input, 175);
		flushSync(() => input.dispatchEvent(new Event('pointerdown', { bubbles: true })));
		expect(host.querySelector('.presentation-zoom-popover')).not.toBeNull();
		flushSync(() =>
			host
				.querySelector('.presentation-screen .viewer')
				?.dispatchEvent(new Event('scroll', { bubbles: true }))
		);
		expect(host.querySelector('.presentation-zoom-popover')).not.toBeNull();
		flushSync(() => document.body.dispatchEvent(new Event('pointerdown', { bubbles: true })));
		expect(host.querySelector('.presentation-zoom-popover')).toBeNull();
		expect(openZoom().value).toBe('175');
		flushSync(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })));
		expect(host.querySelector('.presentation-zoom-popover')).toBeNull();
		openZoom();
		flushSync(() => host.querySelector<HTMLButtonElement>('.presentation-zoom-button')?.click());
		expect(host.querySelector('.presentation-zoom-popover')).toBeNull();
	});

	it('C27: el final desplazable añade un tercio de pantalla sin cambiar el tamaño del paso', async () => {
		await render();
		const viewer = host.querySelector<HTMLElement>('.presentation-screen .viewer');
		const tail = host.querySelector<HTMLElement>('.presentation-screen .presentation-scroll-tail');
		expect(tail?.getAttribute('aria-hidden')).toBe('true');
		expect(tail?.getAttribute('style')).toContain('calc(100dvh / 3)');
		expect(viewer).not.toBeNull();
		Object.defineProperties(viewer!, {
			scrollHeight: { configurable: true, value: 2300 },
			clientHeight: { configurable: true, value: 900 }
		});
		const anchor = { blockId: null, offsetRatio: 0, fallbackRatio: 0.1 };
		await receive({
			...currentSnapshot,
			revision: 2,
			view: { ...currentSnapshot.view, scroll: { ...anchor, advanceSteps: 1 } }
		});
		await vi.waitFor(() => expect(viewer!.scrollTop).toBe(590));
		await receive({
			...currentSnapshot,
			revision: 3,
			view: { ...currentSnapshot.view, scroll: { ...anchor, advanceSteps: 4 } }
		});
		await vi.waitFor(() => expect(viewer!.scrollTop).toBe(1400));
	});

	it('C21 y C22: aplica pasos con la altura visible de la pantalla y se detiene al final', async () => {
		await render();
		const viewer = host.querySelector<HTMLElement>('.presentation-screen .viewer');
		expect(viewer).not.toBeNull();
		Object.defineProperties(viewer!, {
			scrollHeight: { configurable: true, value: 2000 },
			clientHeight: { configurable: true, value: 800 }
		});
		const anchor = { blockId: null, offsetRatio: 0, fallbackRatio: 0.125 };
		await receive({
			...currentSnapshot,
			revision: 2,
			view: { ...currentSnapshot.view, scroll: { ...anchor, advanceSteps: 1 } }
		});
		await vi.waitFor(() => expect(viewer!.scrollTop).toBe(550));
		await receive({
			...currentSnapshot,
			revision: 3,
			view: { ...currentSnapshot.view, scroll: { ...anchor, advanceSteps: 3 } }
		});
		await vi.waitFor(() => expect(viewer!.scrollTop).toBe(1200));
		await receive({
			...currentSnapshot,
			revision: 4,
			view: { ...currentSnapshot.view, zoom: 175 }
		});
		await vi.waitFor(() => expect(viewer!.scrollTop).toBe(1200));
	});
});
