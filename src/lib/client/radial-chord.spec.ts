import { describe, expect, it } from 'vitest';
import { radialChordDisplayName } from './radial-chord.js';

describe('radial chord composition', () => {
	it('uses capitalization for minor and major chords in special solfege', () => {
		expect(radialChordDisplayName('A', '', true, null, 'special-solfege', 'C')).toBe('la');
		expect(radialChordDisplayName('A', '', false, null, 'special-solfege', 'C')).toBe('LA');
		expect(radialChordDisplayName('A', 'b', true, null, 'special-solfege', 'C')).toBe('lab');
		expect(radialChordDisplayName('A', '#', true, null, 'special-solfege', 'C')).toBe('la#');
		expect(radialChordDisplayName('A', '', true, 'm7', 'special-solfege', 'C')).toBe('la7');
		expect(radialChordDisplayName('A', '', true, 'madd9', 'special-solfege', 'C')).toBe('laadd9');
	});
	it('shows each notation while leaving the stored chord spelling intact', () => {
		expect(radialChordDisplayName('A', '', true, null, 'symbol', 'C')).toBe('Am');
		expect(radialChordDisplayName('A', '', true, null, 'solfege', 'C')).toBe('Lam');
		expect(radialChordDisplayName('A', '', true, null, 'number', 'C')).toBe('6m');
		expect(radialChordDisplayName('A', '', true, null, 'roman', 'C')).toBe('vi');
		expect(radialChordDisplayName('A', '', true, 'm7', 'roman', 'C')).toBe('vi7');
		expect(radialChordDisplayName('A', '', true, null, 'hidden', 'C')).toBe('Am');
		expect(radialChordDisplayName('A', '', true, null, 'number', '')).toBe('Am');
	});
	it('labels chromatic degrees relative to the song key', () => {
		expect(radialChordDisplayName('A', 'b', true, null, 'number', 'C')).toBe('b6m');
		expect(radialChordDisplayName('A', '#', true, null, 'roman', 'C')).toBe('#vi');
		expect(radialChordDisplayName('A', '', true, null, 'roman', 'Am')).toBe('i');
	});
	it('shows the chosen minor suffix without changing implied minor notations', () => {
		expect(radialChordDisplayName('A', '', true, 'm7', 'symbol', 'C', 'min')).toBe('Amin7');
		expect(radialChordDisplayName('A', '', true, 'm7', 'solfege', 'C', '-')).toBe('La-7');
		expect(radialChordDisplayName('A', '', true, 'm7', 'number', 'C', 'mi')).toBe('6mi7');
		expect(radialChordDisplayName('A', '', true, 'm7', 'roman', 'C', 'min')).toBe('vi7');
	});
});
