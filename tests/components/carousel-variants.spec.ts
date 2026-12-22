// @vitest-environment jsdom

import * as library from 'chordsheetjs';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CarouselChordPicker from '../../src/lib/components/CarouselChordPicker.svelte';
import { renderSongPreview } from '../../src/lib/client/song-preview.js';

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

function click(button: HTMLButtonElement, detail = 0): void {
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

function chooseVariant(label: string): void {
	click(option('chord-root-page', 'C'));
	click(option('chord-quality-page', 'Mayor'));
	click(option('chord-extension-page', label));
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

describe('CHORD-004: insertar valores canónicos desde etiquetas alternativas', () => {
	it('C01: ^7 inserta Cmaj7 y la vista previa puede mostrarlo y transponerlo', () => {
		const preview = renderSongPreview(library, '{title: Prueba}\n[Cmaj7]Uno', 'symbol', 2);
		expect(preview.error).toBeNull();
		expect(preview.chords).toContainEqual({ label: 'Dmaj7', symbol: 'Dmaj7' });
		chooseVariant('^7');
		click(host.querySelector<HTMLButtonElement>('[data-tour="chord-accept"]')!);
		expect(onSelect).toHaveBeenCalledExactlyOnceWith('Cmaj7');
	});

	it.each([
		['^9', 'Cmaj9'],
		['7+', 'C7#5']
	])('C02: %s inserta %s al aceptar', (variant, expected) => {
		chooseVariant(variant);
		click(host.querySelector<HTMLButtonElement>('[data-tour="chord-accept"]')!);
		expect(onSelect).toHaveBeenCalledExactlyOnceWith(expected);
	});

	it('C02: doble pulsación en ^7 inserta Cmaj7 una sola vez sin avanzar', () => {
		click(option('chord-root-page', 'C'));
		click(option('chord-quality-page', 'Mayor'));
		const variant = option('chord-extension-page', '^7');
		click(variant, 1);
		click(variant, 2);
		expect(onSelect).toHaveBeenCalledExactlyOnceWith('Cmaj7');
		expect(
			host.querySelector('[data-tour="chord-levels"] [aria-current="step"]')?.textContent?.trim()
		).toBe('Extensión');
	});
});
