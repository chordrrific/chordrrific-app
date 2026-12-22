import * as library from 'chordsheetjs';
import { describe, expect, it } from 'vitest';
import { chordDiagramShapes } from './chord-diagrams.js';

describe('DIAG-001: diagramas para raíces enarmónicas', () => {
	it('C01: la guitarra ofrece formas para Do♯, Re♭, Fa♯ y Sol♭', async () => {
		for (const symbol of ['C#', 'Db', 'F#', 'Gb']) {
			const shapes = await chordDiagramShapes(library, '[C]x', symbol, 'guitar');
			expect(shapes.length, `${symbol} no tiene formas de guitarra`).toBeGreaterThan(0);
			expect(shapes[0]).toMatchObject({ kind: 'fretted' });
		}
		const cSharp = await chordDiagramShapes(library, '[C]x', 'C#', 'guitar');
		const dFlat = await chordDiagramShapes(library, '[C]x', 'Db', 'guitar');
		expect(dFlat).toEqual(cSharp);
		const fSharp = await chordDiagramShapes(library, '[C]x', 'F#', 'guitar');
		const gFlat = await chordDiagramShapes(library, '[C]x', 'Gb', 'guitar');
		expect(gFlat).toEqual(fSharp);
		const c = await chordDiagramShapes(library, '[C]x', 'C', 'guitar');
		expect(c.length).toBeGreaterThan(0);
	});

	it('C02: el piano ofrece formas para Do♯, Re♭, Fa♯ y Sol♭', async () => {
		for (const symbol of ['C#', 'Db', 'F#', 'Gb']) {
			const shapes = await chordDiagramShapes(library, '[C]x', symbol, 'piano');
			expect(shapes.length, `${symbol} no tiene formas de piano`).toBeGreaterThan(0);
			expect(shapes[0]).toMatchObject({ kind: 'piano' });
		}
		const cSharp = await chordDiagramShapes(library, '[C]x', 'C#', 'piano');
		const dFlat = await chordDiagramShapes(library, '[C]x', 'Db', 'piano');
		expect(dFlat).toEqual(cSharp);
		const defined = await chordDiagramShapes(
			library,
			'{define: C# keys 0 4 7}\n[C#]x',
			'C#',
			'piano'
		);
		expect(defined[0]).toMatchObject({ kind: 'piano', notes: [1, 5, 8] });
	});

	it('C03: el ukelele conserva sus formas para las mismas raíces', async () => {
		for (const symbol of ['C#', 'Db', 'F#', 'Gb']) {
			const shapes = await chordDiagramShapes(library, '[C]x', symbol, 'ukulele');
			expect(shapes.length, `${symbol} no tiene formas de ukelele`).toBeGreaterThan(0);
		}
		const c = await chordDiagramShapes(library, '[C]x', 'C', 'ukulele');
		expect(c.length).toBeGreaterThan(0);
	});
});
