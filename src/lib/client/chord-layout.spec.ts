import { describe, expect, it } from 'vitest';
import { chordOffsets, chordOffsetsByLine, continuationStarts } from './chord-layout.js';

describe('chord placement', () => {
	it('keeps labels at their lyric anchors when there is room', () => {
		expect(
			chordOffsets(
				[
					{ left: 0, width: 25 },
					{ left: 40, width: 20 },
					{ left: 80, width: 30 }
				],
				4
			)
		).toEqual([0, 0, 0]);
	});

	it('moves later labels just enough to clear earlier ones', () => {
		expect(
			chordOffsets(
				[
					{ left: 100, width: 35 },
					{ left: 120, width: 20 },
					{ left: 135, width: 40 }
				],
				4
			)
		).toEqual([0, 19, 28]);
	});

	it('resolves overlaps per visual line when a row wraps', () => {
		expect(
			chordOffsetsByLine(
				[
					{ left: 0, width: 30, top: 10 },
					{ left: 10, width: 30, top: 10 },
					{ left: 0, width: 30, top: 60 },
					{ left: 10, width: 30, top: 60 }
				],
				4
			)
		).toEqual([0, 24, 0, 24]);
	});

	it('ignores horizontal overlap between different visual lines', () => {
		expect(
			chordOffsetsByLine(
				[
					{ left: 0, width: 80, top: 10 },
					{ left: 5, width: 40, top: 60 }
				],
				4
			)
		).toEqual([0, 0]);
	});
});

describe('wrapped row structure', () => {
	it('marks the first column of every continuation line', () => {
		expect(continuationStarts([10, 10, 60, 60, 110])).toEqual([false, false, true, false, true]);
	});

	it('marks nothing while the row fits on one line', () => {
		expect(continuationStarts([10, 10, 10])).toEqual([false, false, false]);
	});

	it('treats sub-pixel differences on the same line as one line', () => {
		expect(continuationStarts([10.2, 10.4, 60])).toEqual([false, false, true]);
	});
});
