import { flushSync, mount, unmount } from 'svelte';
import { get } from 'svelte/store';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import PresenterPage from '../../src/routes/app/present/[id]/+page.svelte';
import type { PageData } from '../../src/routes/app/present/[id]/$types.js';
import type { PresentationSnapshot } from '../../src/lib/client/presentation-network.js';
import { defaultUserPreferences } from '../../src/lib/core/user-preferences.js';
import { locale } from '../../src/lib/client/i18n.js';
import { notifications, toasts } from '../../src/lib/client/notifications.js';

const presentation: PresentationSnapshot = {
	id: 'presentation-fullscreen-test',
	songId: null,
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
	appliedRevision: 0,
	displayTabId: null,
	displayConnected: false,
	controllerTabId: null,
	controlEpoch: 0,
	expiresAt: '2026-12-29T00:00:00.000Z'
};

let host: HTMLDivElement;
let mounted: ReturnType<typeof mount> | null = null;
let originalRequestFullscreen: PropertyDescriptor | undefined;
let originalFullscreenEnabled: PropertyDescriptor | undefined;
let originalFullscreenElement: PropertyDescriptor | undefined;

function render(): void {
	flushSync(() => {
		mounted = mount(PresenterPage, {
			target: host,
			props: { data: { presentation, user: defaultUserPreferences } as unknown as PageData }
		});
	});
}

function supportFullscreen(requestFullscreen: () => Promise<void>): void {
	Object.defineProperty(HTMLElement.prototype, 'requestFullscreen', {
		configurable: true,
		value: requestFullscreen
	});
	Object.defineProperty(document, 'fullscreenEnabled', { configurable: true, value: true });
}

beforeEach(() => {
	host = document.createElement('div');
	document.body.append(host);
	sessionStorage.clear();
	locale.set('es');
	toasts.set([]);
	notifications.set([]);
	originalRequestFullscreen = Object.getOwnPropertyDescriptor(
		HTMLElement.prototype,
		'requestFullscreen'
	);
	originalFullscreenEnabled = Object.getOwnPropertyDescriptor(document, 'fullscreenEnabled');
	originalFullscreenElement = Object.getOwnPropertyDescriptor(document, 'fullscreenElement');
	vi.stubGlobal(
		'fetch',
		vi.fn(() => new Promise<Response>(() => undefined))
	);
});

afterEach(() => {
	if (mounted) flushSync(() => unmount(mounted!));
	mounted = null;
	host.remove();
	sessionStorage.clear();
	toasts.set([]);
	notifications.set([]);
	if (originalRequestFullscreen)
		Object.defineProperty(HTMLElement.prototype, 'requestFullscreen', originalRequestFullscreen);
	else Reflect.deleteProperty(HTMLElement.prototype, 'requestFullscreen');
	if (originalFullscreenEnabled)
		Object.defineProperty(document, 'fullscreenEnabled', originalFullscreenEnabled);
	else Reflect.deleteProperty(document, 'fullscreenEnabled');
	if (originalFullscreenElement)
		Object.defineProperty(document, 'fullscreenElement', originalFullscreenElement);
	else Reflect.deleteProperty(document, 'fullscreenElement');
	vi.unstubAllGlobals();
});

describe('PRES-001-C14 a C16: pantalla completa en la presentación', () => {
	it('C14: muestra un botón accesible en la pantalla presentadora incluso sin canción', () => {
		supportFullscreen(vi.fn(async () => {}));
		render();
		const screen = host.querySelector('.presentation-screen');
		const button = screen?.querySelector<HTMLButtonElement>('.presentation-fullscreen-button');
		expect(button?.getAttribute('aria-label')).toMatch(/pantalla completa/i);
		expect(button?.type).toBe('button');
		expect(host.querySelectorAll('.presentation-fullscreen-button')).toHaveLength(1);
	});

	it('C15: solicita pantalla completa para la presentación, oculta el botón y lo recupera al salir', () => {
		let fullscreenElement: Element | null = null;
		const requestFullscreen = vi.fn(async () => {});
		supportFullscreen(requestFullscreen);
		Object.defineProperty(document, 'fullscreenElement', {
			configurable: true,
			get: () => fullscreenElement
		});
		render();
		const screen = host.querySelector<HTMLElement>('.presentation-screen')!;
		flushSync(() =>
			screen.querySelector<HTMLButtonElement>('.presentation-fullscreen-button')!.click()
		);
		expect(requestFullscreen).toHaveBeenCalledOnce();
		expect(requestFullscreen.mock.contexts[0]).toBe(screen);
		fullscreenElement = screen;
		flushSync(() => document.dispatchEvent(new Event('fullscreenchange')));
		expect(screen.querySelector('.presentation-fullscreen-button')).toBeNull();
		fullscreenElement = null;
		flushSync(() => document.dispatchEvent(new Event('fullscreenchange')));
		expect(screen.querySelector('.presentation-fullscreen-button')).not.toBeNull();
		expect(get(toasts)).toEqual([]);
	});

	it('C16: oculta el botón si el navegador no ofrece requestFullscreen', () => {
		Object.defineProperty(HTMLElement.prototype, 'requestFullscreen', {
			configurable: true,
			value: undefined
		});
		Object.defineProperty(document, 'fullscreenEnabled', { configurable: true, value: true });
		render();
		expect(host.querySelector('.presentation-fullscreen-button')).toBeNull();
	});

	it('C16: oculta el botón si el navegador deshabilita pantalla completa', () => {
		supportFullscreen(vi.fn(async () => {}));
		Object.defineProperty(document, 'fullscreenEnabled', { configurable: true, value: false });
		render();
		expect(host.querySelector('.presentation-fullscreen-button')).toBeNull();
	});

	it('C16: si el navegador rechaza la petición, conserva el botón y muestra la notificación existente', async () => {
		supportFullscreen(
			vi.fn(async () => {
				throw new Error('Denegado');
			})
		);
		render();
		flushSync(() =>
			host.querySelector<HTMLButtonElement>('.presentation-fullscreen-button')!.click()
		);
		await vi.waitFor(() =>
			expect(host.querySelector('.notification-toast.error-kind[role="alert"]')).not.toBeNull()
		);
		expect(host.querySelector('.presentation-fullscreen-button')).not.toBeNull();
		expect(get(toasts)[0]?.durationMs).toBe(6000);
		expect(get(notifications)).toEqual([]);
	});
});
