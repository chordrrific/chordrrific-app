import { describe, expect, it } from 'vitest';
import {
	carouselChord,
	isCarouselDoubleTap,
	isCarouselNoteAvailable,
	selectedCarouselExtension
} from './carousel-chord.js';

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
		expect(carouselChord(note, 'minor', 'm7', null, 'symbol', 'C', 'mi')).toEqual({
			stored: 'Am7',
			display: 'Ami7'
		});
	});

	it('recognizes two quick taps at the same place after the carousel advances', () => {
		const first = { x: 120, y: 250, time: 1000 };
		expect(isCarouselDoubleTap(first, { x: 130, y: 260, time: 1250 })).toBe(true);
		expect(isCarouselDoubleTap(first, { x: 130, y: 260, time: 1400 })).toBe(false);
		expect(isCarouselDoubleTap(first, { x: 170, y: 250, time: 1250 })).toBe(false);
	});

	it('keeps the pressed extension selected when the second tap accepts the chord', () => {
		expect(selectedCarouselExtension('+', '+', false)).toBeNull();
		expect(selectedCarouselExtension('+', '+', true)).toBe('+');
		expect(selectedCarouselExtension(null, '+', true)).toBe('+');
	});

	it('omits only the four excluded enharmonic note spellings', () => {
		for (const [root, accidental] of [
			['C', 'b'],
			['F', 'b'],
			['E', '#'],
			['B', '#']
		] as const) {
			expect(isCarouselNoteAvailable(root, accidental)).toBe(false);
		}
		expect(isCarouselNoteAvailable('C', '#')).toBe(true);
		expect(isCarouselNoteAvailable('E', 'b')).toBe(true);
		expect(isCarouselNoteAvailable('F', '#')).toBe(true);
		expect(isCarouselNoteAvailable('B', 'b')).toBe(true);
	});

	it('uses the special quality without adding a minor prefix', () => {
		expect(
			carouselChord({ root: 'C', accidental: '' }, 'special', 'dim7', null, 'symbol', '')
		).toEqual({
			stored: 'Cdim7',
			display: 'Cdim7'
		});
	});
});
