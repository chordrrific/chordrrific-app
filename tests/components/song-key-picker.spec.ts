// @vitest-environment jsdom

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CarouselChordPicker from '../../src/lib/components/CarouselChordPicker.svelte';

let host: HTMLDivElement;
let picker: ReturnType<typeof mount>;
let onSelect: ReturnType<typeof vi.fn<(value: string) => void>>;

function button(page: string, label: string): HTMLButtonElement {
	const match = [...host.querySelectorAll<HTMLButtonElement>(`[data-tour="${page}"] button`)].find(
		(candidate) => candidate.textContent?.trim() === label
	);
	if (!match) throw new Error(`No se encontró ${label} en ${page}`);
	return match;
}

function click(target: HTMLElement, detail = 1): void {
	flushSync(() =>
		target.dispatchEvent(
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
	onSelect = vi.fn<(value: string) => void>();
	const props = { mode: 'key' as const, notation: 'symbol' as const, onSelect, onCancel: vi.fn() };
	flushSync(() => {
		picker = mount(CarouselChordPicker, { target: host, props });
	});
});

afterEach(() => {
	flushSync(() => unmount(picker));
	host.remove();
	vi.useRealTimers();
});

describe('KEY-002: carrusel en modo tonalidad', () => {
	it('C04: ofrece solo Raíz y Calidad Mayor/Menor, sin Bajo ni extensiones', () => {
		expect(host.querySelector('h2')?.textContent).toBe('Insertar tonalidad');
		expect(
			[...host.querySelectorAll('[data-tour="chord-levels"] button')].map((item) =>
				item.textContent?.trim()
			)
		).toEqual(['Raíz', 'Calidad']);
		expect(button('chord-quality-page', 'Mayor')).toBeTruthy();
		expect(button('chord-quality-page', 'Menor')).toBeTruthy();
		expect(host.textContent).not.toContain('Especial');
		expect(host.querySelector('[data-tour="chord-extension-page"]')).toBeNull();
		expect(host.querySelector('[data-tour="chord-bass"]')).toBeNull();
	});

	it('C05: pulsación simple avanza y aceptar Menor entrega solo la tonalidad', () => {
		click(button('chord-root-page', 'G'));
		expect(activeStep()).toBe('Raíz');
		vi.advanceTimersByTime(351);
		flushSync();
		expect(activeStep()).toBe('Calidad');
		click(button('chord-quality-page', 'Menor'));
		vi.advanceTimersByTime(351);
		flushSync();
		expect(activeStep()).toBe('Calidad');
		click(host.querySelector<HTMLButtonElement>('[data-tour="chord-accept"]')!);
		expect(onSelect).toHaveBeenCalledExactlyOnceWith('Gm');
	});

	it('C05: doble pulsación en Raíz confirma Mayor sin avanzar', () => {
		const root = button('chord-root-page', 'G');
		click(root);
		click(root);
		expect(onSelect).toHaveBeenCalledExactlyOnceWith('G');
		expect(activeStep()).toBe('Raíz');
		vi.advanceTimersByTime(351);
		flushSync();
		expect(activeStep()).toBe('Raíz');
	});

	it('C05: doble pulsación en Calidad confirma Menor sin paso posterior', () => {
		click(button('chord-root-page', 'G'), 0);
		const minor = button('chord-quality-page', 'Menor');
		click(minor);
		click(minor);
		expect(onSelect).toHaveBeenCalledExactlyOnceWith('Gm');
		expect(activeStep()).toBe('Calidad');
	});
});
