import { describe, expect, it } from 'vitest';
import {
	parsePresentationScroll,
	resolvePresentationScrollTop,
	type PresentationScroll
} from './presentation.js';

const anchor: PresentationScroll = {
	blockId: null,
	offsetRatio: 0,
	fallbackRatio: 0.125
};

describe('PRES-001 C21, C22 y C25: avance de media pantalla', () => {
	it('C21: suma la mitad de la altura visible de la pantalla al ancla', () => {
		expect(resolvePresentationScrollTop({ ...anchor, advanceSteps: 1 }, [], 1200, 800)).toBe(550);
		expect(resolvePresentationScrollTop(anchor, [], 1200, 800)).toBe(150);
	});

	it('C22: acumula pasos y se detiene al final', () => {
		expect(resolvePresentationScrollTop({ ...anchor, advanceSteps: 2 }, [], 1200, 800)).toBe(950);
		expect(resolvePresentationScrollTop({ ...anchor, advanceSteps: 3 }, [], 1200, 800)).toBe(1200);
	});

	it('C22: valida los pasos recibidos sin alterar las vistas anteriores', () => {
		expect(parsePresentationScroll(anchor)).toEqual(anchor);
		expect(parsePresentationScroll({ ...anchor, advanceSteps: 2 })).toEqual({
			...anchor,
			advanceSteps: 2
		});
		expect(() => parsePresentationScroll({ ...anchor, advanceSteps: -1 })).toThrow();
		expect(() => parsePresentationScroll({ ...anchor, advanceSteps: 1.5 })).toThrow();
	});
});
