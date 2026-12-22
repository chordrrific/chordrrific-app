import * as library from 'chordsheetjs';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { chordDiagramShapes } from '../chord-diagrams.js';
import { parseSongKey } from '../viewer-music.js';

interface PianoPosition {
	frets: string[];
	midi: number[];
}

interface PianoChord {
	positions: PianoPosition[];
}

interface PianoCatalog {
	chords: Record<string, PianoChord[]>;
}

function catalog(): PianoCatalog {
	return JSON.parse(readFileSync(new URL('./piano-chords.json', import.meta.url), 'utf8')) as PianoCatalog;
}

describe('DATA-001: notas MIDI del catálogo de piano', () => {
	it('C01: cada nota escrita tiene su nota MIDI correspondiente en la octava 60–71', () => {
		const positions = Object.values(catalog().chords).flatMap((chords) =>
			chords.flatMap((chord) => chord.positions)
		);
		expect(positions).toHaveLength(528);
		const incomplete = positions.filter((position) => position.midi.length !== position.frets.length);
		expect(incomplete).toHaveLength(0);
		for (const position of positions) {
			for (const [index, note] of position.frets.entries()) {
				const pitchClass = parseSongKey(note)?.pitchClass;
				expect(pitchClass, note).toBeDefined();
				expect(position.midi[index], note).toBe(60 + pitchClass!);
			}
		}
	});

	it('C02: completar MIDI conserva las formas de C, Cm y Cdim', async () => {
		for (const [symbol, notes] of [
			['C', [0, 4, 7]],
			['Cm', [0, 3, 7]],
			['Cdim', [0, 3, 6]]
		] as const) {
			expect(await chordDiagramShapes(library, `[${symbol}]Uno`, symbol, 'piano')).toEqual([
				{ kind: 'piano', notes, bassPitchClass: null }
			]);
		}
	});
});
