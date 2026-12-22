import { describe, expect, it } from 'vitest';
import {
	canInsertAssistantNode,
	newAssistantNode,
	normalizeSongForSave,
	parseAssistantSong,
	serializeAssistantSong
} from './assistant-song.js';

function ordered(content: string, parts: string[]): void {
	let last = -1;
	for (const part of parts) {
		const next = content.indexOf(part, last + 1);
		expect(next, `Falta o está fuera de orden: ${part}`).toBeGreaterThan(last);
		last = next;
	}
}

describe('KEY-001: editor asistido', () => {
	it('C06: inserta una tonalidad entre bloques y la recupera allí', () => {
		const song = parseAssistantSong(
			'{title: Cambio}\n{key: C}\n{start_of_verse}\n[C]Primera\n{end_of_verse}\n{start_of_chorus}\n[G]Segunda\n{end_of_chorus}'
		);
		expect(canInsertAssistantNode('key', null, 0)).toBe(true);
		const local = newAssistantNode('key');
		local.value = 'G';
		song.body.splice(1, 0, local);
		const saved = normalizeSongForSave(serializeAssistantSong(song));
		ordered(saved, ['{key: C}', '[C]Primera', '{key: G}', '[G]Segunda']);
		expect(parseAssistantSong(saved).body.map((node) => node.kind)).toEqual([
			'verse',
			'key',
			'chorus'
		]);
	});

	it('C07: inserta una tonalidad entre líneas de versos, estribillos y puentes', () => {
		for (const parent of ['verse', 'chorus', 'bridge'] as const)
			expect(canInsertAssistantNode('key', parent, 0)).toBe(true);
		for (const parent of ['comment', 'bis'] as const)
			expect(canInsertAssistantNode('key', parent, parent === 'bis' ? 1 : 0)).toBe(false);

		const song = parseAssistantSong(
			'{title: Cambio}\n{key: C}\n{start_of_verse}\n[C]Uno\n\n[G]Dos\n{end_of_verse}'
		);
		const verse = song.body[0];
		expect(verse.kind).toBe('verse');
		expect(verse.children?.map((node) => node.kind)).toEqual(['text', 'text']);
		const local = newAssistantNode('key');
		local.value = 'G';
		verse.children?.splice(1, 0, local);
		const saved = normalizeSongForSave(serializeAssistantSong(song));
		ordered(saved, ['{start_of_verse}', '[C]Uno', '{key: G}', '[G]Dos', '{end_of_verse}']);
		const reopened = parseAssistantSong(saved);
		expect(reopened.body[0].children?.map((node) => node.kind)).toEqual(['text', 'key', 'text']);
	});
});
