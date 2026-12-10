import { describe, expect, it } from 'vitest';
import { carouselChord, isCarouselDoubleTap } from './carousel-chord.js';

describe('carousel chord composition', () => {
	it('accepts a natural note before quality and adds optional bass', () => {
		const note = { root: 'C', accidental: '' } as const;
		expect(carouselChord(note, null, null, null, 'solfege', 'C')).toEqual({
			stored: 'C',
			display: 'Do'
		});
		expect(
			carouselChord(note, 'minor', 'm7', { root: 'E', accidental: 'b' }, 'symbol', 'C')
		).toEqual({ stored: 'Cm7/Eb', display: 'Cm7/Eb' });
	});

	it('keeps display notation separate from the stored chord', () => {
		const note = { root: 'A', accidental: '' } as const;
		expect(carouselChord(note, 'minor', 'm7', null, 'roman', 'C')).toEqual({
			stored: 'Am7',
			display: 'vi7'
		});
		expect(
			carouselChord(note, 'minor', null, { root: 'E', accidental: '' }, 'number', 'C')
		).toEqual({ stored: 'Am/E', display: '6m/3' });
		expect(carouselChord(null, null, null, null, 'symbol', 'C')).toBeNull();
	});

	it('recognizes two quick taps at the same place after the carousel advances', () => {
		const first = { x: 120, y: 250, time: 1000 };
		expect(isCarouselDoubleTap(first, { x: 130, y: 260, time: 1250 })).toBe(true);
		expect(isCarouselDoubleTap(first, { x: 130, y: 260, time: 1400 })).toBe(false);
		expect(isCarouselDoubleTap(first, { x: 170, y: 250, time: 1250 })).toBe(false);
	});
});
