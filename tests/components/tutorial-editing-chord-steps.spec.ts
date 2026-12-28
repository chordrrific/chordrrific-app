// @vitest-environment jsdom

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { locale } from '../../src/lib/client/i18n.js';
import type { Song, SongTemplate } from '../../src/lib/client/types.js';
import { defaultUserPreferences } from '../../src/lib/core/user-preferences.js';
import TutorialManager from '../../src/lib/components/TutorialManager.svelte';
import AppPage from '../../src/routes/app/+page.svelte';
import type { PageData } from '../../src/routes/app/$types.js';

await import('chordsheetjs');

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
	content: `{title: ${id.toUpperCase()}}\n[C]Línea\n[G]Otra`,
	createdAt: '2026-12-22T00:00:00.000Z',
	updatedAt: '2026-12-22T00:00:00.000Z',
	importedAt: null,
	tags: [],
	collections: []
}));
const templates: SongTemplate[] = [
	{ id: 'template-1', ownerId: 'user-a', title: 'Modelo', content: '{title: Modelo}\nLínea' }
];

const VP = { x: 60, y: 150, width: 500, height: 400 };
const PAGES = {
	'chord-root-page': { left: 0, width: 500 },
	'chord-quality-page': { left: 500, width: 500 },
	'chord-extension-page': { left: 1000, width: 500 },
	'chord-bass-page': { left: 1500, width: 500 }
};

let host: HTMLDivElement;
let page: ReturnType<typeof mount> | null = null;
let tourPage: ReturnType<typeof mount> | null = null;

function translateX(element: Element | null): number {
	for (let node = element; node; node = node.parentElement) {
		const transform = (node as HTMLElement).style?.transform ?? '';
		const pixels = /translateX\((-?[\d.]+)px\)/.exec(transform);
		if (pixels) return Number(pixels[1]);
		const percent = /translateX\((-?[\d.]+)%\)/.exec(transform);
		if (percent) return (Number(percent[1]) / 100) * VP.width;
	}
	return 0;
}

function rectFor(el: Element): DOMRect {
	const tag = el.tagName;
	if (tag === 'DIALOG') return new DOMRect(40, 40, 640, 560);
	if (el.classList.contains('driver-popover')) {
		const style = (el as HTMLElement).style;
		const left = Number.parseFloat(style.left) || 0;
		const top = Number.parseFloat(style.top) || 0;
		return new DOMRect(left, top, 360, 180);
	}
	for (const [name, pageBox] of Object.entries(PAGES)) {
		const pageEl = el.closest(`[data-tour="${name}"]`);
		if (pageEl) {
			const shift = translateX(pageEl.querySelector('.carousel-track') ?? pageEl);
			return new DOMRect(VP.x + pageBox.left + shift, VP.y, pageBox.width, VP.height);
		}
	}
	if (el.classList.contains('carousel-viewport'))
		return new DOMRect(VP.x, VP.y, VP.width, VP.height);
	if (el.classList.contains('carousel-track')) {
		const shift = translateX(el);
		return new DOMRect(VP.x + shift, VP.y, VP.width * 4, VP.height);
	}
	return new DOMRect(0, 0, 160, 40);
}

function installGeometry(): void {
	Element.prototype.getBoundingClientRect = function (this: Element): DOMRect {
		return rectFor(this);
	};
	Element.prototype.getClientRects = function (this: Element): DOMRectList {
		return [rectFor(this)] as unknown as DOMRectList;
	};
	for (const prop of ['offsetWidth', 'clientWidth'] as const) {
		Object.defineProperty(Element.prototype, prop, {
			configurable: true,
			get(this: Element): number {
				return Math.round(rectFor(this).width);
			}
		});
	}
	for (const prop of ['offsetHeight', 'clientHeight'] as const) {
		Object.defineProperty(Element.prototype, prop, {
			configurable: true,
			get(this: Element): number {
				return Math.round(rectFor(this).height);
			}
		});
	}
	const originalGetComputedStyle = window.getComputedStyle.bind(window);
	const overflowFor = (element: Element, property: string): string | null => {
		if (property !== 'overflow' && property !== 'overflowX' && property !== 'overflowY')
			return null;
		if (element.classList.contains('carousel-viewport')) return 'hidden';
		if (element.classList.contains('dialog-body')) return 'auto';
		return null;
	};
	window.getComputedStyle = ((element: Element, pseudo?: string | null) => {
		const style = originalGetComputedStyle(element, pseudo);
		return new Proxy(style, {
			get(target, property) {
				const forced = overflowFor(element, String(property));
				if (forced) return forced;
				const value = Reflect.get(target, property) as unknown;
				if (typeof value !== 'function') return value;
				const original = value as (...args: unknown[]) => unknown;
				return (...args: unknown[]) => {
					if (property === 'getPropertyValue') {
						const forcedMethod = overflowFor(element, String(args[0]));
						if (forcedMethod) return forcedMethod;
					}
					return original.apply(target, args);
				};
			}
		}) as CSSStyleDeclaration;
	}) as typeof window.getComputedStyle;
	Element.prototype.scrollIntoView = () => {};
}

async function renderPage(userId = 'user-a'): Promise<void> {
	host = document.createElement('div');
	document.body.append(host);
	const data = {
		user: { ...defaultUserPreferences, id: userId, isAdmin: false, useTrash: false }
	} as unknown as PageData;
	flushSync(() => {
		page = mount(AppPage, { target: host, props: { data } });
		tourPage = mount(TutorialManager, {
			target: document.body,
			props: { userId, language: 'es', isAdmin: false }
		});
	});
	await vi.waitFor(() => expect(host.querySelectorAll('.song-card')).toHaveLength(2));
}

function closePage(): void {
	if (tourPage) flushSync(() => unmount(tourPage!));
	tourPage = null;
	if (page) flushSync(() => unmount(page!));
	page = null;
	host?.remove();
}

function sleep(ms: number): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, ms));
}

async function press(selector: string): Promise<void> {
	const button = host.querySelector<HTMLButtonElement>(selector);
	if (!button) throw new Error(`No se encontró el botón ${selector}`);
	flushSync(() => button.click());
	await sleep(20);
}

function clickOption(selector: string): void {
	const element = document.querySelector<HTMLElement>(selector);
	if (!element) throw new Error(`No se encontró la opción ${selector}`);
	flushSync(() =>
		element.dispatchEvent(
			new MouseEvent('click', {
				bubbles: true,
				cancelable: true,
				detail: 1,
				clientX: 300,
				clientY: 300
			})
		)
	);
}

function tourTitle(): string {
	return document.querySelector('.driver-popover-title')?.textContent?.trim() ?? '';
}

function activeTab(): string {
	return (
		document.querySelector('[data-tour="chord-levels"] button.active')?.textContent?.trim() ?? ''
	);
}

function stageHoleWidth(): number {
	const d = document.querySelector('.driver-overlay path')?.getAttribute('d') ?? '';
	const afterOuter = d.split(/Z/i)[1] ?? '';
	const match = /M(-?[\d.]+),(-?[\d.]+)\s+h(-?[\d.]+)\s+a(-?[\d.]+)/.exec(afterOuter);
	if (!match) return -1;
	return Math.abs(Number(match[3])) + 2 * Math.abs(Number(match[4]));
}

async function waitForTitle(title: string): Promise<void> {
	await vi.waitFor(() => expect(tourTitle()).toBe(title), { timeout: 15000 });
}

async function next(): Promise<void> {
	const before = tourTitle();
	await vi.waitFor(
		() => {
			const button = document.querySelector<HTMLButtonElement>('.driver-popover-next-btn');
			expect(button).not.toBeNull();
			expect(button?.disabled).toBe(false);
		},
		{ timeout: 15000 }
	);
	const button = document.querySelector<HTMLButtonElement>('.driver-popover-next-btn');
	if (!button) throw new Error('Sin botón Siguiente en el recorrido');
	flushSync(() => button.click());
	await vi.waitFor(() => expect(tourTitle()).not.toBe(before), { timeout: 15000 });
	await sleep(30);
}

async function startEditingTour(): Promise<void> {
	await vi.waitFor(() => expect(document.querySelector('.driver-checklist-panel')).not.toBeNull(), {
		timeout: 15000
	});
	const item = [
		...document.querySelectorAll<HTMLButtonElement>('.driver-checklist-item-trigger')
	].find((button) => button.textContent?.includes('Edición de canciones'));
	if (!item) throw new Error('No se encontró la sección Edición de canciones');
	flushSync(() => item.click());
	await waitForTitle('Modo asistente');
}

async function walkToRootStep(): Promise<void> {
	await startEditingTour();
	for (let index = 0; index < 13; index += 1) await next();
	await press('[data-tour="open-chord-picker"]');
	await waitForTitle('Partes del acorde');
	await next();
	await waitForTitle('Raíz');
}

function installStorage(): void {
	const store = new Map<string, string>();
	vi.stubGlobal('localStorage', {
		get length(): number {
			return store.size;
		},
		clear: () => store.clear(),
		getItem: (key: string) => store.get(key) ?? null,
		key: (index: number) => [...store.keys()][index] ?? null,
		removeItem: (key: string) => store.delete(key),
		setItem: (key: string, value: string) => store.set(key, String(value))
	});
}

beforeEach(() => {
	installStorage();
	locale.set('es');
	window.history.replaceState({}, '', '/app');
	installGeometry();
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
});

describe('TUT-003: pasos del selector de acordes en el recorrido de edición', () => {
	it('C01: al elegir la raíz se muestra el paso Calidad con su página, sin saltar a Extensión', async () => {
		await renderPage();
		await walkToRootStep();
		clickOption('[data-tour="chord-root-page"] button:nth-child(1)');
		await waitForTitle('Calidad');
		expect(activeTab()).toBe('Calidad');
		await sleep(500);
		expect(stageHoleWidth()).toBeGreaterThanOrEqual(300);
	});

	it('C02: al elegir la calidad se muestra el paso Extensión con su página', async () => {
		await renderPage();
		await walkToRootStep();
		clickOption('[data-tour="chord-root-page"] button:nth-child(1)');
		await waitForTitle('Calidad');
		expect(activeTab()).toBe('Calidad');
		await sleep(500);
		clickOption('[data-tour="chord-quality-page"] button:nth-child(1)');
		await waitForTitle('Extensión');
		expect(activeTab()).toBe('Extensión');
		await sleep(500);
		expect(stageHoleWidth()).toBeGreaterThanOrEqual(300);
	});

	it('C03: Extensión, Bajo y Aceptar se alcanzan en orden sin atasques', async () => {
		await renderPage();
		await walkToRootStep();
		clickOption('[data-tour="chord-root-page"] button:nth-child(1)');
		await waitForTitle('Calidad');
		await sleep(500);
		clickOption('[data-tour="chord-quality-page"] button:nth-child(1)');
		await waitForTitle('Extensión');
		await sleep(500);
		clickOption('[data-tour="chord-extension-page"] .extension-choices button');
		await waitForTitle('Bajo opcional');
		await sleep(300);
		clickOption('[data-tour="chord-bass"]');
		await waitForTitle('Nota del bajo');
		await sleep(300);
		clickOption('[data-tour="chord-bass-page"] .note-choices button');
		await waitForTitle('Aceptar o cancelar');
		await sleep(300);
		clickOption('[data-tour="chord-accept"]');
		await vi.waitFor(() => expect(document.querySelector('.driver-popover')).toBeNull());
	});
});
