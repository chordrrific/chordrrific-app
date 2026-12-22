import * as library from 'chordsheetjs';
import { describe, expect, it } from 'vitest';
import { renderSongPreview, type PreviewBlock, type SongPreview } from './song-preview.js';

const content = '{title: Minúsculas}\n[la7]Primera [do]segunda [rem]tercera';

function visibleSong(preview: SongPreview): {
	lyrics: string;
	chords: string[];
} {
	const section = preview.blocks.find(
		(block): block is Extract<PreviewBlock, { kind: 'section' }> => block.kind === 'section'
	);
	if (!section) return { lyrics: '', chords: [] };
	const lines = section.parts.filter((part) => part.kind === 'line');
	return {
		lyrics: lines.map((line) => line.segments.map((segment) => segment.lyrics).join('')).join('\n'),
		chords: lines.flatMap((line) =>
			line.segments.map((segment) => segment.chord).filter((chord) => chord !== '')
		)
	};
}

describe('PREVIEW-001: solfeo en minúsculas en la vista previa', () => {
	it('C01: mantiene letra y acordes menores visibles sin transponer', () => {
		const preview = renderSongPreview(library, content, 'symbol', 0);
		expect(preview.error).toBeNull();
		expect(visibleSong(preview)).toEqual({
			lyrics: 'Primera segunda tercera',
			chords: ['Am7', 'Cm', 'Dm']
		});
	});

	it('C02: transpone la vista dos semitonos sin cambiar el ChordPro', () => {
		const preview = renderSongPreview(library, content, 'symbol', 2);
		expect(preview.error).toBeNull();
		const visible = visibleSong(preview);
		expect(visible.lyrics).toBe('Primera segunda tercera');
		expect(visible.chords).toEqual(expect.arrayContaining(['Bm7', 'Dm']));
		expect(content).toBe('{title: Minúsculas}\n[la7]Primera [do]segunda [rem]tercera');
	});
});
