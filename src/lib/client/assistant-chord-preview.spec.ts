import * as chordSheetLibrary from 'chordsheetjs';
import { describe, expect, it } from 'vitest';
import { assistantChordPreviews } from './assistant-chord-preview.js';

describe('assisted editor chord preview', () => {
	it('tracks edits and omits invalid, incomplete, escaped and annotation tokens', () => {
		const labels = (text: string) =>
			assistantChordPreviews(text, 'solfege', 'C', chordSheetLibrary).map((item) => item.label);
		expect(labels('[C] hola [Am]')).toEqual(['Do', 'Lam']);
		expect(labels('[C] hola [A?]')).toEqual(['Do']);
		expect(labels('[C] hola [Am')).toEqual(['Do']);
		expect(labels('\\[C] [*rit.]')).toEqual([]);
	});

	it('converts valid entered spellings for display in the selected notation', () => {
		expect(assistantChordPreviews('[la] [C]', 'special-solfege', 'C', chordSheetLibrary)).toEqual([
			{ from: 0, to: 4, label: 'la' },
			{ from: 5, to: 8, label: 'DO' }
		]);
		expect(
			assistantChordPreviews('[la] [C]', 'symbol', 'C', chordSheetLibrary).map((p) => p.label)
		).toEqual(['Am', 'C']);
		expect(assistantChordPreviews('[Am]', 'roman', 'C', chordSheetLibrary)[0]?.label).toBe('vi');
		expect(assistantChordPreviews('[Am]', 'hidden', 'C', chordSheetLibrary)).toEqual([]);
	});
	it('uses the visual minor suffix while leaving the source text untouched', () => {
		expect(assistantChordPreviews('[Am7]', 'symbol', 'C', chordSheetLibrary, 'min')).toEqual([
			{ from: 0, to: 5, label: 'Amin7' }
		]);
		expect(assistantChordPreviews('[La-7]', 'symbol', 'C', chordSheetLibrary, 'min')).toEqual([
			{ from: 0, to: 6, label: 'Amin7' }
		]);
	});
});
