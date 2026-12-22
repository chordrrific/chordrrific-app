import * as chordSheetLibrary from 'chordsheetjs';
import { describe, expect, it } from 'vitest';
import { assistantChordRow } from './assistant-chord-row.js';

function symbols(content: string, key = ''): string[] {
	return assistantChordRow('', content, 'symbol', key, chordSheetLibrary).map((item) => item.chord);
}

const basic = ['C', 'Cm', 'D', 'Dm', 'E', 'Em', 'F', 'Fm', 'G', 'Gm', 'A', 'Am', 'B', 'Bm'];

describe('CHORD-006: acordes frecuentes del editor asistido', () => {
	it('C01: sin acordes ni tonalidad conserva las catorce opciones básicas', () => {
		expect(symbols('')).toEqual(basic);
	});

	it('C02: Do mayor sitúa la tonalidad y su campo antes de las opciones básicas', () => {
		const actual = symbols('{title: Prueba}\n{key: C}', 'C');
		expect(actual).toEqual([
			'C',
			'Dm',
			'Em',
			'F',
			'G',
			'Am',
			'Bdim',
			'Cm',
			'D',
			'E',
			'Fm',
			'Gm',
			'A',
			'B',
			'Bm'
		]);
	});

	it('C03: La menor añade primero el campo natural y después las tres novedades del armónico', () => {
		const actual = symbols('{key: Am}', 'Am');
		expect(actual.slice(0, 10)).toEqual([
			'Am',
			'Bdim',
			'C',
			'Dm',
			'Em',
			'F',
			'G',
			'Caug',
			'E',
			'G#dim'
		]);
		expect(new Set(actual).size).toBe(actual.length);
		expect(actual.slice(10)).toEqual(basic.filter((chord) => !actual.slice(0, 10).includes(chord)));
	});

	it('C04: acordes y tonalidad escritos abren la fila en orden y sin repeticiones', () => {
		const actual = symbols('{key: C}\n[G7] [Am] [C] [G7]', 'C');
		expect(actual.slice(0, 8)).toEqual(['C', 'G7', 'Am', 'Dm', 'Em', 'F', 'G', 'Bdim']);
		expect(new Set(actual).size).toBe(actual.length);
	});

	it('C05: el campo del bloque tiene prioridad y los demás siguen el orden de sus claves', () => {
		const content = '{key: C}\n[C]Uno\n{key: G}\n[G]Dos\n{key: C}\n[C]Tres';
		const inG = symbols(content, 'G');
		const inC = symbols(content, 'C');
		expect(inG.slice(0, 10)).toEqual(['C', 'G', 'Am', 'Bm', 'D', 'Em', 'F#dim', 'Dm', 'F', 'Bdim']);
		expect(inC.slice(0, 10)).toEqual(['C', 'G', 'Dm', 'Em', 'F', 'Am', 'Bdim', 'Bm', 'D', 'F#dim']);
		expect(new Set(inG).size).toBe(inG.length);
		const solfege = assistantChordRow('', content, 'solfege', 'G', chordSheetLibrary);
		expect(solfege.find((item) => item.chord === 'G')?.label).toBe('Sol');
	});

	it('C06: sin clave, G7 infiere Sol mayor y Am7 infiere La menor', () => {
		expect(symbols('[G7]Uno').slice(0, 8)).toEqual([
			'G7',
			'G',
			'Am',
			'Bm',
			'C',
			'D',
			'Em',
			'F#dim'
		]);
		expect(symbols('[Am7]Uno').slice(0, 11)).toEqual([
			'Am7',
			'Am',
			'Bdim',
			'C',
			'Dm',
			'Em',
			'F',
			'G',
			'Caug',
			'E',
			'G#dim'
		]);
	});
});
