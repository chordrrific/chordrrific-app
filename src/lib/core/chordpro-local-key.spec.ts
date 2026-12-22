import { describe, expect, it } from 'vitest';
import { formatChordPro } from './chordpro-format.js';

function ordered(content: string, parts: string[]): void {
	let last = -1;
	for (const part of parts) {
		const next = content.indexOf(part, last + 1);
		expect(next, `Falta o está fuera de orden: ${part}`).toBeGreaterThan(last);
		last = next;
	}
}

describe('KEY-001: posición y alcance de {key} al guardar', () => {
	it('C01: cada tonalidad conserva su posición y convierte solo los acordes posteriores', () => {
		const saved = formatChordPro(
			'{title: Dos tonalidades}\n{key: C}\n[1]Primera\n{key: G}\n[1]Segunda'
		);
		ordered(saved, ['{key: C}', '[C]Primera', '{key: G}', '[G]Segunda']);
	});

	it('C04: una serie sin contenido musical conserva solo la última tonalidad en su sitio', () => {
		const saved = formatChordPro(
			'{title: Cambio}\n[C]Intro\n{key: C}\n\n{comment: cambio}\n{new_page}\n{key: G}\n[G]Verso'
		);
		expect(saved.match(/\{key:/g)).toHaveLength(1);
		ordered(saved, ['[C]Intro', '{comment: cambio}', '{new_page}', '{key: G}', '[G]Verso']);
	});

	it('C05: la letra o un acorde entre dos tonalidades conserva ambas', () => {
		const saved = formatChordPro('{title: Dos tramos}\n{key: C}\n[C]Primera\n{key: G}\n[G]Segunda');
		expect(saved.match(/\{key:/g)).toHaveLength(2);
		ordered(saved, ['{key: C}', '[C]Primera', '{key: G}', '[G]Segunda']);
	});

	it('C08: una tonalidad posterior no convierte un acorde relativo anterior', () => {
		expect(() => formatChordPro('{title: Inicio}\n[1]Intro\n{key: C}\n[1]Verso')).toThrow(
			/song key is required/i
		);
		expect(formatChordPro('{title: Inicio}\n[G]Intro\n{key: C}\n[1]Verso')).toContain('[C]Verso');
	});

	it('C09: transposición y límites de sección interrumpen la serie', () => {
		const transpose = formatChordPro(
			'{title: Cambio}\n{key: C}\n{transpose: 2}\n{key: G}\n[G]Verso'
		);
		ordered(transpose, ['{key: C}', '{transpose: 2}', '{key: G}', '[G]Verso']);
		const section = formatChordPro(
			'{title: Cambio}\n{key: C}\n{start_of_verse}\n{key: G}\n[G]Verso\n{end_of_verse}'
		);
		ordered(section, ['{key: C}', '{start_of_verse}', '{key: G}', '[G]Verso']);
	});
});
