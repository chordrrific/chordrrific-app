import { describe, expect, it } from 'vitest';
import {
	chordListColumns,
	chordListEntries,
	chordListPreviewCount,
	chordListPreviewMaxWidth,
	rowsToSlider,
	sliderToRows
} from './chord-list.js';
import type { ChordDiagramShape } from './chord-diagram-types.js';

const shape: ChordDiagramShape = { kind: 'fretted', frets: [0, 1, 0], baseFret: 1 };

describe('chord list layout', () => {
	it('drops chords without a diagram and renders nothing without any', () => {
		const entries = chordListEntries(
			[
				{ label: 'C', symbol: 'C' },
				{ label: 'X9', symbol: 'X9' },
				{ label: 'G', symbol: 'G' }
			],
			[[shape], [], [shape]]
		);
		expect(entries.map((entry) => entry.chord.label)).toEqual(['C', 'G']);
		expect(chordListEntries([{ label: 'C', symbol: 'C' }], [])).toEqual([]);
	});

	it('leaves the natural fit alone when it already respects the selected rows', () => {
		expect(chordListColumns(3, 5, 3)).toBeNull();
		expect(chordListColumns(3, 5, 2)).toBeNull();
		expect(chordListColumns(3, 5, 1)).toBeNull();
		expect(chordListColumns(12, 3, 4)).toBeNull();
		expect(chordListColumns(12, 2, 6)).toBeNull();
		expect(chordListColumns(3, 1, 3)).toBeNull();
	});

	it('forces extra columns only when the rows would otherwise be exceeded', () => {
		expect(chordListColumns(12, 2, 4)).toBe(6);
		expect(chordListColumns(3, 1, 2)).toBe(3);
		expect(chordListColumns(12, 0, 4)).toBeNull();
	});

	it('keeps five rows in the preview for unlimited rows', () => {
		expect(chordListPreviewCount(0, 100)).toBe(15);
		expect(chordListPreviewCount(0, 50)).toBe(30);
		expect(chordListPreviewCount(0, 200)).toBe(5);
	});

	it('adds enough chords to always overflow for fixed rows', () => {
		expect(chordListPreviewCount(1, 100)).toBe(7);
		expect(chordListPreviewCount(5, 50)).toBe(35);
	});

	it('keeps the preview width fixed regardless of size', () => {
		expect(chordListPreviewMaxWidth()).toBe('20em');
	});

	it('maps unlimited rows to the last slider step', () => {
		expect(rowsToSlider(0)).toBe(6);
		expect(sliderToRows(6)).toBe(0);
		expect(sliderToRows(3)).toBe(3);
	});
});
