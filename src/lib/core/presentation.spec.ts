import { describe, expect, it } from 'vitest';
import {
	parsePresentationView,
	resolvePresentationScrollTop,
	type PresentationView
} from './presentation.js';

const view: PresentationView = {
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
};

describe('PRES-001: estado de vista compartido', () => {
	it('C03, C05, C06 y C07: acepta una vista completa sin cambiar su contenido', () => {
		const requested = {
			...view,
			semitones: 2,
			notation: 'solfege',
			instrument: 'piano',
			chorusMode: 'expanded',
			referenceModes: { 12: 'label' },
			chordsMode: 'below',
			chordsSize: 125,
			chordsRows: 3,
			chordsScrollGlow: false,
			zoom: 150,
			query: 'estribillo'
		};
		expect(parsePresentationView(requested)).toEqual(requested);
	});

	it('C05 y C07: rechaza ajustes fuera de los límites del visor', () => {
		expect(() => parsePresentationView({ ...view, semitones: 99 })).toThrow();
		expect(() => parsePresentationView({ ...view, zoom: 251 })).toThrow();
		expect(() => parsePresentationView({ ...view, zoom: 103 })).toThrow();
		expect(() => parsePresentationView({ ...view, notation: 'invalid' })).toThrow();
		expect(() => parsePresentationView({ ...view, chordsRows: -1 })).toThrow();
	});

	it('C06: rechaza referencias de estribillo mal formadas', () => {
		expect(() =>
			parsePresentationView({ ...view, referenceModes: { invalid: 'expanded' } })
		).toThrow();
		expect(() => parsePresentationView({ ...view, referenceModes: { 1: 'invalid' } })).toThrow();
	});

	it('C04: coloca el mismo bloque visible según la geometría de cada pantalla', () => {
		const anchor = { blockId: 'verse-2', offsetRatio: 0.5, fallbackRatio: 0.8 };
		expect(
			resolvePresentationScrollTop(
				anchor,
				[
					{ id: 'verse-1', top: 0, height: 100 },
					{ id: 'verse-2', top: 200, height: 100 }
				],
				1000
			)
		).toBe(250);
		expect(
			resolvePresentationScrollTop(
				anchor,
				[
					{ id: 'verse-1', top: 0, height: 120 },
					{ id: 'verse-2', top: 360, height: 160 }
				],
				1000
			)
		).toBe(440);
	});

	it('C04: si falta el bloque usa la proporción como respaldo', () => {
		expect(
			resolvePresentationScrollTop(
				{ blockId: 'missing', offsetRatio: 0.5, fallbackRatio: 0.8 },
				[{ id: 'verse-1', top: 0, height: 120 }],
				1000
			)
		).toBe(800);
	});
});
