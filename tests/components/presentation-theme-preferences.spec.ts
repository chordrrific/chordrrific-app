import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import PresenterPage from '../../src/routes/app/present/[id]/+page.svelte';
import type { PageData } from '../../src/routes/app/present/[id]/$types.js';
import type { PresentationSnapshot } from '../../src/lib/client/presentation-network.js';
import type { Song } from '../../src/lib/client/types.js';
import { defaultUserPreferences } from '../../src/lib/core/user-preferences.js';
import { cloneViewerStyles, selectThemePreset } from '../../src/lib/core/viewer-styles.js';
import { locale } from '../../src/lib/client/i18n.js';

const song: Song = {
	id: 'presentation-preferences-song',
	title: 'Prueba',
	content: '{title: Prueba}\n{copyright: Autor}\n[C]Letra',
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

const hidden = { ...defaultUserPreferences, copyrightPosition: 'hidden' as const };
const initial = {
	id: 'presentation-preferences-test',
	songId: song.id,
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
		zoom: 100,
		query: '',
		scroll: { blockId: null, offsetRatio: 0, fallbackRatio: 0 },
		themeMode: 'dark'
	},
	visualPreferences: hidden,
	revision: 1,
	appliedRevision: 0,
	displayTabId: null,
	displayConnected: false,
	controllerTabId: 'controller-a',
	controlEpoch: 1,
	expiresAt: '2026-12-30T00:00:00.000Z'
} as PresentationSnapshot;

class FakeEventSource {
	static latest: FakeEventSource | null = null;
	onmessage: ((event: MessageEvent<string>) => void) | null = null;
	onerror: (() => void) | null = null;
	constructor() {
		FakeEventSource.latest = this;
	}
	addEventListener(): void {}
	close(): void {}
	emit(snapshot: PresentationSnapshot): void {
		this.onmessage?.(new MessageEvent('message', { data: JSON.stringify(snapshot) }));
	}
}

let host: HTMLDivElement;
let mounted: ReturnType<typeof mount> | null = null;
let originalFullscreenElement: PropertyDescriptor | undefined;

function render(): void {
	flushSync(() => {
		mounted = mount(PresenterPage, {
			target: host,
			props: {
				data: { presentation: initial, user: defaultUserPreferences } as unknown as PageData
			}
		});
	});
}

async function emit(snapshot: PresentationSnapshot): Promise<void> {
	await vi.waitFor(() => expect(FakeEventSource.latest).not.toBeNull());
	flushSync(() => FakeEventSource.latest!.emit(snapshot));
}

beforeEach(() => {
	host = document.createElement('div');
	document.body.append(host);
	localStorage.clear();
	sessionStorage.clear();
	locale.set('es');
	FakeEventSource.latest = null;
	originalFullscreenElement = Object.getOwnPropertyDescriptor(document, 'fullscreenElement');
	document.documentElement.dataset.theme = 'light';
	document.documentElement.style.removeProperty('--theme-light-accent');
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
	vi.stubGlobal(
		'fetch',
		vi.fn(async (input: RequestInfo | URL) => {
			const url = String(input);
			if (url.includes('/api/songs/')) return Response.json(song);
			if (url.endsWith('/claim')) return Response.json(initial);
			return Response.json({});
		})
	);
});

afterEach(() => {
	if (mounted) flushSync(() => unmount(mounted!));
	mounted = null;
	host.remove();
	localStorage.clear();
	sessionStorage.clear();
	document.documentElement.dataset.theme = 'light';
	document.documentElement.style.removeProperty('--theme-light-accent');
	if (originalFullscreenElement)
		Object.defineProperty(document, 'fullscreenElement', originalFullscreenElement);
	else Reflect.deleteProperty(document, 'fullscreenElement');
	vi.unstubAllGlobals();
});

describe('PRES-002: pantalla de presentación', () => {
	it('C01 y C02: aplica preferencias visuales y colores nuevos al recibir un snapshot', async () => {
		render();
		await vi.waitFor(() => expect(host.textContent).toContain('Letra'), { timeout: 5000 });
		expect(host.querySelector('.copyright')).toBeNull();
		const styles = cloneViewerStyles(defaultUserPreferences.viewerStyles);
		styles.light = selectThemePreset(styles.light, 'light', 'violet');
		const updated = {
			...initial,
			revision: 2,
			visualPreferences: { ...hidden, copyrightPosition: 'top', viewerStyles: styles }
		} as PresentationSnapshot;
		await emit(updated);
		await vi.waitFor(() =>
			expect(host.querySelector('.copyright')?.textContent).toContain('Autor')
		);
		expect(document.documentElement.style.getPropertyValue('--theme-light-accent')).toBe(
			styles.light.palette.accent
		);
		expect(document.documentElement.dataset.theme).toBe('dark');
	});

	it('C03 a C06: hereda y sigue el modo del Visor hasta elegir uno local, que sobrevive a recargar', async () => {
		localStorage.setItem('chordrrific-theme', 'light');
		render();
		await vi.waitFor(() => expect(document.documentElement.dataset.theme).toBe('dark'));
		const button = host.querySelector<HTMLButtonElement>('.presentation-theme-button');
		expect(button?.getAttribute('aria-label')).toMatch(/modo claro/i);
		expect(button?.querySelector('svg')).not.toBeNull();
		Object.defineProperty(document, 'fullscreenElement', {
			configurable: true,
			value: host.querySelector('.presentation-screen')
		});
		flushSync(() => document.dispatchEvent(new Event('fullscreenchange')));
		expect(button?.isConnected).toBe(true);
		await emit({ ...initial, revision: 2, view: { ...initial.view, themeMode: 'light' } });
		await vi.waitFor(() => expect(document.documentElement.dataset.theme).toBe('light'));
		await emit({ ...initial, revision: 3, view: { ...initial.view, themeMode: 'dark' } });
		await vi.waitFor(() => expect(document.documentElement.dataset.theme).toBe('dark'));
		localStorage.setItem('chordrrific-theme', 'dark');
		flushSync(() => button!.click());
		expect(document.documentElement.dataset.theme).toBe('light');
		expect(localStorage.getItem('chordrrific-theme')).toBe('dark');
		await emit({ ...initial, revision: 4, view: { ...initial.view, themeMode: 'dark' } });
		expect(document.documentElement.dataset.theme).toBe('light');
		flushSync(() => unmount(mounted!));
		mounted = null;
		host.replaceChildren();
		document.documentElement.dataset.theme = 'dark';
		render();
		await vi.waitFor(() => expect(document.documentElement.dataset.theme).toBe('light'));
	});
});
