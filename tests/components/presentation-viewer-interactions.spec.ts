import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import SongViewer from '../../src/lib/components/SongViewer.svelte';
import type { Song } from '../../src/lib/client/types.js';
import { defaultUserPreferences } from '../../src/lib/core/user-preferences.js';

const song: Song = {
	id: 'interaction-song',
	title: 'Prueba',
	content: '{title: Prueba}\n[C]Primera línea\n[D]Segunda línea',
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

function touch(viewer: HTMLElement, type: string, y: number): void {
	const event = new Event(type, { bubbles: true });
	Object.defineProperty(event, type === 'touchend' ? 'changedTouches' : 'touches', {
		value: [{ identifier: 1, clientY: y }]
	});
	flushSync(() => viewer.dispatchEvent(event));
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
	vi.useRealTimers();
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
});

describe('PRES-001 C17, C21, C23 y C24: controles del Visor', () => {
	it('C17: coloca la lupa en el borde visible con ambas variantes de la barra', () => {
		vi.stubGlobal('innerWidth', 390);
		vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
			this: HTMLElement
		) {
			if (this.closest('.viewer-zoom-control') && this.tagName === 'BUTTON')
				return new DOMRect(320, 40, 40, 40);
			return new DOMRect();
		});
		for (const action of [
			{ kind: 'start', onClick: vi.fn() },
			{ kind: 'control', pressed: true, onClick: vi.fn() }
		]) {
			render({ presentationAction: action });
			flushSync(() =>
				host.querySelector<HTMLButtonElement>('.viewer-zoom-control button')?.click()
			);
			const popover = host.querySelector<HTMLElement>('.viewer-zoom-control .viewer-zoom-popover');
			expect(popover?.style.position).toBe('fixed');
			expect(popover?.style.right).toBe('8px');
			expect(Number.parseFloat(popover?.style.top ?? '')).toBeGreaterThanOrEqual(80);
			flushSync(() => unmount(mounted!));
			mounted = null;
			host.replaceChildren();
		}
	});

	it('C18: en el Visor la lupa se cierra fuera y con Escape, pero no con scroll', () => {
		render({});
		const zoom = host.querySelector<HTMLButtonElement>('.viewer-zoom-control button');
		flushSync(() => zoom?.click());
		expect(host.querySelector('.viewer-zoom-popover')).not.toBeNull();
		flushSync(() =>
			host.querySelector('.viewer')?.dispatchEvent(new Event('scroll', { bubbles: true }))
		);
		expect(host.querySelector('.viewer-zoom-popover')).not.toBeNull();
		flushSync(() => document.body.dispatchEvent(new Event('pointerdown', { bubbles: true })));
		expect(host.querySelector('.viewer-zoom-popover')).toBeNull();
		flushSync(() => zoom?.click());
		flushSync(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })));
		expect(host.querySelector('.viewer-zoom-popover')).toBeNull();
	});

	it('C21: el botón pide un paso sin mover el scroll del Visor', () => {
		const advance = vi.fn();
		render({
			presentationAction: { kind: 'control', pressed: true, onClick: vi.fn() },
			presentationAdvanceAction: { onClick: advance, disabled: false }
		});
		const viewer = host.querySelector<HTMLElement>('.viewer');
		if (!viewer) throw new Error('Falta el Visor');
		viewer.scrollTop = 90;
		flushSync(() =>
			host.querySelector<HTMLButtonElement>('.viewer-presentation-fab-advance')?.click()
		);
		expect(advance).toHaveBeenCalledOnce();
		expect(viewer.scrollTop).toBe(90);
	});

	it('C23: una secuencia de rueda al final avanza una vez; otra secuencia da otro paso', () => {
		const advance = vi.fn();
		render({
			presentationAction: { kind: 'control', pressed: true, onClick: vi.fn() },
			presentationAdvanceAction: { onClick: advance, disabled: false }
		});
		const viewer = host.querySelector<HTMLElement>('.viewer');
		if (!viewer) throw new Error('Falta el Visor');
		Object.defineProperties(viewer, {
			scrollTop: { configurable: true, value: 300, writable: true },
			scrollHeight: { configurable: true, value: 500 },
			clientHeight: { configurable: true, value: 200 }
		});
		vi.useFakeTimers();
		flushSync(() => viewer.dispatchEvent(new WheelEvent('wheel', { bubbles: true, deltaY: 80 })));
		flushSync(() => viewer.dispatchEvent(new WheelEvent('wheel', { bubbles: true, deltaY: 80 })));
		expect(advance).toHaveBeenCalledTimes(1);
		vi.advanceTimersByTime(350);
		flushSync(() => viewer.dispatchEvent(new WheelEvent('wheel', { bubbles: true, deltaY: 80 })));
		expect(advance).toHaveBeenCalledTimes(2);
		viewer.scrollTop = 200;
		flushSync(() => viewer.dispatchEvent(new WheelEvent('wheel', { bubbles: true, deltaY: 80 })));
		expect(advance).toHaveBeenCalledTimes(2);
	});

	it('C24: un deslizamiento táctil hacia arriba al final avanza; toque o gesto inverso no', () => {
		const advance = vi.fn();
		render({
			presentationAction: { kind: 'control', pressed: true, onClick: vi.fn() },
			presentationAdvanceAction: { onClick: advance, disabled: false }
		});
		const viewer = host.querySelector<HTMLElement>('.viewer');
		if (!viewer) throw new Error('Falta el Visor');
		Object.defineProperties(viewer, {
			scrollTop: { configurable: true, value: 300, writable: true },
			scrollHeight: { configurable: true, value: 500 },
			clientHeight: { configurable: true, value: 200 }
		});
		touch(viewer, 'touchstart', 200);
		touch(viewer, 'touchend', 200);
		touch(viewer, 'touchstart', 100);
		touch(viewer, 'touchend', 180);
		expect(advance).not.toHaveBeenCalled();
		touch(viewer, 'touchstart', 200);
		touch(viewer, 'touchend', 100);
		expect(advance).toHaveBeenCalledOnce();
		expect(viewer.scrollTop).toBe(300);
	});
});
