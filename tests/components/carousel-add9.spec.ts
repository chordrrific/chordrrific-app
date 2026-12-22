// @vitest-environment jsdom

import * as library from 'chordsheetjs';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CarouselChordPicker from '../../src/lib/components/CarouselChordPicker.svelte';
import { chordExtensionOptions } from '../../src/lib/core/chord-extensions.js';
import { renderSongPreview } from '../../src/lib/client/song-preview.js';

let host: HTMLDivElement;
let picker: ReturnType<typeof mount>;
let onSelect: ReturnType<typeof vi.fn<(chord: string) => void>>;

function press(page: string, label: string): void {
	const target = [...host.querySelectorAll<HTMLButtonElement>(`[data-tour="${page}"] button`)].find(
		(button) => button.textContent?.trim() === label
	);
	if (!target) throw new Error(`No se encontró la opción ${label} en ${page}`);
	flushSync(() => {
		target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 0 }));
	});
}

function accept(): void {
	const button = host.querySelector<HTMLButtonElement>('[data-tour="chord-accept"]');
	if (!button) throw new Error('No se encontró Aceptar acorde');
	flushSync(() => button.click());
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

describe('CHORD-005: novena añadida en Calidad Mayor', () => {
	it('C01: ofrece add9 entre las extensiones básicas y acepta Cadd9', () => {
		expect(chordExtensionOptions.major).toContainEqual({
			value: 'add9',
			category: 'basic',
			priority: 1,
			variant: null
		});
		press('chord-root-page', 'C');
		press('chord-quality-page', 'Mayor');
		press('chord-extension-page', 'add9');
		accept();
		expect(onSelect).toHaveBeenCalledExactlyOnceWith('Cadd9');
		const preview = renderSongPreview(library, '{title: Prueba}\n[Cadd9]Uno', 'symbol', 2);
		expect(preview.error).toBeNull();
		expect(preview.hasChords).toBe(true);
	});

	it('C02: conserva la opción Menor y acepta Cmadd9', () => {
		press('chord-root-page', 'C');
		press('chord-quality-page', 'Menor');
		press('chord-extension-page', 'add9');
		accept();
		expect(onSelect).toHaveBeenCalledExactlyOnceWith('Cmadd9');
	});
});
