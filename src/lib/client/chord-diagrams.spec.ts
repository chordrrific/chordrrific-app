import * as library from 'chordsheetjs';
import { describe, expect, it } from 'vitest';
import { chordDiagramShapes } from './chord-diagrams.js';

describe('chord diagrams', () => {
	it('loads guitar, ukulele and piano shapes for the same chord', async () => {
		const guitar = await chordDiagramShapes(library, '[C]Song', 'C', 'guitar');
		const ukulele = await chordDiagramShapes(library, '[C]Song', 'C', 'ukulele');
		const piano = await chordDiagramShapes(library, '[C]Song', 'C', 'piano');

		expect(guitar[0]).toMatchObject({
			kind: 'fretted',
			frets: [null, 3, 2, 0, 1, 0]
		});
		expect(guitar.length).toBeGreaterThan(1);
		expect(ukulele[0]).toMatchObject({ kind: 'fretted', frets: [0, 0, 0, 3] });
		expect(piano[0]).toEqual({ kind: 'piano', notes: [0, 4, 7], bassPitchClass: null });
	});

	it('prioritizes a song-defined fingering over the bundled guitar forms', async () => {
		const content = '{define: C base-fret 3 frets 1 1 1 1 1 1}\n[C]Song';
		const shapes = await chordDiagramShapes(library, content, 'C', 'guitar');
		expect(shapes[0]).toMatchObject({
			kind: 'fretted',
			baseFret: 3,
			frets: [3, 3, 3, 3, 3, 3]
		});
		expect(shapes.length).toBeGreaterThan(1);
	});

	it('keeps a piano inversion defined with keys ahead of the catalog', async () => {
		const content = '{define: C keys 4 7 12}\n[C]Song';
		const shapes = await chordDiagramShapes(library, content, 'C', 'piano');
		expect(shapes[0]).toEqual({ kind: 'piano', notes: [4, 7, 12], bassPitchClass: null });
		expect(shapes[1]).toEqual({ kind: 'piano', notes: [0, 4, 7], bassPitchClass: null });
	});

	it('marks the displayed slash bass on a piano diagram', async () => {
		const shapes = await chordDiagramShapes(library, '[C/E]Song', 'C/E', 'piano');
		expect(shapes[0]).toMatchObject({
			kind: 'piano',
			notes: [0, 4, 7],
			bassPitchClass: 4
		});
	});

	it('uses slash chord fingerings and checks the bass on ukulele fallback forms', async () => {
		const guitar = await chordDiagramShapes(library, '[C/E]Song', 'C/E', 'guitar');
		const ukulele = await chordDiagramShapes(library, '[C/E]Song', 'C/E', 'ukulele');
		expect(guitar.length).toBeGreaterThan(0);
		expect(ukulele.length).toBeGreaterThan(0);
		expect(ukulele[0]).toMatchObject({ kind: 'fretted', frets: [0, 4, 3, 3] });
	});

	it('does not duplicate a catalog piano form when the song defines the same keys', async () => {
		const shapes = await chordDiagramShapes(
			library,
			'{define: C keys 0 4 7}\n[C]Song',
			'C',
			'piano'
		);
		expect(shapes).toEqual([{ kind: 'piano', notes: [0, 4, 7], bassPitchClass: null }]);
	});

	it('still offers a bundled shape when an edited ChordPro draft is incomplete', async () => {
		const shapes = await chordDiagramShapes(library, '{', 'C', 'guitar');
		expect(shapes.length).toBeGreaterThan(0);
	});
});
