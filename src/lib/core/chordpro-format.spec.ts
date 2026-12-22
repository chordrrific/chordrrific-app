import { describe, expect, it } from 'vitest';
import { formatChordPro } from './chordpro-format.js';

describe('ChordPro formatting', () => {
	it('recognizes code comments only when # is the first character', () => {
		const source = '{title: Test}\n# código\n # texto\n\\# literal';
		const formatted = formatChordPro(source);
		expect(formatted).toContain('# código');
		expect(formatted).toContain(' # texto');
		expect(formatted).toContain('\\# literal');
		expect(formatChordPro(formatted)).toBe(formatted);
		expect(() =>
			formatChordPro(
				'{title: Test}\n{x_chordrrific_start_of_bis}\n # texto\n{x_chordrrific_end_of_bis}'
			)
		).not.toThrow();
		expect(() =>
			formatChordPro(
				'{title: Test}\n{x_chordrrific_start_of_bis}\n# código\n{x_chordrrific_end_of_bis}'
			)
		).toThrow('Bis needs text outside nested Bis blocks');
	});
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

	it('requires each Bis to have its own text outside nested Bis blocks', () => {
		const start = '{x_chordrrific_start_of_bis}';
		const end = '{x_chordrrific_end_of_bis}';
		for (const middle of [`${start}\nTexto\n${end}`, `{comment: hola}\n${start}\nTexto\n${end}`]) {
			expect(() => formatChordPro(`{title: Test}\n${start}\n${middle}\n${end}`)).toThrow(
				'Line 2: Bis needs text outside nested Bis blocks'
			);
		}
		expect(() =>
			formatChordPro(`{title: Test}\n${start}\nTexto\n${start}\nTexto\n${end}\n${end}`)
		).not.toThrow();
		expect(() =>
			formatChordPro(`{title: Test}\n${start}Texto${start}Texto${end}${end}`)
		).not.toThrow();
	});
	it('reports environment directives inside Bis separately from missing text', () => {
		for (const name of ['start_of_verse', 'start_of_tab', 'start_of_bis', 'end_of_verse']) {
			expect(() =>
				formatChordPro(
					`{title: Test}\n{x_chordrrific_start_of_bis}\nTexto\n{${name}}\n{x_chordrrific_end_of_bis}`
				)
			).toThrow(`Line 4: {${name}} is not allowed inside Bis`);
		}
		expect(() =>
			formatChordPro(
				'{title: Test}\n{x_chordrrific_start_of_bis}\nTexto\n{comment: hola}\n{x_chordrrific_end_of_bis}'
			)
		).not.toThrow();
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
	it('stores solfege, special solfege, bass notes and keys as letter chords', () => {
		const source = '{title: Test}\n{key: Do}\n[Do] [Lam7] [la7] [LA7] [lab] [la#] [Solm7/Mib]';
		const formatted = formatChordPro(source);
		expect(formatted).toContain('{key: C}');
		expect(formatted).toContain('[C] [Am7] [Am7] [A7] [Abm] [A#m] [Gm7/Eb]');
		expect(formatChordPro(formatted)).toBe(formatted);
	});
	it('converts numeric and Roman chords using the song key or its first absolute chord', () => {
		const explicit = formatChordPro('{title: Test}\n{key: C}\n[6m7] [vi7] [V7] [♭VII]');
		expect(explicit).toContain('[Am7] [Am7] [G7] [Bb]');
		expect(formatChordPro('{title: Test}\n{key: F#}\n[7]')).toContain('[F]');
		expect(formatChordPro('{title: Test}\n{key: Gb}\n[IV]')).toContain('[B]');
		const inferred = formatChordPro('{title: Test}\n[Do] [vi7]');
		expect(inferred).toContain('[C] [Am7]');
		expect(formatChordPro('{title: Test}\n{key: C}\n[Do/5]')).toContain('[C/G]');
		expect(formatChordPro(inferred)).toBe(inferred);
	});
	it('normalizes chord directives and comments without changing literal or escaped content', () => {
		const source =
			'{title: Test}\n{define: Do base-fret 1 frets 0 0 0 0 0 0}\n{comment: [Rem] acorde}\n# [Do]\n\\[Do] [*Do]\n{start_of_tab}\n[Do]\n{end_of_tab}';
		const formatted = formatChordPro(source);
		expect(formatted).toContain('{define: C base-fret 1 frets 0 0 0 0 0 0}');
		expect(formatted).toContain('{comment: [Dm] acorde}');
		expect(formatted).toContain('# [Do]');
		expect(formatted).toContain('\\[Do] [*Do]');
		expect(formatted).toContain('{start_of_tab}\n[Do]\n{end_of_tab}');
	});
	it('rejects invalid or unresolvable chords before formatting', () => {
		expect(() => formatChordPro('{title: Test}\n[DoRe]')).toThrow('Invalid chord');
		expect(() => formatChordPro('{title: Test}\n[vi7]')).toThrow('song key is required');
		expect(() => formatChordPro('{title: Test}\n[1/5]')).toThrow('song key is required');
	});
	it('normalizes chord qualities and extension aliases on save', () => {
		const source =
			'{title: Test}\n[La-7] [Cmi7] [Cmin9] [C^7] [C7-5] [Cm7-5] [la7-5] [Cm9^7] [C9^7] [C0] [C+] [Ch9]';
		const formatted =
			'{title: Test}\n[Am7] [Cm7] [Cm9] [Cmaj7] [C7b5] [Cm7b5] [Am7b5] [Cm9maj7] [Cm9maj7] [Cdim] [Caug] [Ch9]';
		expect(formatChordPro(source)).toBe(formatted);
		expect(formatChordPro(formatted)).toBe(formatted);
	});
});

describe('CHORD-003: normalizar cuatro grafías enarmónicas al guardar', () => {
	it('C01: convierte raíces de acordes en letras y solfeo conservando los sufijos', () => {
		const letters = formatChordPro('{title: Test}\n[B#] [E#m7] [Cb] [Fb7]');
		expect(letters).toContain('[C] [Fm7] [B] [E7]');
		const solfege = formatChordPro('{title: Test}\n[Si#] [Mi♯m7] [Do♭] [Fa♭7]');
		expect(solfege).toContain('[C] [Fm7] [B] [E7]');
	});

	it('C02: convierte únicamente la grafía excluida del bajo', () => {
		const saved = formatChordPro('{title: Test}\n[C/E#] [G/Cb] [Am/Fb] [D/B#]');
		expect(saved).toContain('[C/F] [G/B] [Am/E] [D/C]');
	});

	it('C03: convierte las cuatro grafías en directivas de tonalidad', () => {
		for (const [source, expected] of [
			['E#m', 'Fm'],
			['B#', 'C'],
			['Cb', 'B'],
			['Fb', 'E']
		]) {
			expect(formatChordPro(`{title: Test}\n{key: ${source}}`)).toContain(`{key: ${expected}}`);
		}
	});

	it('C04: normaliza el resultado relativo y conserva otras grafías', () => {
		expect(formatChordPro('{title: Test}\n{key: F#}\n[7]')).toContain('[F]');
		expect(formatChordPro('{title: Test}\n{key: Gb}\n[IV]')).toContain('[B]');
		expect(formatChordPro('{title: Test}\n[C#] [Db]')).toContain('[C#] [Db]');
	});
});
