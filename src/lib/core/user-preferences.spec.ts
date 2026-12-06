import { describe, expect, it } from 'vitest';
import { cleanUserPreferencesPatch, defaultUserPreferences } from './user-preferences.js';

describe('user preferences', () => {
	it('defines the requested defaults and validates updates', () => {
		expect(defaultUserPreferences).toMatchObject({
			defaultNotation: 'solfege',
			accidentalMode: 'sharp',
			defaultInstrument: 'guitar',
			defaultChorusMode: 'label',
			defaultChordsMode: 'hidden',
			defaultChordsSize: 100,
			defaultChordsRows: 0,
			defaultChordsScrollGlow: true,
			showTranspose: true,
			showInitialTranspose: false,
			showTransposeArrow: true,
			transposeTextTemplate: '%{transpose}',
			bisMarkerTemplate: '%{chordrrific.bis.repeat|(x%{})|(bis)}',
			exportCollections: true,
			exportTags: true,
			preserveCreationDate: true,
			preserveModificationDate: true,
			preserveImportationDate: true,
			timeZone: 'local'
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
		expect(
			cleanUserPreferencesPatch({
				defaultChordsMode: 'below',
				defaultChordsSize: 150,
				defaultChordsRows: 3
			})
		).toEqual({
			defaultChordsMode: 'below',
			defaultChordsSize: 150,
			defaultChordsRows: 3
		});
		expect(() => cleanUserPreferencesPatch({ defaultChordsMode: 'side' })).toThrow(
			'Invalid default chords mode'
		);
		expect(() => cleanUserPreferencesPatch({ defaultChordsSize: 55 })).toThrow(
			'Invalid default chords size'
		);
		expect(() => cleanUserPreferencesPatch({ defaultChordsRows: 6 })).toThrow(
			'Invalid default chords rows'
		);
		expect(cleanUserPreferencesPatch({ defaultChordsScrollGlow: false })).toEqual({
			defaultChordsScrollGlow: false
		});
		expect(() => cleanUserPreferencesPatch({ defaultChordsScrollGlow: 'no' })).toThrow(
			'defaultChordsScrollGlow must be a boolean'
		);
		expect(() => cleanUserPreferencesPatch({ bisMarkerTemplate: '%{other}' })).toThrow();
		expect(cleanUserPreferencesPatch({ showTranspose: false, showInitialTranspose: true })).toEqual(
			{ showTranspose: false, showInitialTranspose: true }
		);
		expect(() => cleanUserPreferencesPatch({ showTransposeArrow: 'yes' })).toThrow();
		expect(
			cleanUserPreferencesPatch({ transposeTextTemplate: '%{transpose_up|Sube|Baja} %{}' })
		).toEqual({ transposeTextTemplate: '%{transpose_up|Sube|Baja} %{}' });
		expect(() => cleanUserPreferencesPatch({ transposeTextTemplate: '%{other}' })).toThrow();
		expect(() => cleanUserPreferencesPatch({ accidentalMode: 'sometimes' })).toThrow();
		expect(cleanUserPreferencesPatch({ exportTags: false })).toEqual({ exportTags: false });
		expect(() => cleanUserPreferencesPatch({ exportTags: 'no' })).toThrow(
			'exportTags must be a boolean'
		);
		expect(
			cleanUserPreferencesPatch({
				preserveCreationDate: false,
				preserveModificationDate: false,
				preserveImportationDate: false,
				timeZone: 'Europe/Madrid'
			})
		).toEqual({
			preserveCreationDate: false,
			preserveModificationDate: false,
			preserveImportationDate: false,
			timeZone: 'Europe/Madrid'
		});
		expect(() => cleanUserPreferencesPatch({ timeZone: 'Invalid/Zone' })).toThrow(
			'Invalid time zone'
		);
	});
});
