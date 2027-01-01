import { describe, expect, it } from 'vitest';
import { formatChordPro } from '#lib/core/chordpro-format.js';

describe('FORMAT-001: rótulos ChordPro como atributo explícito', () => {
	it('C01: normaliza los tres inicios de bloque y queda estable', () => {
		const source = [
			'{title: Rótulos}',
			'{start_of_verse: Entrada}',
			'Uno',
			'{end_of_verse}',
			'{start_of_chorus: Final}',
			'Dos',
			'{end_of_chorus}',
			'{start_of_bridge: Interludio}',
			'Tres',
			'{end_of_bridge}'
		].join('\n');
		const saved = formatChordPro(source);
		for (const directive of [
			'{start_of_verse label="Entrada"}',
			'{start_of_chorus label="Final"}',
			'{start_of_bridge label="Interludio"}'
		])
			expect(saved).toContain(directive);
		expect(formatChordPro(saved)).toBe(saved);
	});

	it('C02 y C03: normaliza la referencia y deja sin atributo los rótulos vacíos', () => {
		const source = [
			'{title: Rótulos}',
			'{start_of_chorus: Final}',
			'Dos',
			'{end_of_chorus}',
			'{chorus: Final}',
			'{start_of_verse}',
			'Uno',
			'{end_of_verse}',
			'{chorus}'
		].join('\n');
		const saved = formatChordPro(source);
		expect(saved).toContain('{chorus label="Final"}');
		expect(saved).toContain('{start_of_verse}');
		expect(saved).toContain('{chorus}');
		expect(formatChordPro(saved)).toBe(saved);
	});

	it('C04: conserva repeat y label en BIS sin inventar un rótulo ausente', () => {
		const source = [
			'{title: Rótulos}',
			'{start_of_verse}',
			'{x_chordrrific_start_of_bis repeat="2" label="Todos"}',
			'Uno',
			'{x_chordrrific_end_of_bis}',
			'{x_chordrrific_start_of_bis repeat="3"}',
			'Dos',
			'{x_chordrrific_end_of_bis}',
			'{end_of_verse}'
		].join('\n');
		const saved = formatChordPro(source);
		expect(saved).toContain('{x_chordrrific_start_of_bis repeat="2" label="Todos"}');
		expect(saved).toContain('{x_chordrrific_start_of_bis repeat="3"}');
		expect(formatChordPro(saved)).toBe(saved);
	});
});
