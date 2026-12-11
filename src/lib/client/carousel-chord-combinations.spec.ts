import * as library from 'chordsheetjs';
import { describe, expect, it } from 'vitest';
import { chordExtensionOptions, chordExtensionSuffix } from '#lib/core/chord-extensions.js';
import { formatChordPro } from '#lib/core/chordpro-format.js';
import { carouselChord, isCarouselNoteAvailable } from './carousel-chord.js';
import { radialChordDisplayName, radialNotes } from './radial-chord.js';
import { renderSongPreview } from './song-preview.js';
import { displayViewerChord } from './viewer-music.js';

const notes = radialNotes.flatMap(({ symbol }) =>
	(['b', '', '#'] as const)
		.filter((accidental) => isCarouselNoteAvailable(symbol, accidental))
		.map((accidental) => ({ root: symbol, accidental }))
);

function formattedChord(value: string): string {
	const formatted = formatChordPro(`{title: Test}\n[${value}]x`);
	const chord = /\[([^\]]+)\]/.exec(formatted)?.[1];
	if (!chord) throw new Error(`Formatted chord missing: ${value}`);
	return chord;
}

describe('every carousel chord combination', () => {
	it.each(notes)('formats and displays all options rooted at $root$accidental', (note) => {
		const root = `${note.root}${note.accidental}`;
		const accidental = note.accidental === 'b' ? 'b' : '#';
		for (const quality of [null, 'major', 'minor', 'special'] as const) {
			const expected = `${root}${quality === 'minor' ? 'm' : ''}`;
			const chord = carouselChord(note, quality, null, null, 'symbol', 'C');
			expect(formattedChord(chord!.stored)).toBe(expected);
			expect(library.Chord.parse(expected)?.root, expected).toBeTruthy();
			const preview = renderSongPreview(
				library,
				`{title: Test}\n[${expected}]x`,
				'special-solfege',
				0
			);
			expect(preview.error, expected).toBeNull();
			expect(preview.hasChords, expected).toBe(true);
			expect(displayViewerChord(library, expected, 'special-solfege', null, { accidental })).toBe(
				radialChordDisplayName(
					note.root,
					note.accidental,
					quality === 'minor',
					null,
					'special-solfege',
					'C'
				)
			);
			for (const bass of notes) {
				const slashChord = carouselChord(note, quality, null, bass, 'symbol', 'C');
				const canonical = `${expected}/${bass.root}${bass.accidental}`;
				expect(formattedChord(slashChord!.stored)).toBe(canonical);
				expect(library.Chord.parse(canonical)?.root, canonical).toBeTruthy();
			}
		}
		for (const quality of ['major', 'minor', 'special'] as const) {
			for (const option of chordExtensionOptions[quality]) {
				const expected = `${root}${chordExtensionSuffix(quality, option.value)}`;
				for (const label of [option.value, ...(option.variant ? [option.variant] : [])]) {
					const selected = chordExtensionSuffix(quality, label);
					const chord = carouselChord(note, quality, selected, null, 'symbol', 'C');
					expect(chord?.stored).toBe(`${root}${selected}`);
					expect(formattedChord(chord!.stored)).toBe(expected);
					expect(library.Chord.parse(expected)?.root, expected).toBeTruthy();

					const preview = renderSongPreview(
						library,
						`{title: Test}\n[${expected}]x`,
						'special-solfege',
						0
					);
					expect(preview.error, expected).toBeNull();
					expect(preview.hasChords, expected).toBe(true);
					expect(
						displayViewerChord(library, expected, 'special-solfege', null, { accidental }),
						expected
					).toBe(
						radialChordDisplayName(
							note.root,
							note.accidental,
							quality === 'minor',
							chordExtensionSuffix(quality, option.value),
							'special-solfege',
							'C'
						)
					);

					for (const bass of notes) {
						const slashChord = carouselChord(note, quality, selected, bass, 'symbol', 'C');
						const canonical = `${expected}/${bass.root}${bass.accidental}`;
						expect(formattedChord(slashChord!.stored)).toBe(canonical);
						expect(library.Chord.parse(canonical)?.root, canonical).toBeTruthy();
					}
				}
			}
		}
	});
});
