import { describe, expect, it } from 'vitest';
import {
	assistantSongLabels,
	canInsertAssistantNode,
	canMoveAssistantNodeToSlot,
	canReplaceAssistantNode,
	canSwapAssistantNodes,
	canWrapAssistantText,
	duplicateAssistantNode,
	formatAssistantTextFragment,
	isAssistantCodeComment,
	moveAssistantNodeToSlot,
	newAssistantNode,
	normalizeSongForSave,
	parseAssistantSong,
	serializeAssistantSong,
	swapAssistantNodes,
	replaceAssistantNode,
	validateAssistantSong,
	wrapAssistantText
} from './assistant-song.js';

describe('assistant ChordPro conversion', () => {
	it('formats only the edited fragment while retaining literal hashes and directives', () => {
		expect(formatAssistantTextFragment('#Nota\n{comment: literal}\n[La-7]Hola')).toBe(
			'#Nota\n{comment: literal}\n[Am7]Hola'
		);
		expect(formatAssistantTextFragment('[1]Hola', 'C')).toBe('[C]Hola');
	});
	it('hides code comments, but treats indented and escaped hashes as Text', () => {
		const source = '{title: Prueba}\n\nUno\n# código\n # texto\n\\# literal';
		const song = parseAssistantSong(source);
		expect(
			song.body.map((node) => (isAssistantCodeComment(node) ? 'code-comment' : node.kind))
		).toEqual(['text', 'code-comment', 'text']);
		expect(song.body[2].text).toBe(' # texto\n# literal');
		expect(serializeAssistantSong(song)).toContain('# código\n\n # texto\n\\# literal');
		const header = '{title: Prueba}\n# cabecera\n{artist: Ana}\n\nUno';
		expect(serializeAssistantSong(parseAssistantSong(header))).toBe(header);
	});

	it('escapes hashes at the start of lines entered in a Text block', () => {
		const song = parseAssistantSong('{title: Prueba}');
		const text = { ...newAssistantNode('text'), text: '#Primera\n #Segunda\n#Tercera' };
		song.body.push(text);
		const saved = serializeAssistantSong(song);
		expect(saved).toContain('\\#Primera\n #Segunda\n\\#Tercera');
		expect(parseAssistantSong(saved).body[0].text).toBe(text.text);
	});

	it('keeps code comments in place when blocks move or swap across them', () => {
		const source = '{title: Prueba}\n\nUno\n\nDos\n# Comentario\nTres\n\nCuatro';
		const song = parseAssistantSong(source);
		const [one, two, comment, three, four] = song.body;
		expect(isAssistantCodeComment(comment)).toBe(true);
		expect(canMoveAssistantNodeToSlot(song, comment.id, null, 0)).toBe(false);
		expect(moveAssistantNodeToSlot(song, four.id, null, 3)).toBe(true);
		expect(song.body).toEqual([one, two, comment, four, three]);

		const swapped = parseAssistantSong(source);
		const [first, second, separator, third, last] = swapped.body;
		expect(swapAssistantNodes(swapped, second.id, third.id)).toBe(true);
		expect(swapped.body).toEqual([first, third, separator, second, last]);

		const moved = parseAssistantSong(source);
		const [start, after, code, next, end] = moved.body;
		expect(moveAssistantNodeToSlot(moved, start.id, null, 3)).toBe(true);
		expect(moved.body).toEqual([after, code, start, next, end]);
		expect(serializeAssistantSong(moved).indexOf('# Comentario')).toBeLessThan(
			serializeAssistantSong(moved).indexOf('Uno')
		);
		const saved = normalizeSongForSave(serializeAssistantSong(moved));
		expect(saved.indexOf('Dos')).toBeLessThan(saved.indexOf('# Comentario'));
		expect(saved.indexOf('# Comentario')).toBeLessThan(saved.indexOf('Uno'));
	});

	it('swaps two body elements without changing their children or IDs', () => {
		const song = parseAssistantSong(
			'{title: Prueba}\n\n{start_of_verse}\nUno\n{end_of_verse}\n\n{chorus}\n\n{start_of_chorus}\nDos\n{end_of_chorus}'
		);
		const [verse, reference, chorus] = song.body;
		expect(canSwapAssistantNodes(song, verse.id, chorus.id)).toBe(true);
		expect(swapAssistantNodes(song, verse.id, chorus.id)).toBe(true);
		expect(song.body).toEqual([chorus, reference, verse]);
		expect(parseAssistantSong(serializeAssistantSong(song)).body.map((node) => node.kind)).toEqual([
			'chorus',
			'chorus-reference',
			'verse'
		]);
	});

	it('swaps across containers only when both elements fit their new parents', () => {
		const song = parseAssistantSong('{title: Prueba}');
		const verse = newAssistantNode('verse');
		const comment = newAssistantNode('comment');
		const rootText = { ...newAssistantNode('text'), text: 'Fuera' };
		const verseText = verse.children![0];
		const commentText = comment.children![0];
		verseText.text = 'Dentro';
		commentText.text = 'Nota';
		song.body.push(verse, comment, rootText);
		expect(canSwapAssistantNodes(song, verse.id, commentText.id)).toBe(false);
		expect(swapAssistantNodes(song, verse.id, commentText.id)).toBe(false);
		expect(canSwapAssistantNodes(song, verse.id, verseText.id)).toBe(false);
		expect(canSwapAssistantNodes(song, rootText.id, verseText.id)).toBe(true);
		expect(swapAssistantNodes(song, rootText.id, verseText.id)).toBe(true);
		expect(song.body[2]).toBe(verseText);
		expect(verse.children![0]).toBe(rootText);
	});

	it('rejects swaps that would exceed two nested Bis levels', () => {
		const song = parseAssistantSong('{title: Prueba}');
		const outer = newAssistantNode('bis');
		const nested = newAssistantNode('bis');
		outer.children = [nested];
		const another = newAssistantNode('bis');
		const target = another.children![0];
		song.body.push(outer, another);
		expect(canSwapAssistantNodes(song, outer.id, target.id)).toBe(false);
		expect(swapAssistantNodes(song, outer.id, target.id)).toBe(false);
		expect(outer.children![0]).toBe(nested);
		expect(another.children![0]).toBe(target);
	});

	it('does not swap header directives whose serialized order is fixed', () => {
		const song = parseAssistantSong('{title: Uno}\n{title: Dos}\n\nHola');
		const manual = song.body.find((node) => node.kind === 'manual')!;
		const text = song.body.find((node) => node.kind === 'text')!;
		expect(canSwapAssistantNodes(song, manual.id, text.id)).toBe(false);
		expect(swapAssistantNodes(song, manual.id, text.id)).toBe(false);
	});

	it('duplicates a body subtree directly after its source with independent IDs and children', () => {
		const song = parseAssistantSong('{title: Prueba}');
		const verse = newAssistantNode('verse');
		verse.label = 'Final';
		const bis = newAssistantNode('bis');
		bis.repeat = '3';
		bis.children![0].text = '[C]Hola';
		verse.children = [bis];
		song.body.push(verse);

		const copy = duplicateAssistantNode(song, song.body, 0);
		expect(song.body).toEqual([verse, copy]);
		expect(copy).toMatchObject({
			kind: 'verse',
			label: 'Final',
			children: [{ kind: 'bis', repeat: '3' }]
		});
		expect(copy?.id).not.toBe(verse.id);
		expect(copy?.children?.[0].id).not.toBe(bis.id);
		expect(copy?.children?.[0].children?.[0].id).not.toBe(bis.children?.[0].id);
		bis.children![0].text = 'Cambiado';
		expect(copy?.children?.[0].children?.[0].text).toBe('[C]Hola');
		expect(duplicateAssistantNode(song, song.body, 99)).toBeNull();
	});
	it('keeps duplicated Text as a separate sibling after a ChordPro round-trip', () => {
		const song = parseAssistantSong('{title: Prueba}\n\n{start_of_verse}\nHola\n{end_of_verse}');
		const verse = song.body[0];
		const copy = duplicateAssistantNode(song, verse.children!, 0);
		expect(copy?.breakBefore).toBe(true);
		expect(verse.children?.map((node) => node.text)).toEqual(['Hola', 'Hola']);
		const reparsed = parseAssistantSong(serializeAssistantSong(song));
		expect(reparsed.body[0].children?.map((node) => node.text)).toEqual(['Hola', 'Hola']);
	});
	it('keeps duplicate manual header directives beside their source', () => {
		const song = parseAssistantSong('{title: Uno}\n{title: Dos}\n\nHola');
		const manual = song.body.findIndex((node) => node.kind === 'manual');
		duplicateAssistantNode(song, song.body, manual);
		expect(serializeAssistantSong(song).split('\n').slice(0, 3)).toEqual([
			'{title: Uno}',
			'{title: Dos}',
			'{title: Dos}'
		]);
	});
	it('creates an editable Text child in each new container block', () => {
		for (const kind of ['chorus', 'verse', 'bridge', 'comment', 'bis'] as const) {
			const node = newAssistantNode(kind);
			expect(node.children).toHaveLength(1);
			expect(node.children?.[0]).toMatchObject({ kind: 'text', text: '' });
		}
	});
	it('keeps children and labels when replacing compatible block types', () => {
		const verse = newAssistantNode('verse');
		verse.label = 'Final';
		verse.children?.push({ ...newAssistantNode('text'), text: 'Hola' });
		expect(canReplaceAssistantNode(verse, 'chorus', null, 0, [verse])).toBe(true);
		const chorus = replaceAssistantNode(verse, 'chorus');
		expect(chorus).toMatchObject({ kind: 'chorus', label: 'Final', children: verse.children });
		expect(canReplaceAssistantNode(verse, 'transpose', null, 0, [verse])).toBe(false);
		expect(canReplaceAssistantNode(verse, 'bis', null, 0, [verse])).toBe(true);
		const bis = replaceAssistantNode(verse, 'bis');
		expect(bis.repeat).toBe('');
		expect(bis.children).toBe(verse.children);
		const song = parseAssistantSong('{title: Prueba}');
		song.body.push(verse, { ...newAssistantNode('chorus-reference'), label: 'Final' });
		expect(assistantSongLabels(song)).toEqual(['Final']);
		expect(canReplaceAssistantNode(song.body[1], 'text', null, 0, song.body)).toBe(false);
	});
	it('hides conversions that would exceed bis nesting or lose children', () => {
		const bis = newAssistantNode('bis');
		bis.children?.push(newAssistantNode('bis'));
		expect(canReplaceAssistantNode(bis, 'comment', null, 0, [bis])).toBe(false);
		const section = replaceAssistantNode(bis, 'verse');
		section.children
			?.find((child) => child.kind === 'bis')
			?.children?.push(newAssistantNode('bis'));
		expect(canReplaceAssistantNode(section, 'bis', null, 0, [section])).toBe(false);
	});
	it('wraps existing text when changing it into a container', () => {
		const text = { ...newAssistantNode('text'), text: '[C]Hola' };
		expect(canReplaceAssistantNode(text, 'chorus', null, 0, [text])).toBe(true);
		const chorus = replaceAssistantNode(text, 'chorus');
		expect(chorus.children?.[0]).toMatchObject({ kind: 'text', text: '[C]Hola' });
		expect(chorus.children?.[0].id).not.toBe(text.id);
		expect(canReplaceAssistantNode(text, 'transpose', null, 0, [text])).toBe(false);
	});
	it('wraps Text only in valid blocks and preserves nested Bis through a round-trip', () => {
		const text = { ...newAssistantNode('text'), text: '[C]Hola' };
		expect(canWrapAssistantText(text, 'chorus', null, 0)).toBe(true);
		expect(canWrapAssistantText(text, 'comment', null, 0)).toBe(true);
		expect(canWrapAssistantText(text, 'bis', 'chorus', 0)).toBe(true);
		expect(canWrapAssistantText(text, 'verse', 'chorus', 0)).toBe(false);
		expect(canWrapAssistantText(text, 'bis', 'bis', 1)).toBe(true);
		expect(canWrapAssistantText(text, 'bis', 'bis', 2)).toBe(false);
		expect(canWrapAssistantText(text, 'bis', 'comment', 0)).toBe(false);
		expect(canWrapAssistantText({ ...text, text: 'Una\nDos' }, 'comment', null, 0)).toBe(false);

		const outer = wrapAssistantText(text, 'bis');
		outer.children![0] = wrapAssistantText(text, 'bis');
		outer.children!.unshift({ ...newAssistantNode('text'), text: 'Fuera' });
		expect(outer.children?.[1].children?.[0]).toBe(text);
		const song = parseAssistantSong('{title: Prueba}');
		song.body.push(outer);
		expect(validateAssistantSong(song)).toEqual([]);
		const parsed = parseAssistantSong(serializeAssistantSong(song));
		expect(parsed.body[0].children?.map((node) => node.kind)).toEqual(['text', 'bis']);
		expect(parsed.body[0].children?.[1].children?.[0].text).toBe('[C]Hola');
		expect(validateAssistantSong(parsed)).toEqual([]);
	});
	it('rejects empty text, bis without text, and empty sections', () => {
		const song = parseAssistantSong('{title: Prueba}');
		const verse = newAssistantNode('verse');
		verse.children = [];
		const bis = newAssistantNode('bis');
		song.body.push(newAssistantNode('text'), verse, bis);
		expect(validateAssistantSong(song).map((issue) => issue.code)).toEqual([
			'emptyText',
			'emptySection',
			'emptyBis',
			'emptyText'
		]);
		verse.children?.push({ ...newAssistantNode('text'), text: 'Hola' });
		bis.children![0].text = 'Otra';
		song.body[0].text = 'Inicio';
		expect(validateAssistantSong(song)).toEqual([]);
	});
	it('keeps Bis empty after moving its last Text out, so save validation can reject it', () => {
		const song = parseAssistantSong('{title: Prueba}');
		const bis = newAssistantNode('bis');
		bis.children![0].text = 'Hola';
		song.body.push(bis);
		const movedText = bis.children!.pop()!;
		song.body.push(movedText);
		expect(validateAssistantSong(song)).toEqual([{ id: bis.id, code: 'emptyBis' }]);
		const parsed = parseAssistantSong(serializeAssistantSong(song));
		expect(parsed.body[0].children).toEqual([]);
		expect(parsed.body[1]).toMatchObject({ kind: 'text', text: 'Hola' });
		expect(validateAssistantSong(parsed).map((issue) => issue.code)).toEqual(['emptyBis']);
	});
	it('requires direct Text in each Bis, even when a nested Bis has Text', () => {
		const start = '{x_chordrrific_start_of_bis}';
		const end = '{x_chordrrific_end_of_bis}';
		for (const middle of [`${start}\nTexto\n${end}`, `{comment: hola}\n${start}\nTexto\n${end}`]) {
			const song = parseAssistantSong(`{title: Prueba}\n${start}\n${middle}\n${end}`);
			expect(validateAssistantSong(song)).toEqual([{ id: song.body[0].id, code: 'emptyBis' }]);
		}
		const valid = parseAssistantSong(
			`{title: Prueba}\n${start}\nTexto\n${start}\nTexto\n${end}\n${end}`
		);
		expect(validateAssistantSong(valid)).toEqual([]);
	});
	it('allows comments inside Bis without counting them as its required Text', () => {
		expect(canInsertAssistantNode('comment', 'bis', 1)).toBe(true);
		expect(canInsertAssistantNode('chorus', 'bis', 1)).toBe(false);
		expect(canInsertAssistantNode('comment', 'verse', 0)).toBe(false);
		const bis = newAssistantNode('bis');
		bis.children![0].text = 'Primero';
		bis.children!.push({ ...newAssistantNode('text'), text: 'Segundo' });
		expect(canReplaceAssistantNode(bis.children![1], 'comment', 'bis', 1, bis.children!)).toBe(
			true
		);
		const source =
			'{title: Prueba}\n{x_chordrrific_start_of_bis}\nTexto\n{comment: hola}\n{x_chordrrific_end_of_bis}';
		const song = parseAssistantSong(source);
		expect(song.body[0].children?.map((node) => node.kind)).toEqual(['text', 'comment']);
		expect(validateAssistantSong(song)).toEqual([]);
		expect(serializeAssistantSong(song)).toBe(
			source.replace('\n{x_chordrrific_start_of_bis}', '\n\n{x_chordrrific_start_of_bis}')
		);
		const commentOnly = parseAssistantSong(
			'{title: Prueba}\n{x_chordrrific_start_of_bis}\n{comment: hola}\n{x_chordrrific_end_of_bis}'
		);
		expect(validateAssistantSong(commentOnly)).toEqual([
			{ id: commentOnly.body[0].id, code: 'emptyBis' }
		]);
	});
	it('reports environment directives inside Bis with their own error', () => {
		const song = parseAssistantSong(
			'{title: Prueba}\n{x_chordrrific_start_of_bis}\nTexto\n{start_of_verse}\n{end_of_verse}\n{x_chordrrific_end_of_bis}'
		);
		expect(validateAssistantSong(song).map((issue) => issue.code)).toEqual([
			'bisEnvironment',
			'bisEnvironment'
		]);
		const bis = newAssistantNode('bis');
		bis.children![0].text = 'Texto';
		bis.children!.push(newAssistantNode('verse'));
		const structured = parseAssistantSong('{title: Prueba}');
		structured.body.push(bis);
		expect(validateAssistantSong(structured).map((issue) => issue.code)).toEqual([
			'bisEnvironment',
			'emptyText'
		]);
	});
	it('detects the same save errors in hand-written ChordPro', () => {
		const source = [
			'{title: Prueba}',
			'',
			'{start_of_verse}',
			'{end_of_verse}',
			'',
			'{x_chordrrific_start_of_bis}',
			'{x_chordrrific_end_of_bis}',
			'',
			'{start_of_chorus}',
			'',
			'{end_of_chorus}'
		].join('\n');
		expect(validateAssistantSong(parseAssistantSong(source)).map((issue) => issue.code)).toEqual([
			'emptySection',
			'emptyBis',
			'emptySection'
		]);
		expect(
			validateAssistantSong(
				parseAssistantSong('{title: Prueba}\n\n{start_of_verse}\nHola\n{end_of_verse}')
			)
		).toEqual([]);
	});
	it('keeps text blocks separate only when a blank line divides them', () => {
		const separated = parseAssistantSong('{title: Prueba}\n\nUno\n\nDos');
		expect(separated.body.map((node) => node.text)).toEqual(['Uno', 'Dos']);
		expect(serializeAssistantSong(separated)).toBe('{title: Prueba}\n\nUno\n\nDos');
		expect(parseAssistantSong('{title: Prueba}\n\nUno\nDos').body.map((node) => node.text)).toEqual(
			['Uno\nDos']
		);
	});
	it('retains the relative order of repeated header metadata', () => {
		const source = '{artist: Uno}\n{title: Primera}\n{artist: Dos}\n{title: Segunda}\n\n[C]Hola';
		expect(serializeAssistantSong(parseAssistantSong(source))).toBe(source);
	});
	it('does not escape directive-shaped text inside a comment', () => {
		const source = '{title: T}\n\n{comment: {title: Literal}}';
		expect(serializeAssistantSong(parseAssistantSong(source))).toBe(source);
		expect(
			serializeAssistantSong(parseAssistantSong('{title: T}\n\n{comment: \\{title: Literal}}'))
		).toBe(source);
	});
	it('keeps individual transposes until the shared save formatter resolves resets', () => {
		const source = '{title: T}\n{transpose: 2}\n{transpose: 3}\n{transpose}';
		const assistantContent = serializeAssistantSong(parseAssistantSong(source));
		expect(assistantContent).toContain('{transpose: 2}\n\n{transpose: 3}\n\n{transpose}');
		expect(normalizeSongForSave(assistantContent)).toBe('{title: T}\n\n{transpose: 2}');
	});
	it('keeps metadata, nested bis, text, body key/capo and manual directives', () => {
		const source = [
			'{title: Canción}',
			'{meta: ocasión Fiesta}',
			'',
			'{start_of_verse label="Primero"}',
			'[C]Hola',
			'{x_chordrrific_start_of_bis repeat="2" label="Todos"}',
			'{x_chordrrific_start_of_bis}',
			'[G]Otra',
			'{x_chordrrific_end_of_bis}',
			'[D]Final',
			'{x_chordrrific_end_of_bis}',
			'{end_of_verse}',
			'{key: D}',
			'{capo: 3}',
			'{inventada: valor}'
		].join('\n');
		const song = parseAssistantSong(source);
		expect(song.metadata.title).toBe('Canción');
		expect(song.meta[0]).toMatchObject({ name: 'ocasión', value: 'Fiesta' });
		expect(song.body.map((node) => node.kind)).toEqual(['verse', 'key', 'capo', 'manual']);
		expect(song.body[0].children?.[1].children?.[0].kind).toBe('bis');
		expect(serializeAssistantSong(song)).toContain('{inventada: valor}');
		expect(serializeAssistantSong(song)).toContain(
			'{x_chordrrific_start_of_bis repeat="2" label="Todos"}'
		);
	});
	it('reads and writes metadata around other header directives', () => {
		const source = [
			'{t: Canción}',
			'{tag: Pop}',
			'{artist: Ada}',
			'{meta: ocasión Fiesta}',
			'{st: En directo}',
			'{sorttitle: Cancion}',
			'{sortartist: Ada, Bea}',
			'{composer: Compositora}',
			'{lyricist: Letrista}',
			'{album: Concierto}',
			'{year: 2026}',
			'{key: C}',
			'{copyright: © 2026 Ada}',
			'{capo: 2}',
			'',
			'{start_of_verse}',
			'[C]Hola',
			'{end_of_verse}'
		].join('\n');
		const song = parseAssistantSong(source);
		expect(song.metadata).toEqual({
			title: 'Canción',
			subtitle: 'En directo',
			sorttitle: 'Cancion',
			artist: 'Ada',
			sortartist: 'Ada, Bea',
			composer: 'Compositora',
			lyricist: 'Letrista',
			album: 'Concierto',
			year: '2026',
			key: 'C',
			copyright: '© 2026 Ada',
			capo: '2'
		});
		expect(song.meta[0]).toMatchObject({ name: 'ocasión', value: 'Fiesta' });
		expect(song.body.map((node) => node.kind)).toEqual(['manual', 'verse']);

		song.metadata.artist = 'Bea';
		song.metadata.year = '';
		song.meta[0].value = 'Concierto';
		const saved = serializeAssistantSong(song);
		expect(saved).toContain('{artist: Bea}');
		expect(saved).not.toContain('{year:');
		expect(saved).toContain('{tag: Pop}');
		const reopened = parseAssistantSong(saved);
		expect(reopened.metadata).toEqual(song.metadata);
		expect(reopened.meta[0]).toMatchObject({ name: 'ocasión', value: 'Concierto' });
	});

	it('escapes directive-like text transparently and defers transpose merging until save', () => {
		const song = parseAssistantSong('{title: Prueba}\n\n\\{sov} [C]Hola');
		expect(song.body[0].text).toBe('{sov} [C]Hola');
		song.body.push({ ...newAssistantNode('transpose'), value: '2' });
		song.body.push({ ...newAssistantNode('transpose'), value: '-3' });
		const serialized = serializeAssistantSong(song);
		expect(serialized).toContain('\\{sov} [C]Hola\n\n{transpose: 2}\n\n{transpose: -3}');
		expect(normalizeSongForSave(serialized)).toContain('{transpose: -1}');
	});
	it('separates top-level blocks without adding empty Text elements on round-trip', () => {
		const song = parseAssistantSong('{title: Prueba}\n\n{start_of_verse}\n[C]Uno\n{end_of_verse}');
		song.body.push({
			...newAssistantNode('comment'),
			children: [{ ...newAssistantNode('text'), text: 'Nota' }]
		});
		song.body.push({ ...newAssistantNode('text'), text: '[D]Dos' });
		const formatted = serializeAssistantSong(song);
		expect(formatted).toBe(
			'{title: Prueba}\n\n{start_of_verse}\n[C]Uno\n{end_of_verse}\n\n{comment: Nota}\n\n[D]Dos'
		);
		expect(serializeAssistantSong(parseAssistantSong(formatted))).toBe(formatted);
	});
	it('keeps an existing comment inside a section in its original position', () => {
		const source =
			'{title: Prueba}\n\n{start_of_verse}\n[C]Uno\n{comment: pausa}\n[D]Dos\n{end_of_verse}';
		const song = parseAssistantSong(source);
		expect(song.body[0].children?.map((node) => node.kind)).toEqual(['text', 'comment', 'text']);
		expect(serializeAssistantSong(song)).toBe(source);
	});

	it('removes song separators and expands aliases on save while retaining unknown directives', () => {
		expect(
			normalizeSongForSave('{ns}\n{t: Una}\n{sov}\n{c: Hola}\n{highlight: Más}\n{eov}\n{custom: X}')
		).toBe(
			'{title: Una}\n\n{start_of_verse}\n{comment: Hola}\n{comment: Más}\n{end_of_verse}\n\n{custom: X}'
		);
		expect(normalizeSongForSave('{title: Una}\n{transpose: 2}\n{transpose: -3}\n{transpose}')).toBe(
			'{title: Una}\n{transpose: 2}'
		);
		expect(normalizeSongForSave('{title: Una}\n{new_song toc="false"}\n[C]Hola')).toBe(
			'{title: Una}\n\n[C]Hola'
		);
	});
});
