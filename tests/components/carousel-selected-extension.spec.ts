// @vitest-environment jsdom

import { flushSync, mount, unmount } from 'svelte';
import { expect, it, vi } from 'vitest';
import CarouselChordPicker from '../../src/lib/components/CarouselChordPicker.svelte';

it('C07: doble pulsación en una Extensión ya elegida conserva Cm7', () => {
	vi.useFakeTimers();
	HTMLDialogElement.prototype.showModal = function () {
		this.setAttribute('open', '');
	};
	HTMLDialogElement.prototype.close = function () {
		this.removeAttribute('open');
	};

	const host = document.createElement('div');
	document.body.append(host);
	const onSelect = vi.fn<(chord: string) => void>();
	let picker: ReturnType<typeof mount> | undefined;

	function button(page: string, label: string): HTMLButtonElement {
		const match = [
			...host.querySelectorAll<HTMLButtonElement>(`[data-tour="${page}"] button`)
		].find((candidate) => candidate.textContent?.trim() === label);
		if (!match) throw new Error(`No se encontró el botón ${label} en ${page}`);
		return match;
	}

	function click(target: HTMLElement): void {
		flushSync(() => {
			target.dispatchEvent(
				new MouseEvent('click', {
					bubbles: true,
					cancelable: true,
					detail: 1,
					clientX: 120,
					clientY: 250
				})
			);
		});
	}

	function waitForSingleClick(): void {
		vi.advanceTimersByTime(351);
		flushSync();
	}

	try {
		flushSync(() => {
			picker = mount(CarouselChordPicker, {
				target: host,
				props: { notation: 'symbol', onSelect, onCancel: vi.fn() }
			});
		});

		click(button('chord-root-page', 'C'));
		waitForSingleClick();
		click(button('chord-quality-page', 'Menor'));
		waitForSingleClick();
		const seventh = button('chord-extension-page', '7');
		click(seventh);
		waitForSingleClick();
		expect(seventh.getAttribute('aria-pressed')).toBe('true');
		expect(onSelect).not.toHaveBeenCalled();

		click(seventh);
		click(seventh);
		expect(onSelect).toHaveBeenCalledExactlyOnceWith('Cm7');
		expect(seventh.getAttribute('aria-pressed')).toBe('true');
		expect(
			host.querySelector('[data-tour="chord-levels"] [aria-current="step"]')?.textContent?.trim()
		).toBe('Extensión');
	} finally {
		const mounted = picker;
		if (mounted) flushSync(() => unmount(mounted));
		host.remove();
		vi.useRealTimers();
	}
});
