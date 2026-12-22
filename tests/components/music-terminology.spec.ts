// @vitest-environment jsdom

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CarouselChordPicker from '../../src/lib/components/CarouselChordPicker.svelte';
import { locale, t } from '../../src/lib/client/i18n.js';

let host: HTMLDivElement;
let picker: ReturnType<typeof mount>;

beforeEach(() => {
	locale.set('es');
	HTMLDialogElement.prototype.showModal = function () {
		this.setAttribute('open', '');
	};
	HTMLDialogElement.prototype.close = function () {
		this.removeAttribute('open');
	};
	host = document.createElement('div');
	document.body.append(host);
	flushSync(() => {
		picker = mount(CarouselChordPicker, {
			target: host,
			props: { notation: 'symbol', onSelect: vi.fn(), onCancel: vi.fn() }
		});
	});
});

afterEach(() => {
	flushSync(() => unmount(picker));
	host.remove();
	locale.set('es');
});

describe('TEXT-003: nombres musicales precisos', () => {
	it('C01: nombra el sufijo y el compás y conserva Autor como rótulo general', () => {
		expect(t('es', 'minorChordDisplaySuffix')).toBe('Sufijo para acordes menores');
		expect(t('en', 'minorChordDisplaySuffix')).toBe('Minor chord suffix');
		expect(t('es', 'styleByline')).toBe('Autor · Álbum (Año)');
		expect(t('en', 'styleByline')).toBe('Author · Album (Year)');
		expect(t('es', 'time')).toBe('Compás');
		expect(t('en', 'time')).toBe('Time signature');
	});

	it('C02: nombra la notación romana y las partes del carrusel en ambos idiomas', () => {
		expect(t('es', 'roman')).toBe('Numerales romanos');
		expect(t('en', 'roman')).toBe('Roman numerals');
		const steps = host.querySelector('[data-tour="chord-levels"]');
		expect(steps?.getAttribute('aria-label')).toBe('Partes del acorde');
		flushSync(() => locale.set('en'));
		expect(steps?.getAttribute('aria-label')).toBe('Parts of a chord');
	});
});
