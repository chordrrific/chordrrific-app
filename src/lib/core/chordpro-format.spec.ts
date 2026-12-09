import { describe, expect, it } from 'vitest';
import { formatChordPro } from './chordpro-format.js';

describe('ChordPro formatting', () => {
	it('keeps directive-shaped text inside comments on one line without an escape', () => {
		const source =
			'{title: ¡AY! DEL CHIQUIRRITÍN}\n\n{transpose}\n\n{comment: \\{title: Esto no vale}}';
		const expected =
			'{title: ¡AY! DEL CHIQUIRRITÍN}\n\n{transpose}\n\n{comment: {title: Esto no vale}}';
		expect(formatChordPro(source)).toBe(expected);
		expect(formatChordPro(expected)).toBe(expected);
		expect(formatChordPro('{title: T}\n{c {title: texto}}')).toBe(
			'{title: T}\n{comment: {title: texto}}'
		);
		expect(formatChordPro('{title: T}\n{comment: \\{title: texto}}{transpose: 1}')).toBe(
			'{title: T}\n{comment: {title: texto}}\n{transpose: 1}'
		);
	});
	it('moves metadata in original order and keeps leading controls after it', () => {
		const source =
			'{transpose: 1}\n{capo 2}\n{artist Uno}\n{title Primera}\n[C]Hola\n{artist Dos}\n{title Segunda}';
		const result = formatChordPro(source);
		expect(result).toBe(
			'{artist: Uno}\n{title: Primera}\n{artist: Dos}\n{title: Segunda}\n{transpose: 1}\n{capo: 2}\n[C]Hola'
		);
		expect(formatChordPro(result)).toBe(result);
	});

	it('folds consecutive controls in order, using the last surviving suffix', () => {
		const source =
			'{title: Test}\n{transpose: 2f}\n\n{transpose: -1s}\n{transpose}\n{transpose: 3f}\n{capo: 1}\n\n{capo 4}\n[C]Hola';
		expect(formatChordPro(source)).toBe('{title: Test}\n{transpose: 5f}\n{capo: 4}\n[C]Hola');
	});
	it.each([
		['{transpose 2}\n{transpose}', ''],
		['{transpose 2}\n{transpose}\n{transpose 3}', '{transpose: 3}'],
		['{transpose 2f}\n{transpose -1}', '{transpose: 1}'],
		['{transpose 2}\n{transpose 3}\n{transpose}', '{transpose: 2}']
	])('resolves transpositions in source order: %s', (directives, expected) => {
		const formatted = formatChordPro(`{title: Test}\n${directives}`);
		expect(formatted).toBe(`{title: Test}${expected ? `\n${expected}` : ''}`);
		expect(formatChordPro(formatted)).toBe(formatted);
	});
	it('folds controls across internal comments without discarding them', () => {
		expect(formatChordPro('{title: Test}\n{transpose: 1}\n# note\n{transpose: 2}\n[C]Hola')).toBe(
			'{title: Test}\n{transpose: 3}\n# note\n[C]Hola'
		);
	});

	it.each([
		'{title: Test}\n{start_of_verse}\nHola',
		'{title: Test}\n{start_of_verse}\n{end_of_verse}',
		'{title: Test}\n{x_chordrrific_start_of_bis}\n{x_chordrrific_end_of_bis}',
		'{title: Test}\n{end_of_verse}',
		'{title: Test}\n{start_of_chorus}\n{start_of_chorus}\nHola\n{end_of_chorus}\n{end_of_chorus}',
		'{title: Test}\n{comment hola',
		'{title: Test}\n{artist}'
	])('rejects invalid content without producing a formatted copy: %s', (source) => {
		expect(() => formatChordPro(source)).toThrow(/Line \d+:/);
	});

	it('keeps literal content inside raw environments', () => {
		const source = '{title: Test}\n{start_of_svg}\n<title>{title: Literal}</title>\n{end_of_svg}';
		expect(formatChordPro(source)).toContain('<title>{title: Literal}</title>');
		expect(
			formatChordPro(
				'{title: Test}\n{start_of_svg}\n\n\n{transpose: 1}\n{transpose: 2}\n{end_of_svg}'
			)
		).toContain('{start_of_svg}\n\n\n{transpose: 1}\n{transpose: 2}\n{end_of_svg}');
		expect(formatChordPro('{title: Test}\n# {artist: Literal}\n[C]Hola')).toContain(
			'# {artist: Literal}'
		);
	});
});
