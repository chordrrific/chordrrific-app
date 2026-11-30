import { describe, expect, it } from 'vitest';
import { defaultUserPreferences } from '#lib/core/user-preferences.js';
import { generalToneOffset, generalViewerSettings } from './viewer-defaults.js';
import {
	accidentalForOffset,
	chromaticTones,
	offsetForTone,
	transposeSongKey
} from './viewer-music.js';

describe('viewer tone preferences', () => {
	it('uses the original tone and solfege as general defaults', () => {
		expect(generalViewerSettings).toEqual({ tone: 'original' });
		expect(defaultUserPreferences).toMatchObject({
			defaultNotation: 'solfege',
			defaultInstrument: 'guitar'
		});
		expect(generalToneOffset({ pitchClass: 9, minor: true })).toBe(0);
	});

	it('maps an absolute pinned tone into the twelve-position slider', () => {
		const original = { pitchClass: 0, minor: false };
		expect(offsetForTone(original, 7)).toBe(-5);
		expect(transposeSongKey(original, offsetForTone(original, 7)).pitchClass).toBe(7);
	});

	it('uses sharps above the original tone and flats below it when requested', () => {
		expect(accidentalForOffset('directional', -1)).toBe('b');
		expect(accidentalForOffset('directional', 0)).toBe('#');
		expect(accidentalForOffset('directional', 1)).toBe('#');
		expect(accidentalForOffset('flat', 1)).toBe('b');
		const tones = chromaticTones(
			{ pitchClass: 0, minor: false },
			'symbol',
			{ accidental: '#' },
			'directional'
		);
		expect(tones.find((tone) => tone.offset === -4)?.label).toBe('Ab');
		expect(tones.find((tone) => tone.offset === 1)?.label).toBe('C#');
	});
});
