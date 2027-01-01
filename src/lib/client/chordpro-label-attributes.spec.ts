import * as library from 'chordsheetjs';
import { describe, expect, it } from 'vitest';
import { parseAssistantSong, serializeAssistantSong } from '#lib/client/assistant-song.js';
import { renderSongPreview } from '#lib/client/song-preview.js';
import { formatChordPro } from '#lib/core/chordpro-format.js';

describe('FORMAT-001: rótulos en Editor asistido y Visor', () => {
	it('C02: la referencia normalizada sigue resolviendo su Estribillo', () => {
		const saved = formatChordPro(
			'{title: Rótulos}\n{start_of_chorus: Final}\n[C]Dos\n{end_of_chorus}\n{chorus: Final}'
		);
		const label = renderSongPreview(library, saved, 'symbol', 0, 'label');
		expect(label.error).toBeNull();
		expect(label.blocks.find((block) => block.kind === 'chorus-label')).toMatchObject({
			sectionLabel: 'Final'
		});
		const expanded = renderSongPreview(library, saved, 'symbol', 0, 'expanded');
		expect(expanded.error).toBeNull();
		expect(
			expanded.blocks.flatMap((block) =>
				block.kind === 'section' && block.section === 'chorus' ? [block.label] : []
			)
		).toEqual(['Final', 'Final']);
	});

	it('C03: lee rótulos directos y explícitos y guarda solo atributos', () => {
		const source = [
			'{title: Rótulos}',
			'{start_of_verse: Entrada}',
			'Uno',
			'{end_of_verse}',
			'{start_of_chorus label="Final"}',
			'Dos',
			'{end_of_chorus}',
			'{start_of_bridge: Interludio}',
			'Tres',
			'{end_of_bridge}',
			'{chorus: Final}'
		].join('\n');
		const song = parseAssistantSong(source);
		expect(song.body.map((block) => [block.kind, block.label])).toEqual([
			['verse', 'Entrada'],
			['chorus', 'Final'],
			['bridge', 'Interludio'],
			['chorus-reference', 'Final']
		]);
		const saved = serializeAssistantSong(song);
		for (const directive of [
			'{start_of_verse label="Entrada"}',
			'{start_of_chorus label="Final"}',
			'{start_of_bridge label="Interludio"}',
			'{chorus label="Final"}'
		])
			expect(saved).toContain(directive);
		expect(parseAssistantSong(saved).body.map((block) => block.label)).toEqual(
			song.body.map((block) => block.label)
		);
	});
});
