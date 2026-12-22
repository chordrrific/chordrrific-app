// @vitest-environment jsdom

import { flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { locale, t } from '../../src/lib/client/i18n.js';
import type { Song, SongTemplate } from '../../src/lib/client/types.js';
import { defaultUserPreferences } from '../../src/lib/core/user-preferences.js';
import AppPage from '../../src/routes/app/+page.svelte';
import type { PageData } from '../../src/routes/app/$types.js';

const pins = {
	pinnedTone: null,
	pinnedNotation: null,
	pinnedInstrument: null,
	pinnedChorusMode: null,
	pinnedChordsMode: null,
	pinnedChordsSize: null,
	pinnedChordsRows: null,
	pinnedChordsScrollGlow: null
} as const;

const songs: Song[] = ['a', 'b'].map((id) => ({
	...pins,
	id,
	title: id.toUpperCase(),
	content: `{title: ${id.toUpperCase()}}\nLínea`,
	createdAt: '2026-12-22T00:00:00.000Z',
	updatedAt: '2026-12-22T00:00:00.000Z',
	importedAt: null,
	tags: [],
	collections: []
}));
const templates: SongTemplate[] = [
	{ id: 'template-1', ownerId: 'user-a', title: 'Modelo', content: '{title: Modelo}\nLínea' }
];

let host: HTMLDivElement;
let page: ReturnType<typeof mount> | null = null;

async function renderPage(userId = 'user-a'): Promise<void> {
	host = document.createElement('div');
	document.body.append(host);
	const data = {
		user: { ...defaultUserPreferences, id: userId, isAdmin: false, useTrash: false }
	} as unknown as PageData;
	flushSync(() => {
		page = mount(AppPage, { target: host, props: { data } });
	});
	await vi.waitFor(() => expect(host.querySelectorAll('.song-card')).toHaveLength(2));
}

function closePage(): void {
	if (page) flushSync(() => unmount(page!));
	page = null;
	host?.remove();
}

async function press(selector: string): Promise<void> {
	const button = host.querySelector<HTMLButtonElement>(selector);
	if (!button) throw new Error(`No se encontró el botón ${selector}`);
	flushSync(() => button.click());
	await tick();
}

async function openForEdit(id: string): Promise<void> {
	await press(`.song-card[data-song-id="${id}"] [data-tour="card-edit"]`);
	await vi.waitFor(() => expect(host.querySelector('[data-tour="song-editor"]')).not.toBeNull());
}

function selectedMode(): 'assistant' | 'text' {
	const text = host.querySelector<HTMLButtonElement>('[data-tour="text-tab"]');
	if (!text) throw new Error('No se encontró la pestaña Modo texto');
	return text.getAttribute('aria-selected') === 'true' ? 'text' : 'assistant';
}

async function chooseText(): Promise<void> {
	await press('[data-tour="text-tab"]');
	expect(selectedMode()).toBe('text');
}

async function discardIfAsked(): Promise<void> {
	if (host.querySelector('.unsaved-choice-actions'))
		await press('.unsaved-choice-actions button.danger');
}

beforeEach(() => {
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
	Range.prototype.getClientRects = () => document.createElement('span').getClientRects();
	Range.prototype.getBoundingClientRect = () => new DOMRect();
	Object.defineProperty(document, 'fonts', {
		configurable: true,
		value: { ready: Promise.resolve() }
	});
	HTMLDialogElement.prototype.showModal = function () {
		this.setAttribute('open', '');
	};
	HTMLDialogElement.prototype.close = function () {
		this.removeAttribute('open');
	};
	vi.stubGlobal(
		'fetch',
		vi.fn(async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
			const path = String(input);
			const method = init?.method ?? 'GET';
			if (path === '/api/songs' && method === 'GET') return Response.json(songs);
			if (path === '/api/collections' && method === 'GET') return Response.json([]);
			if (path === '/api/templates' && method === 'GET') return Response.json(templates);
			if (path.startsWith('/api/songs/') && method === 'PATCH') return Response.json(songs[0]);
			throw new Error(`Solicitud inesperada: ${method} ${path}`);
		})
	);
});

afterEach(() => {
	closePage();
	vi.unstubAllGlobals();
	localStorage.clear();
});

describe('EDIT-001: recordar el modo del editor', () => {
	it('C01: la primera edición abre Modo asistente', async () => {
		await renderPage();
		await openForEdit('a');
		expect(selectedMode()).toBe('assistant');
	});

	it('C02: cambiar de canción conserva la última pestaña elegida en ambos sentidos', async () => {
		await renderPage();
		await openForEdit('a');
		await chooseText();
		await press(`.song-dialog-title button[aria-label="${t('es', 'nextSong')}"]`);
		await discardIfAsked();
		expect(selectedMode()).toBe('text');
		await press(`.song-dialog-title button[aria-label="${t('es', 'previousSong')}"]`);
		await discardIfAsked();
		expect(selectedMode()).toBe('text');
		await press('[data-tour="editor-modes"] button:first-child');
		await press(`.song-dialog-title button[aria-label="${t('es', 'nextSong')}"]`);
		await discardIfAsked();
		expect(selectedMode()).toBe('assistant');
	});

	it('C03: salir al visor, volver y abrir otra canción conserva Modo texto', async () => {
		await renderPage();
		await openForEdit('a');
		await chooseText();
		await press('[data-tour="song-mode-switch"]');
		await discardIfAsked();
		await press('[data-tour="song-mode-switch"]');
		expect(selectedMode()).toBe('text');
		await press('[data-tour="song-close"]');
		await discardIfAsked();
		await openForEdit('b');
		expect(selectedMode()).toBe('text');
	});

	it('C03: guardar y volver a editar conserva Modo texto', async () => {
		await renderPage();
		await openForEdit('a');
		await chooseText();
		await press('form.song-edit-form .dialog-actions-main button.primary');
		await vi.waitFor(() => expect(host.querySelector('.song-viewer')).not.toBeNull());
		await press('[data-tour="song-mode-switch"]');
		expect(selectedMode()).toBe('text');
	});

	it('C04: recarga y nueva entrada recuperan la elección de cada cuenta', async () => {
		await renderPage();
		await openForEdit('a');
		await chooseText();
		closePage();
		await renderPage();
		await openForEdit('b');
		expect(selectedMode()).toBe('text');
		closePage();
		await renderPage('user-b');
		await openForEdit('a');
		expect(selectedMode()).toBe('assistant');
		closePage();
		await renderPage();
		await openForEdit('a');
		expect(selectedMode()).toBe('text');
		await press('[data-tour="editor-modes"] button:first-child');
		closePage();
		await renderPage();
		await openForEdit('a');
		expect(selectedMode()).toBe('assistant');
	});

	it('C05: canciones nuevas y plantillas usan y actualizan la misma elección', async () => {
		await renderPage();
		await openForEdit('a');
		await chooseText();
		await press('[data-tour="song-close"]');
		await discardIfAsked();
		await press('[data-tour="new-song"]');
		await press('[data-tour="empty-template"]');
		expect(selectedMode()).toBe('text');
		await press('[data-tour="song-close"]');
		await discardIfAsked();
		await press('[data-tour="new-song"]');
		await vi.waitFor(() => expect(host.textContent).toContain('Modelo'));
		await press('#user-templates-panel .template-title');
		expect(selectedMode()).toBe('text');
		await press('[data-tour="song-close"]');
		await discardIfAsked();
		await press('[data-tour="new-song"]');
		await press('#user-templates-panel button[aria-label="Editar: Modelo"]');
		expect(selectedMode()).toBe('text');
		await press('[data-tour="editor-modes"] button:first-child');
		await press('[data-tour="song-close"]');
		await discardIfAsked();
		await openForEdit('b');
		expect(selectedMode()).toBe('assistant');
	});

	it('C06: los cambios temporales del tutorial se restauran sin guardar otra elección', async () => {
		await renderPage();
		await openForEdit('a');
		await chooseText();
		flushSync(() =>
			window.dispatchEvent(
				new CustomEvent('chordrrific:tutorial-editor-mode', { detail: { mode: 'assistant' } })
			)
		);
		await tick();
		expect(selectedMode()).toBe('assistant');
		flushSync(() =>
			window.dispatchEvent(
				new CustomEvent('chordrrific:tutorial-editor-mode', { detail: { mode: 'restore' } })
			)
		);
		await tick();
		expect(selectedMode()).toBe('text');
		closePage();
		await renderPage();
		await openForEdit('b');
		expect(selectedMode()).toBe('text');
	});
});
