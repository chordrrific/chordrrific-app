import { describe, expect, it } from 'vitest';
import { chordExtensionLabel } from '#lib/core/chord-extensions.js';
import { radialChordDisplayName, radialChordName } from './radial-chord.js';

describe('radial chord composition', () => {
	it('keeps accidental before minor when quality is selected first', () => {
		expect(radialChordName('Si', '#', true, null, 2, 'quality-first')).toBe('Sim');
		expect(radialChordName('Si', '#', true, null, 3, 'quality-first')).toBe('Si#m');
		expect(radialChordName('Si', '#', true, 'm7', 4, 'quality-first')).toBe('Si#m7');
	});
	it('uses the same final name when accidentals are selected first', () => {
		expect(radialChordName('Si', '#', true, null, 2, 'accidentals-first')).toBe('Si#');
		expect(radialChordName('Si', '#', true, null, 3, 'accidentals-first')).toBe('Si#m');
		expect(radialChordName('Si', '#', true, 'm7', 4, 'accidentals-first')).toBe('Si#m7');
	});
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
	it('omits the redundant minor prefix only from extension labels', () => {
		expect(chordExtensionLabel('m7', true)).toBe('7');
		expect(chordExtensionLabel('madd9', true)).toBe('add9');
		expect(chordExtensionLabel('maj7', false)).toBe('maj7');
	});
});
