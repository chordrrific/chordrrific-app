import { flushSync, mount, unmount } from 'svelte';
import { get } from 'svelte/store';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AppPage from '../../src/routes/app/+page.svelte';
import type { PageData } from '../../src/routes/app/$types.js';
import type { Song } from '../../src/lib/client/types.js';
import type { PresentationSnapshot } from '../../src/lib/client/presentation-network.js';
import { defaultUserPreferences } from '../../src/lib/core/user-preferences.js';
import { locale } from '../../src/lib/client/i18n.js';
import { notifications, toasts } from '../../src/lib/client/notifications.js';

const song: Song = {
	id: 'end-control-song',
	title: 'Prueba',
	content: '{title: Prueba}\n[C]Texto',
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

const activePresentation: PresentationSnapshot = {
	id: 'end-control-session',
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
		scroll: { blockId: null, offsetRatio: 0, fallbackRatio: 0 }
	},
	revision: 1,
	appliedRevision: 1,
	displayTabId: 'screen-a',
	displayConnected: true,
	controllerTabId: null,
	controlEpoch: 0,
	expiresAt: '2026-12-30T00:00:00.000Z'
};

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
	end(): void {
		for (const listener of this.endedListeners) listener();
	}
}

let host: HTMLDivElement;
let mounted: ReturnType<typeof mount> | null = null;
let currentPresentation: PresentationSnapshot | null;
let deleteFails: boolean;
let fetchMock: ReturnType<
	typeof vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>
>;

async function openViewer(): Promise<void> {
	flushSync(() =>
		(host.querySelector<HTMLButtonElement>('.song-card-title-button') as HTMLButtonElement).click()
	);
	await vi.waitFor(() => expect(host.querySelector('.song-viewer')).not.toBeNull());
}

async function renderPage(): Promise<void> {
	const data = {
		user: { ...defaultUserPreferences, id: 'end-control-user', isAdmin: false, useTrash: false }
	} as unknown as PageData;
	flushSync(() => {
		mounted = mount(AppPage, { target: host, props: { data } });
	});
	await vi.waitFor(() => expect(host.querySelector('.song-card-title-button')).not.toBeNull());
	await openViewer();
	await vi.waitFor(() => expect(host.querySelector('.viewer-zoom-control')).not.toBeNull());
	if (currentPresentation)
		await vi.waitFor(() =>
			expect(host.querySelector('button[aria-label="Controlar presentación"]')).not.toBeNull()
		);
}

beforeEach(() => {
	host = document.createElement('div');
	document.body.append(host);
	currentPresentation = null;
	deleteFails = false;
	FakeEventSource.latest = null;
	locale.set('es');
	localStorage.clear();
	sessionStorage.clear();
	notifications.set([]);
	toasts.set([]);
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
	fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
		const path = String(input);
		const method = init?.method ?? 'GET';
		if (path === '/api/songs' && method === 'GET') return Response.json([song]);
		if (path === '/api/collections' && method === 'GET') return Response.json([]);
		if (path === '/api/presentations' && method === 'GET')
			return Response.json(currentPresentation);
		if (path === '/api/presentations/end-control-session' && method === 'DELETE') {
			if (deleteFails) return Response.json({ message: 'No se pudo terminar' }, { status: 503 });
			currentPresentation = null;
			return Response.json({ ok: true });
		}
		if (path === '/api/notifications' && method === 'POST')
			return Response.json({
				id: 'error-1',
				kind: 'error',
				title: 'Error',
				body: 'No se pudo terminar'
			});
		throw new Error(`Solicitud inesperada: ${method} ${path}`);
	});
	vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
	if (mounted) flushSync(() => unmount(mounted!));
	mounted = null;
	host.remove();
	notifications.set([]);
	toasts.set([]);
	localStorage.clear();
	sessionStorage.clear();
	vi.unstubAllGlobals();
});

describe('CP-01 a CP-03 y CP-06: control para terminar la presentación', () => {
	it('CP-01: conserva Abrir presentación después de Tamaño del texto sin sesión', async () => {
		await renderPage();
		const zoom = host.querySelector('.viewer-zoom-control');
		const action = zoom?.nextElementSibling;
		expect(action?.classList.contains('viewer-presentation-control')).toBe(true);
		expect(action?.querySelector('button')?.getAttribute('aria-label')).toBe('Abrir presentación');
		expect(
			host.querySelector('.song-dialog-header button[aria-label="Terminar presentación"]')
		).toBeNull();
	});

	it('CP-02: el icono tachado ocupa el lugar de Abrir, seguido del mando', async () => {
		currentPresentation = activePresentation;
		await renderPage();
		const zoom = host.querySelector('.viewer-zoom-control');
		const endControl = zoom?.nextElementSibling;
		const remoteControl = endControl?.nextElementSibling;
		expect(endControl?.classList.contains('viewer-presentation-control')).toBe(true);
		expect(endControl?.querySelector('button')?.getAttribute('aria-label')).toBe(
			'Terminar presentación'
		);
		expect(endControl?.querySelectorAll('svg path').length).toBeGreaterThan(1);
		expect(remoteControl?.querySelector('button')?.getAttribute('aria-label')).toBe(
			'Controlar presentación'
		);
		expect(
			host.querySelector('.song-dialog-header button[aria-label="Terminar presentación"]')
		).toBeNull();
	});

	it('CP-03: terminar envía DELETE y restablece Abrir presentación', async () => {
		currentPresentation = activePresentation;
		await renderPage();
		flushSync(() =>
			host
				.querySelector<HTMLButtonElement>(
					'.viewer-presentation-control button[aria-label="Terminar presentación"]'
				)
				?.click()
		);
		await vi.waitFor(() =>
			expect(
				host.querySelector('.viewer-presentation-control button')?.getAttribute('aria-label')
			).toBe('Abrir presentación')
		);
		expect(
			fetchMock.mock.calls.some(
				([path, init]) =>
					String(path) === '/api/presentations/end-control-session' && init?.method === 'DELETE'
			)
		).toBe(true);
		expect(host.querySelector('button[aria-label="Controlar presentación"]')).toBeNull();
	});

	it('CP-03: otro Visor vuelve a Abrir presentación al recibir el fin de sesión', async () => {
		currentPresentation = activePresentation;
		await renderPage();
		flushSync(() => FakeEventSource.latest?.end());
		await vi.waitFor(() =>
			expect(
				host.querySelector('.viewer-presentation-control button')?.getAttribute('aria-label')
			).toBe('Abrir presentación')
		);
		expect(host.querySelector('button[aria-label="Controlar presentación"]')).toBeNull();
	});

	it('CP-06: un error conserva la sesión y avisa al usuario', async () => {
		currentPresentation = activePresentation;
		deleteFails = true;
		await renderPage();
		flushSync(() =>
			host
				.querySelector<HTMLButtonElement>(
					'.viewer-presentation-control button[aria-label="Terminar presentación"]'
				)
				?.click()
		);
		await vi.waitFor(() =>
			expect(get(notifications).some((entry) => entry.body === 'No se pudo terminar')).toBe(true)
		);
		expect(
			host.querySelector('.viewer-presentation-control button[aria-label="Terminar presentación"]')
		).not.toBeNull();
		expect(currentPresentation?.id).toBe(activePresentation.id);
	});
});
