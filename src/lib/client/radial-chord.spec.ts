import { describe, expect, it } from 'vitest';
import { radialChordName } from './radial-chord.js';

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
});
