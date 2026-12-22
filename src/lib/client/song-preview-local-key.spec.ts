import * as library from 'chordsheetjs';
import { describe, expect, it } from 'vitest';
import { formatChordPro } from '#lib/core/chordpro-format.js';
import { renderSongPreview, type PreviewPart } from './song-preview.js';

function chords(parts: PreviewPart[]): string[] {
	return parts.flatMap((part) =>
		part.kind === 'line'
			? part.segments.map((segment) => segment.chord).filter(Boolean)
			: part.kind === 'bis'
				? chords(part.parts)
				: []
	);
}

describe('KEY-001: tonalidad mostrada en el visor', () => {
	it('C01: cada tramo usa su propia tonalidad al mostrar grados', () => {
		const preview = renderSongPreview(
			library,
			'{title: Dos tonalidades}\n{key: C}\n[C]Primera\n{key: G}\n[G]Segunda',
			'number',
			0
		);
		expect(preview.error).toBeNull();
		expect(
			preview.blocks.flatMap((block) => (block.kind === 'section' ? chords(block.parts) : []))
		).toEqual(['1', '1']);
	});

	it('C02: el primer {key} explícito prevalece aunque venga después de un acorde', () => {
		const preview = renderSongPreview(
			library,
			'{title: Cambio}\n[C]Intro\n{key: G}\n[G]Verso',
			'symbol',
			0
		);
		expect(preview.error).toBeNull();
		expect(preview.originalKey).toEqual({ pitchClass: 7, minor: false });
	});

	it('C03: sin {key}, el primer acorde menor indica tonalidad menor', () => {
		const preview = renderSongPreview(library, '[Am]Inicio [Dm]continuación', 'symbol', 0);
		expect(preview.error).toBeNull();
		expect(preview.originalKey).toEqual({ pitchClass: 9, minor: true });
	});

	it('C04 y C05: la primera tonalidad efectiva se muestra como original', () => {
		const folded = formatChordPro(
			'{title: Cambio}\n[C]Intro\n{key: C}\n{comment: cambio}\n{key: G}\n[G]Verso'
		);
		const foldedPreview = renderSongPreview(library, folded, 'symbol', 0);
		expect(foldedPreview.error).toBeNull();
		expect(foldedPreview.originalKey).toEqual({ pitchClass: 7, minor: false });

		const separate = renderSongPreview(
			library,
			'{title: Cambio}\n{key: C}\n[C]Primera\n{key: G}\n[G]Segunda',
			'symbol',
			0
		);
		expect(separate.error).toBeNull();
		expect(separate.originalKey).toEqual({ pitchClass: 0, minor: false });
	});
});
