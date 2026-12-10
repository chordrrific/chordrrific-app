import * as chordSheetLibrary from 'chordsheetjs';
import { describe, expect, it } from 'vitest';
import { assistantChordRow, assistantOtherSongText } from './assistant-chord-row.js';

describe('assisted editor chord row', () => {
	it('shows song chords first, then the fourteen basic major and minor chords', () => {
		const items = assistantChordRow(
			'[Am] [G7]',
			'{title: Song}\n[C] [G7]',
			'symbol',
			'C',
			chordSheetLibrary
		);
		expect(items.slice(0, 3)).toEqual([
			{ label: 'Am', chord: 'Am' },
			{ label: 'G7', chord: 'G7' },
			{ label: 'C', chord: 'C' }
		]);
		expect(items).toHaveLength(15);
		expect(assistantChordRow('', '', 'symbol', 'C', chordSheetLibrary)).toHaveLength(14);
	});

	it('updates with current edits and ignores escaped, invalid and code-comment chords', () => {
		const items = assistantChordRow(
			'[D7] \\[C] [A?]\n# [E7]',
			'[F7]',
			'solfege',
			'C',
			chordSheetLibrary
		);
		expect(items.slice(0, 2).map((item) => item.label)).toEqual(['Re7', 'Fa7']);
		expect(items.some((item) => item.chord === 'E7')).toBe(false);
	});

	it('excludes the previous version of the block being edited', () => {
		const rest = assistantOtherSongText(
			[
				{
					id: 'verse',
					kind: 'verse',
					children: [
						{ id: 'editing', kind: 'text', text: '[D7]' },
						{ id: 'other', kind: 'text', text: '[G7]' }
					]
				}
			],
			'editing'
		);
		const items = assistantChordRow('', rest, 'symbol', 'C', chordSheetLibrary);
		expect(items[0].chord).toBe('G7');
		expect(items.some((item) => item.chord === 'D7')).toBe(false);
	});
});
