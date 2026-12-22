import { describe, expect, it } from 'vitest';
import { formatChordPro } from './chordpro-format.js';

describe('KEY-002-C01: una tonalidad solo tiene raíz y calidad', () => {
	it('rechaza extensión, acorde suspendido, acorde disminuido y bajo', () => {
		for (const value of ['C7', 'Cmaj7', 'Csus4', 'Cdim', 'C/G'])
			expect(() => formatChordPro(`{title: Cambio}\n{key: ${value}}`), value).toThrow(
				/Invalid song key/i
			);
		expect(formatChordPro('{title: Cambio}\n{key: Cm}')).toContain('{key: Cm}');
	});
});
