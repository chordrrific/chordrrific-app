import { describe, expect, it } from 'vitest';
import { majorChordExtensions, minorChordExtensions } from './chord-extensions.js';
import { cleanUserPreferencesPatch, defaultUserPreferences } from './user-preferences.js';

describe('user preferences', () => {
	it('validates recycle bin retention without allowing null', () => {
		expect(defaultUserPreferences).toMatchObject({ useTrash: true, trashRetentionDays: 30 });
		expect(cleanUserPreferencesPatch({ useTrash: false, trashRetentionDays: 1 })).toEqual({
			useTrash: false,
			trashRetentionDays: 1
		});
		expect(cleanUserPreferencesPatch({ trashRetentionDays: 60 })).toEqual({
			trashRetentionDays: 60
		});
		for (const value of [null, 0, 61, 1.5, '30'])
			expect(() => cleanUserPreferencesPatch({ trashRetentionDays: value })).toThrow();
	});
	it('accepts an empty metadata separator and rejects line breaks', () => {
		expect(defaultUserPreferences.metadataSeparator).toBe(' / ');
		expect(cleanUserPreferencesPatch({ metadataSeparator: '' })).toEqual({ metadataSeparator: '' });
		expect(() => cleanUserPreferencesPatch({ metadataSeparator: '\n' })).toThrow();
	});
	it('accepts zero to twelve standard chord extensions per quality', () => {
		expect(defaultUserPreferences.majorChordExtensions).toEqual([
			'6',
			'7',
			'maj7',
			'9',
			'add9',
			'sus4'
		]);
		expect(defaultUserPreferences.minorChordExtensions).toEqual([
			'm6',
			'm7',
			'm9',
			'm11',
			'm7b5',
			'madd9'
		]);
		expect(
			cleanUserPreferencesPatch({ majorChordExtensions: [], minorChordExtensions: ['m7'] })
		).toEqual({ majorChordExtensions: [], minorChordExtensions: ['m7'] });
		expect(() => cleanUserPreferencesPatch({ majorChordExtensions: ['m7'] })).toThrow();
		expect(() => cleanUserPreferencesPatch({ minorChordExtensions: ['m7', 'm7'] })).toThrow();
		expect(() => cleanUserPreferencesPatch({ minorChordExtensions: ['m'] })).toThrow();
		expect(
			cleanUserPreferencesPatch({ majorChordExtensions: majorChordExtensions.slice(0, 12) })
		).toEqual({ majorChordExtensions: majorChordExtensions.slice(0, 12) });
		expect(() =>
			cleanUserPreferencesPatch({ majorChordExtensions: majorChordExtensions.slice(0, 13) })
		).toThrow();
		expect(
			cleanUserPreferencesPatch({ minorChordExtensions: minorChordExtensions.slice(0, 12) })
		).toEqual({ minorChordExtensions: minorChordExtensions.slice(0, 12) });
		expect(() =>
			cleanUserPreferencesPatch({ minorChordExtensions: minorChordExtensions.slice(0, 13) })
		).toThrow();
	});
	it('validates the radial picker order', () => {
		expect(defaultUserPreferences.chordPickerOrder).toBe('accidentals-first');
		expect(cleanUserPreferencesPatch({ chordPickerOrder: 'quality-first' })).toEqual({
			chordPickerOrder: 'quality-first'
		});
		expect(() => cleanUserPreferencesPatch({ chordPickerOrder: 'extensions-first' })).toThrow();
	});
	it('defines the requested defaults and validates updates', () => {
		expect(defaultUserPreferences).toMatchObject({
			defaultNotation: 'solfege',
			copyrightPosition: 'top',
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
		expect(cleanUserPreferencesPatch({ copyrightPosition: 'bottom' })).toEqual({
			copyrightPosition: 'bottom'
		});
		expect(() => cleanUserPreferencesPatch({ copyrightPosition: 'side' })).toThrow();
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
