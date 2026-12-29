import { describe, expect, it } from 'vitest';
import { exportChordPro, splitImportedChordPro } from './song-sharing.js';

describe('ChordPro sharing format', () => {
	it('exports multiple songs with their saved collection positions and separates them', () => {
		const songs = [
			{
				content: '{title: Uno}\n[C]Primera\n',
				collections: [
					{ name: 'Zeta', order: 8 },
					{ name: 'Prueba', order: 2 }
				]
			},
			{ content: '{title: Dos}\n[G]Segunda', collections: [] }
		];
		expect(exportChordPro(songs)).toBe(
			'{x_chordrrific_collection name="Prueba" order="2"}\n' +
				'{x_chordrrific_collection name="Zeta" order="8"}\n' +
				'{title: Uno}\n[C]Primera\n\n{new_song}\n\n{title: Dos}\n[G]Segunda'
		);
		expect(songs[0].content).toBe('{title: Uno}\n[C]Primera\n');
		expect(exportChordPro(songs, false)).not.toContain('x_chordrrific_collection');
	});

	it('round-trips quoted collection names without saving import directives', () => {
		const content = exportChordPro([
			{
				content: '{title: Canción}\n[C]Letra',
				collections: [{ name: 'Navidad "2026"', order: 10 }]
			}
		]);
		expect(splitImportedChordPro(content)).toEqual([
			{
				content: '{title: Canción}\n[C]Letra',
				collections: [{ name: 'Navidad "2026"', order: 10 }]
			}
		]);
	});

	it('accepts a leading new_song and the standard ns alias', () => {
		expect(splitImportedChordPro('{new_song}\n{title: Uno}\n\n{ns}\n\n{title: Dos}')).toEqual([
			{ content: '{title: Uno}', collections: [] },
			{ content: '{title: Dos}', collections: [] }
		]);
	});

	it('accepts labelled separators and ignores text beside a separator', () => {
		expect(
			splitImportedChordPro(
				'{new_song: Estribillo}\n{title: Uno}\n\n{ns: Etiqueta}\n\n{title: Dos}'
			)
		).toEqual([
			{ content: '{title: Uno}', collections: [] },
			{ content: '{title: Dos}', collections: [] }
		]);
		expect(splitImportedChordPro('{new_song} a media línea\n{title: Uno}')).toEqual([
			{ content: '{new_song} a media línea\n{title: Uno}', collections: [] }
		]);
	});

	it('rejects malformed or duplicated collection metadata', () => {
		expect(() =>
			splitImportedChordPro('{x_chordrrific_collection name="Prueba" order="0"}\n{title: Uno}')
		).toThrow('Collection order');
		expect(() =>
			splitImportedChordPro('{x_chordrrific_collection name="Prueba"}\n{title: Uno}')
		).toThrow('Invalid x_chordrrific_collection');
		expect(() =>
			splitImportedChordPro(
				'{x_chordrrific_collection name="Prueba" order="1"}\n' +
					'{x_chordrrific_collection name="Prueba" order="2"}\n{title: Uno}'
			)
		).toThrow('Duplicate collection');
	});
});
