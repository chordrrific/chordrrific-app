// @vitest-environment jsdom

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CarouselChordPicker from '../../src/lib/components/CarouselChordPicker.svelte';

let host: HTMLDivElement;
let picker: ReturnType<typeof mount>;
let onSelect: ReturnType<typeof vi.fn<(chord: string) => void>>;

function option(page: string, label: string): HTMLButtonElement {
	const match = [...host.querySelectorAll<HTMLButtonElement>(`[data-tour="${page}"] button`)].find(
		(button) => button.textContent?.trim() === label
	);
	if (!match) throw new Error(`No se encontró ${label} en ${page}`);
	return match;
}

function click(button: HTMLButtonElement, detail: number): void {
	flushSync(() =>
		button.dispatchEvent(
			new MouseEvent('click', {
				bubbles: true,
				cancelable: true,
				detail,
				clientX: 120,
				clientY: 250
			})
		)
	);
}

function doubleClickSpecial(): void {
	click(option('chord-root-page', 'C'), 0);
	const special = option('chord-quality-page', 'Especial');
	click(special, 1);
	click(special, 2);
}

function activeStep(): string | undefined {
	return host
		.querySelector('[data-tour="chord-levels"] [aria-current="step"]')
		?.textContent?.trim();
}

beforeEach(() => {
	vi.useFakeTimers();
	HTMLDialogElement.prototype.showModal = function () {
		this.setAttribute('open', '');
	};
	HTMLDialogElement.prototype.close = function () {
		this.removeAttribute('open');
	};
	host = document.createElement('div');
	document.body.append(host);
	onSelect = vi.fn<(chord: string) => void>();
	flushSync(() => {
		picker = mount(CarouselChordPicker, {
			target: host,
			props: { notation: 'symbol', onSelect, onCancel: vi.fn() }
		});
	});
});

afterEach(() => {
	flushSync(() => unmount(picker));
	host.remove();
	vi.useRealTimers();
});

describe('CHORD-001: excepción de la Calidad Especial', () => {
	it('C08: la doble pulsación en Especial avanza sin insertar ni elegir Extensión', () => {
		doubleClickSpecial();
		expect(activeStep()).toBe('Extensión');
		expect(onSelect).not.toHaveBeenCalled();
		expect(option('chord-extension-page', 'dim').getAttribute('aria-pressed')).toBe('false');
		vi.advanceTimersByTime(351);
		flushSync();
		expect(activeStep()).toBe('Extensión');
		expect(onSelect).not.toHaveBeenCalled();
	});

	it('C09: aceptar sin Extensión después de la doble pulsación inserta C', () => {
		doubleClickSpecial();
		click(host.querySelector<HTMLButtonElement>('[data-tour="chord-accept"]')!, 0);
		expect(onSelect).toHaveBeenCalledExactlyOnceWith('C');
	});

	it('C09: elegir dim después de la doble pulsación inserta Cdim', () => {
		doubleClickSpecial();
		click(option('chord-extension-page', 'dim'), 0);
		click(host.querySelector<HTMLButtonElement>('[data-tour="chord-accept"]')!, 0);
		expect(onSelect).toHaveBeenCalledExactlyOnceWith('Cdim');
	});
});
