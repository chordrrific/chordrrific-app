// @vitest-environment jsdom

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import TutorialManager from '../../src/lib/components/TutorialManager.svelte';
import { tutorialStorageKey } from '../../src/lib/client/tutorial-progress.js';

type Scenario = 'start' | 'remote' | 'controlling' | 'empty';

const spanish = [
	['Visor', 'Modo presentación y control'],
	[
		'Iniciar presentación',
		'«Abrir presentación» inicia una sesión de presentación en otra pestaña. Si ya hay una sesión, aquí aparece «Controlar presentación».'
	],
	[
		'Presentación',
		'En la pantalla de presentación puedes cambiar a «Pantalla completa», ajustar el tamaño del texto y alternar entre modo claro/oscuro.'
	],
	[
		'Controlador',
		'En otro dispositivo, desde la misma cuenta, abre una canción y pulsa «Controlar presentación» para cambiar la canción, los ajustes o el desplazamiento.'
	],
	[
		'Cambiar controlador',
		'Si pulsas «Controlar presentación» desde un nuevo dispositivo, este tomará el control sustituyendo al anterior.'
	],
	[
		'Terminar presentación',
		'Pulsa «Terminar presentación» desde el controlador activo para finalizar la sesión de presentación.'
	],
	[
		'Estado',
		'El indicador junto a «Controlar presentación» indica si la presentación está desconectada, tiene un cambio pendiente o está actualizada.'
	],
	[
		'Avanzar',
		'«Avanzar presentación» permite desplazar la misma hacia abajo. También puedes usar la rueda o deslizar cuando el visor ya está al final de la canción.'
	],
	[
		'Dejar de controlar',
		'Puedes desactivar «Controlar presentación» temporalmente y volverlo a activar, la presentación conservará su último estado mientras tanto.'
	]
] as const;

const english = [
	['Viewer', 'Presentation mode and control'],
	[
		'Start presentation',
		'“Open presentation” starts a presentation session in another tab. If a session already exists, “Control presentation” appears here.'
	],
	[
		'Presentation',
		'On the presentation display, you can switch to “Full screen”, adjust the text size and switch between light and dark modes.'
	],
	[
		'Controller',
		'On another device, using the same account, open a song and select “Control presentation” to change the song, settings or scroll position.'
	],
	[
		'Switch controller',
		'If you select “Control presentation” on a new device, it takes control from the previous one.'
	],
	[
		'End presentation',
		'Select “End presentation” on the active controller to end the presentation session.'
	],
	[
		'Status',
		'The indicator beside “Control presentation” shows whether the presentation is disconnected, has a pending change or is up to date.'
	],
	[
		'Advance',
		'“Advance presentation” lets you scroll the presentation down. You can also use the wheel or swipe when the Viewer is already at the end of the song.'
	],
	[
		'Stop controlling',
		'You can turn off “Control presentation” temporarily and turn it on again; meanwhile, the presentation keeps its last state.'
	]
] as const;

let fixture: HTMLDivElement;
let mountHost: HTMLDivElement;
let mounted: ReturnType<typeof mount> | null;
let actionClick = vi.fn((event: Event) => event.preventDefault());
let openCount: number;

function dialog(scenario: Exclude<Scenario, 'empty'>): HTMLDivElement {
	const element = document.createElement('div');
	element.dataset.tour = 'song-dialog';
	const close = document.createElement('button');
	close.dataset.tour = 'song-close';
	close.addEventListener('click', () => element.remove());
	const viewer = document.createElement('div');
	viewer.className = 'song-viewer';
	const control = document.createElement('div');
	control.className = 'viewer-presentation-control';
	const button = document.createElement('button');
	button.setAttribute(
		'aria-label',
		scenario === 'start' ? 'Abrir presentación' : 'Controlar presentación'
	);
	button.addEventListener('click', actionClick);
	control.append(button);
	if (scenario !== 'start') {
		const status = document.createElement('span');
		status.className = 'presentation-status';
		status.setAttribute('role', 'img');
		status.setAttribute('aria-label', 'Cambio mostrado en la pantalla');
		control.append(status);
	}
	viewer.append(control);
	if (scenario === 'controlling') {
		for (const name of ['end', 'advance']) {
			const floating = document.createElement('button');
			floating.className = `viewer-presentation-fab-${name}`;
			floating.setAttribute(
				'aria-label',
				name === 'end' ? 'Terminar presentación' : 'Avanzar presentación'
			);
			floating.addEventListener('click', actionClick);
			viewer.append(floating);
		}
	}
	element.append(close, viewer);
	return element;
}

function installStorage(): void {
	const values = new Map<string, string>();
	vi.stubGlobal('localStorage', {
		get length(): number {
			return values.size;
		},
		clear: () => values.clear(),
		getItem: (key: string) => values.get(key) ?? null,
		key: (index: number) => [...values.keys()][index] ?? null,
		removeItem: (key: string) => values.delete(key),
		setItem: (key: string, value: string) => values.set(key, String(value))
	});
}

function prepare(scenario: Scenario, alreadyOpen = false): void {
	fixture = document.createElement('div');
	mountHost = document.createElement('div');
	document.body.append(fixture, mountHost);
	const library = document.createElement('main');
	library.dataset.tour = 'library-main';
	library.dataset.tourReady = 'true';
	library.dataset.tourHasSongs = String(scenario !== 'empty');
	fixture.append(library);
	const newSong = document.createElement('button');
	newSong.dataset.tour = 'new-song';
	fixture.append(newSong);
	if (scenario === 'empty') return;
	const song = document.createElement('button');
	song.className = 'song-card-title-button';
	song.addEventListener('click', () => {
		openCount += 1;
		fixture.append(dialog(scenario));
	});
	library.append(song);
	if (alreadyOpen) fixture.append(dialog(scenario));
}

async function start(language: 'es' | 'en', name: string): Promise<void> {
	flushSync(() => {
		mounted = mount(TutorialManager, {
			target: mountHost,
			props: { userId: 'tour-user', language, isAdmin: false }
		});
	});
	await vi.waitFor(
		() =>
			expect(document.querySelectorAll('.driver-checklist-item-trigger').length).toBeGreaterThan(0),
		{ timeout: 15000 }
	);
	const entry = [
		...document.querySelectorAll<HTMLButtonElement>('.driver-checklist-item-trigger')
	].find((button) => button.textContent?.includes(name));
	expect(entry).toBeDefined();
	flushSync(() => entry?.click());
	await vi.waitFor(() => expect(document.querySelector('.driver-popover-title')).not.toBeNull(), {
		timeout: 15000
	});
}

function title(): string {
	return document.querySelector('.driver-popover-title')?.textContent?.trim() ?? '';
}

function description(): string {
	return document.querySelector('.driver-popover-description')?.textContent?.trim() ?? '';
}

async function next(expected: string): Promise<void> {
	const button = document.querySelector<HTMLButtonElement>('.driver-popover-next-btn');
	expect(button).not.toBeNull();
	flushSync(() => button?.click());
	await vi.waitFor(() => expect(title()).toBe(expected), { timeout: 15000 });
}

beforeEach(() => {
	mounted = null;
	actionClick = vi.fn((event: Event) => event.preventDefault());
	openCount = 0;
	window.history.replaceState({}, '', '/app');
	installStorage();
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
	Element.prototype.getBoundingClientRect = function () {
		return new DOMRect(10, 10, 160, 40);
	};
	Element.prototype.getClientRects = function () {
		return [this.getBoundingClientRect()] as unknown as DOMRectList;
	};
	Element.prototype.scrollIntoView = () => {};
	vi.stubGlobal(
		'fetch',
		vi.fn(async (input: RequestInfo | URL): Promise<Response> => {
			if (String(input) === '/api/collections') return Response.json([]);
			throw new Error(`Solicitud inesperada: ${String(input)}`);
		})
	);
});

afterEach(() => {
	if (mounted) flushSync(() => unmount(mounted!));
	mounted = null;
	fixture?.remove();
	mountHost?.remove();
	localStorage.clear();
	vi.unstubAllGlobals();
});

describe('TUT-004: recorrido de presentación y control', () => {
	it('RP-01 y RP-08: explica todos los pasos sin iniciar ni controlar una sesión', async () => {
		prepare('start');
		await start('es', 'Modo presentación y control');
		await vi.waitFor(() => expect(openCount).toBe(1));
		for (const [index, [stepTitle, stepDescription]] of spanish.entries()) {
			if (index > 0) await next(stepTitle);
			expect(title()).toBe(stepTitle);
			expect(description()).toBe(stepDescription);
			if (index > 0)
				expect(document.querySelector('.driver-active-element')).toBe(
					fixture.querySelector('.viewer-presentation-control button')
				);
		}
		expect(actionClick).not.toHaveBeenCalled();
	});

	it('RP-02: con otra pestaña controladora señala el control y el estado reales', async () => {
		prepare('remote');
		await start('es', 'Modo presentación y control');
		await next('Iniciar presentación');
		expect(document.querySelector('.driver-active-element')).toBe(
			fixture.querySelector('.viewer-presentation-control button')
		);
		for (const [stepTitle] of spanish.slice(2, 7)) await next(stepTitle);
		expect(document.querySelector('.driver-active-element')).toBe(
			fixture.querySelector('.presentation-status')
		);
		await next('Avanzar');
		expect(document.querySelector('.driver-active-element')).toBe(
			fixture.querySelector('.viewer-presentation-control button')
		);
		expect(actionClick).not.toHaveBeenCalled();
	});

	it('RP-03: el Visor controlador señala los botones flotantes de terminar y avanzar', async () => {
		prepare('controlling');
		await start('es', 'Modo presentación y control');
		for (const [stepTitle] of spanish.slice(1, 6)) await next(stepTitle);
		expect(document.querySelector('.driver-active-element')).toBe(
			fixture.querySelector('.viewer-presentation-fab-end')
		);
		await next('Estado');
		await next('Avanzar');
		expect(document.querySelector('.driver-active-element')).toBe(
			fixture.querySelector('.viewer-presentation-fab-advance')
		);
		expect(actionClick).not.toHaveBeenCalled();
	});

	it('RP-04: sin canciones explica el requisito y conserva el recorrido pendiente', async () => {
		prepare('empty');
		await start('es', 'Modo presentación y control');
		expect(title()).toBe('Sin canciones');
		expect(description()).toBe(
			'Crea o importa primero una canción para abrir el visor e iniciar una presentación.'
		);
		flushSync(() => document.querySelector<HTMLButtonElement>('.driver-popover-next-btn')?.click());
		await vi.waitFor(() => expect(document.querySelector('.driver-popover')).toBeNull());
		expect(localStorage.getItem(tutorialStorageKey('tour-user')) ?? '').not.toContain(
			'presentation'
		);
	});

	it('RP-05: al cerrar restaura solo el diálogo abierto por el recorrido', async () => {
		prepare('start');
		await start('es', 'Modo presentación y control');
		expect(openCount).toBe(1);
		flushSync(() =>
			document.querySelector<HTMLButtonElement>('.driver-popover-close-btn')?.click()
		);
		await vi.waitFor(() => expect(fixture.querySelector('[data-tour="song-dialog"]')).toBeNull());
		expect(localStorage.getItem(tutorialStorageKey('tour-user')) ?? '').not.toContain(
			'presentation'
		);
		expect(actionClick).not.toHaveBeenCalled();
	});

	it('RP-05: conserva un diálogo que ya estaba abierto antes del recorrido', async () => {
		prepare('start', true);
		await start('es', 'Modo presentación y control');
		expect(openCount).toBe(0);
		flushSync(() =>
			document.querySelector<HTMLButtonElement>('.driver-popover-close-btn')?.click()
		);
		await vi.waitFor(() => expect(document.querySelector('.driver-popover')).toBeNull());
		expect(fixture.querySelector('[data-tour="song-dialog"]')).not.toBeNull();
	});

	it('RP-07: muestra los nueve pasos con la traducción inglesa equivalente', async () => {
		prepare('start');
		await start('en', 'Presentation mode and control');
		for (const [index, [stepTitle, stepDescription]] of english.entries()) {
			if (index > 0) await next(stepTitle);
			expect(description()).toBe(stepDescription);
		}
	});
});
