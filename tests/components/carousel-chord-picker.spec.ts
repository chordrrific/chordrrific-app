// @vitest-environment jsdom

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CarouselChordPicker from '../../src/lib/components/CarouselChordPicker.svelte';

let host: HTMLDivElement;
let picker: ReturnType<typeof mount>;
let onSelect: ReturnType<typeof vi.fn<(chord: string) => void>>;

function button(page: string, label: string): HTMLButtonElement {
	const match = [...host.querySelectorAll<HTMLButtonElement>(`[data-tour="${page}"] button`)].find(
		(candidate) => candidate.textContent?.trim() === label
	);
	if (!match) throw new Error(`No se encontró el botón ${label} en ${page}`);
	return match;
}

function click(target: HTMLElement, detail = 1): void {
	flushSync(() => {
		target.dispatchEvent(
			new MouseEvent('click', {
				bubbles: true,
				cancelable: true,
				detail,
				clientX: 120,
				clientY: 250
			})
		);
	});
}

function activeStep(): string | undefined {
	return host
		.querySelector('[data-tour="chord-levels"] [aria-current="step"]')
		?.textContent?.trim();
}

function advance(): void {
	vi.advanceTimersByTime(351);
	flushSync();
}

function chooseWithKeyboard(page: string, label: string): void {
	click(button(page, label), 0);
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

describe('CHORD-001: finalizar el acorde en cualquier paso', () => {
	it('C01: doble pulsación en Raíz confirma C sin mostrar Calidad', () => {
		const root = button('chord-root-page', 'C');
		click(root);
		expect(root.getAttribute('aria-pressed')).toBe('true');
		expect(activeStep()).toBe('Raíz');
		expect(onSelect).not.toHaveBeenCalled();
		click(root);
		expect(onSelect).toHaveBeenCalledExactlyOnceWith('C');
		expect(activeStep()).toBe('Raíz');
		advance();
		expect(activeStep()).toBe('Raíz');
	});

	it('C02: doble pulsación en Calidad confirma Cm sin mostrar Extensión', () => {
		chooseWithKeyboard('chord-root-page', 'C');
		const minor = button('chord-quality-page', 'Menor');
		click(minor);
		expect(minor.getAttribute('aria-pressed')).toBe('true');
		expect(activeStep()).toBe('Calidad');
		expect(onSelect).not.toHaveBeenCalled();
		click(minor);
		expect(onSelect).toHaveBeenCalledExactlyOnceWith('Cm');
		expect(activeStep()).toBe('Calidad');
		advance();
		expect(activeStep()).toBe('Calidad');
	});

	it('C03: doble pulsación en 7 confirma Cm7 sin Bajo', () => {
		chooseWithKeyboard('chord-root-page', 'C');
		chooseWithKeyboard('chord-quality-page', 'Menor');
		const seventh = button('chord-extension-page', '7');
		click(seventh);
		expect(seventh.getAttribute('aria-pressed')).toBe('true');
		expect(activeStep()).toBe('Extensión');
		expect(onSelect).not.toHaveBeenCalled();
		click(seventh);
		expect(onSelect).toHaveBeenCalledExactlyOnceWith('Cm7');
		expect(activeStep()).toBe('Extensión');
	});

	it('C04: doble pulsación en 7 confirma Cm7 sin mostrar Bajo', () => {
		chooseWithKeyboard('chord-root-page', 'C');
		chooseWithKeyboard('chord-quality-page', 'Menor');
		click(host.querySelector<HTMLElement>('[data-tour="chord-bass"]')!);
		click(button('chord-levels', 'Extensión'), 0);
		const seventh = button('chord-extension-page', '7');
		click(seventh);
		expect(seventh.getAttribute('aria-pressed')).toBe('true');
		expect(activeStep()).toBe('Extensión');
		expect(onSelect).not.toHaveBeenCalled();
		click(seventh);
		expect(onSelect).toHaveBeenCalledExactlyOnceWith('Cm7');
		expect(activeStep()).toBe('Extensión');
		advance();
		expect(activeStep()).toBe('Extensión');
	});

	it('C05: doble pulsación en Bajo confirma C7/G una sola vez', () => {
		chooseWithKeyboard('chord-root-page', 'C');
		chooseWithKeyboard('chord-quality-page', 'Mayor');
		chooseWithKeyboard('chord-extension-page', '7');
		click(host.querySelector<HTMLElement>('[data-tour="chord-bass"]')!);
		const bass = button('chord-bass-page', 'G');
		click(bass);
		expect(bass.getAttribute('aria-pressed')).toBe('true');
		expect(onSelect).not.toHaveBeenCalled();
		click(bass);
		expect(onSelect).toHaveBeenCalledExactlyOnceWith('C7/G');
	});

	it('C06: pulsación simple avanza al terminar 350 ms, sin confirmar', () => {
		click(button('chord-root-page', 'C'));
		expect(activeStep()).toBe('Raíz');
		vi.advanceTimersByTime(349);
		flushSync();
		expect(activeStep()).toBe('Raíz');
		vi.advanceTimersByTime(2);
		flushSync();
		expect(activeStep()).toBe('Calidad');
		expect(onSelect).not.toHaveBeenCalled();
		click(button('chord-quality-page', 'Menor'));
		expect(activeStep()).toBe('Calidad');
		advance();
		expect(activeStep()).toBe('Extensión');
		expect(onSelect).not.toHaveBeenCalled();
		click(host.querySelector<HTMLElement>('[data-tour="chord-bass"]')!);
		click(button('chord-levels', 'Extensión'), 0);
		click(button('chord-extension-page', '7'));
		expect(activeStep()).toBe('Extensión');
		advance();
		expect(activeStep()).toBe('Bajo');
		expect(onSelect).not.toHaveBeenCalled();
	});

	it('C06: clic de teclado avanza inmediatamente y no confirma', () => {
		chooseWithKeyboard('chord-root-page', 'C');
		expect(activeStep()).toBe('Calidad');
		chooseWithKeyboard('chord-quality-page', 'Menor');
		expect(activeStep()).toBe('Extensión');
		expect(onSelect).not.toHaveBeenCalled();
	});
});
