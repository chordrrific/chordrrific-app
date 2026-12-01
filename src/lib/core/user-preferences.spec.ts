import { describe, expect, it } from 'vitest';
import { cleanUserPreferencesPatch, defaultUserPreferences } from './user-preferences.js';

describe('user preferences', () => {
	it('defines the requested defaults and validates updates', () => {
		expect(defaultUserPreferences).toMatchObject({
			defaultNotation: 'solfege',
			accidentalMode: 'sharp',
			defaultInstrument: 'guitar',
			defaultChorusMode: 'label',
			bisMarkerTemplate: '%{chordrrific.bis.repeat|(x%{})|(bis)}',
			exportCollections: true,
			exportTags: true
		});
		expect(
			cleanUserPreferencesPatch({
				defaultNotation: 'roman',
				accidentalMode: 'directional',
				bisMarkerTemplate: '%{chordrrific.bis.label|%{}}'
			})
		).toEqual({
			defaultNotation: 'roman',
			accidentalMode: 'directional',
			bisMarkerTemplate: '%{chordrrific.bis.label|%{}}'
		});
		expect(() => cleanUserPreferencesPatch({ bisMarkerTemplate: '%{other}' })).toThrow();
		expect(() => cleanUserPreferencesPatch({ accidentalMode: 'sometimes' })).toThrow();
		expect(cleanUserPreferencesPatch({ exportTags: false })).toEqual({ exportTags: false });
		expect(() => cleanUserPreferencesPatch({ exportTags: 'no' })).toThrow(
			'exportTags must be a boolean'
		);
	});
});
