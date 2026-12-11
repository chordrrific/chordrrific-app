import * as library from 'chordsheetjs';
import { describe, expect, it } from 'vitest';
import { defaultTransposeDisplayPreferences } from '#lib/core/transpose-presentation.js';
import {
	nextTextBlockSourceIndex,
	renderSongPreview,
	defaultBisDisplayConfig,
	type PreviewBis,
	type PreviewBlock,
	type PreviewLine,
	type PreviewPart,
	type SongPreview
} from './song-preview.js';

type Section = Extract<PreviewBlock, { kind: 'section' }>;

function sections(preview: SongPreview): Section[] {
	return preview.blocks.filter((block): block is Section => block.kind === 'section');
}

function partLines(parts: PreviewPart[]): PreviewLine[] {
	return parts.flatMap((part) =>
		part.kind === 'line' ? [part] : part.kind === 'bis' ? partLines(part.parts) : []
	);
}

function lines(section: Section): PreviewLine[] {
	return partLines(section.parts);
}

function lyrics(section: Section): string {
	return lines(section)
		.map((line) => line.segments.map((segment) => segment.lyrics).join(''))
		.join('\n');
}

function chords(section: Section): string[] {
	return lines(section).flatMap((line) =>
		line.segments.map((segment) => segment.chord).filter(Boolean)
	);
}

function bis(section: Section): PreviewBis[] {
	return section.parts.filter((part): part is PreviewBis => part.kind === 'bis');
}

describe('song preview', () => {
	it('hides only column-zero code comments and displays literal leading hashes', () => {
		const preview = renderSongPreview(
			library,
			'{title: T}\n# código\n # con espacios\n\\# escapado',
			'symbol',
			0
		);
		expect(preview.error).toBeNull();
		expect(lyrics(sections(preview)[0])).toContain(' # con espacios\n# escapado');
		expect(lyrics(sections(preview)[0])).not.toContain('código');
		expect(lyrics(sections(preview)[0])).not.toContain('\\#');
	});
	it('shows directive-shaped text in a comment literally', () => {
		const preview = renderSongPreview(
			library,
			'{title: T}\n{comment: {title: Literal}}',
			'symbol',
			0
		);
		expect(preview.blocks[0]).toMatchObject({ kind: 'comment', text: '{title: Literal}' });
	});
	it('joins repeated metadata with the configured separator', () => {
		const source = '{title: Uno}\n{artist: Ana}\n{title: Dos}\n{artist: Bea}\n[C]Hola';
		const preview = renderSongPreview(
			library,
			source,
			'symbol',
			0,
			undefined,
			undefined,
			undefined,
			undefined,
			{
				...defaultTransposeDisplayPreferences,
				metadataSeparator: ' + '
			}
		);
		expect(preview.title).toBe('Uno + Dos');
		expect(preview.byline).toBe('Ana + Bea');
		expect(
			renderSongPreview(library, source, 'symbol', 0, undefined, undefined, undefined, undefined, {
				...defaultTransposeDisplayPreferences,
				metadataSeparator: ''
			}).title
		).toBe('UnoDos');
	});
	it('shows inline transpositions at their source position with the selected text', () => {
		const preview = renderSongPreview(
			library,
			'{key: C}\n{start_of_verse}\n[C]Before\n{transpose: 2}\n[C]After\n{transpose}\n[C]Again\n{end_of_verse}',
			'symbol',
			0,
			'label',
			defaultBisDisplayConfig,
			{},
			{ accidental: '#' },
			{
				...defaultTransposeDisplayPreferences,
				transposeTextTemplate: '%{transpose_up|Sube|Baja} %{} tonos (%{key})'
			}
		);
		expect(preview.error).toBeNull();
		expect(sections(preview)[0].parts.map((part) => part.kind)).toEqual([
			'line',
			'transpose',
			'line',
			'transpose',
			'line'
		]);
		expect(sections(preview)[0].parts.filter((part) => part.kind === 'transpose')).toMatchObject([
			{ text: 'Sube 2 tonos (D)', direction: 'up', semitones: 2 },
			{ text: 'Baja -2 tonos (C)', direction: 'down', semitones: -2 }
		]);
		expect(chords(sections(preview)[0])).toEqual(['C', 'D', 'C']);
	});

	it('hides initial markers by default and can reveal or suppress them', () => {
		const content = '{key: C}\n{transpose: 2}\n[D]Song';
		const hidden = renderSongPreview(library, content, 'symbol', 0);
		expect(hidden.blocks.map((block) => block.kind)).toEqual(['section']);
		expect(chords(sections(hidden)[0])).toEqual(['E']);
		const shown = renderSongPreview(
			library,
			content,
			'symbol',
			0,
			'label',
			defaultBisDisplayConfig,
			{},
			{ accidental: '#' },
			{ ...defaultTransposeDisplayPreferences, showInitialTranspose: true }
		);
		expect(shown.blocks[0]).toMatchObject({ kind: 'transpose', text: '2', direction: 'up' });
		const suppressed = renderSongPreview(
			library,
			content,
			'symbol',
			0,
			'label',
			defaultBisDisplayConfig,
			{},
			{ accidental: '#' },
			{ ...defaultTransposeDisplayPreferences, showTranspose: false, showInitialTranspose: true }
		);
		expect(suppressed.blocks.map((block) => block.kind)).toEqual(['section']);
		expect(chords(sections(suppressed)[0])).toEqual(['E']);
	});

	it('uses a directive spelling override before the user accidental preference', () => {
		const flat = renderSongPreview(
			library,
			'{key: C}\n[C]Before\n{transpose: 1f}\n[C]After',
			'symbol',
			0,
			'label',
			defaultBisDisplayConfig,
			{},
			{ accidental: '#', accidentalMode: 'sharp' }
		);
		expect(chords(sections(flat)[0])).toEqual(['C', 'Db']);
		expect(flat.chords).toEqual([
			{ label: 'C', symbol: 'C' },
			{ label: 'Db', symbol: 'Db' }
		]);
		const sharp = renderSongPreview(
			library,
			'{key: C}\n[C]Before\n{transpose: -11s}\n[C]After',
			'symbol',
			0,
			'label',
			defaultBisDisplayConfig,
			{},
			{ accidental: 'b', accidentalMode: 'flat' }
		);
		expect(chords(sections(sharp)[0])).toEqual(['C', 'C#']);
		expect(sharp.chords).toEqual([
			{ label: 'C', symbol: 'C' },
			{ label: 'C#', symbol: 'C#' }
		]);
		const selectedTone = renderSongPreview(
			library,
			'{key: C}\n[C]Before\n{transpose: 1f}\n[C]After',
			'symbol',
			2,
			'label',
			defaultBisDisplayConfig,
			{},
			{ accidental: '#', accidentalMode: 'sharp' },
			{ ...defaultTransposeDisplayPreferences, transposeTextTemplate: '%{key}' }
		);
		expect(sections(selectedTone)[0].parts.find((part) => part.kind === 'transpose')).toMatchObject(
			{
				text: 'Eb'
			}
		);
		expect(chords(sections(selectedTone)[0])).toEqual(['D', 'Eb']);
	});
	it('renders subtitle and the artist, album and year byline', () => {
		const preview = renderSongPreview(
			library,
			'{title: Song}\n{subtitle: Live}\n{artist: Ada}\n{album: Set}\n{year: 2020}\n[C]Hello',
			'symbol',
			0
		);
		expect(preview).toMatchObject({ title: 'Song', subtitle: 'Live', byline: 'Ada - Set (2020)' });
		expect(
			renderSongPreview(library, '{title: Song}\n{artist: Ada}\n{year: 2020}', 'symbol', 0).byline
		).toBe('Ada (2020)');
	});
	it('exposes copyright metadata to the viewer', () => {
		const preview = renderSongPreview(
			library,
			'{title: Song}\n{copyright: © 2026 Ada}\n[C]Hello',
			'symbol',
			0
		);
		expect(preview.copyright).toBe('© 2026 Ada');
	});

	it('distinguishes comment styles and bridge sections', () => {
		const preview = renderSongPreview(
			library,
			'{comment: One}\n{highlight: Two}\n{comment_italic: Three}\n{comment_box: Four}\n{start_of_bridge}\n[C]Bridge\n{comment_box: Five}\n{end_of_bridge}',
			'symbol',
			0
		);
		expect(preview.error).toBeNull();
		expect(preview.blocks.slice(0, 4)).toMatchObject([
			{ kind: 'comment', style: 'standard' },
			{ kind: 'comment', style: 'standard' },
			{ kind: 'comment', style: 'italic' },
			{ kind: 'comment', style: 'box' }
		]);
		expect(sections(preview)[0].section).toBe('bridge');
		expect(lines(sections(preview)[0])[1].commentStyle).toBe('box');
	});
	it('shows starred annotations in the chord line without transposing them', () => {
		const preview = renderSongPreview(
			library,
			'{transpose: 2}\n[C][*-][D][*/][E][*♭][C]\n[*Este texto sale en la línea de acordes]',
			'symbol',
			0
		);
		expect(preview.error).toBeNull();
		const [progression, annotation] = lines(sections(preview)[0]);
		expect(progression.hasChords).toBe(true);
		expect(progression.segments.map((segment) => segment.chord || segment.annotation)).toEqual([
			'D',
			'-',
			'E',
			'/',
			'F#',
			'♭',
			'D'
		]);
		expect(annotation.hasChords).toBe(true);
		expect(annotation.segments[0].annotation).toBe('Este texto sale en la línea de acordes');
	});

	it('transposes chords in every comment style and keeps starred annotations literal', () => {
		const preview = renderSongPreview(
			library,
			'{key: C}\n{transpose: 2f}\n' +
				'{comment: Intro [E][*-][F][*/][A]}\n' +
				'{highlight: [E]}\n{comment_italic: [E]}\n{comment_box: [E]}\n' +
				'{start_of_verse}\n{comment: [E]}\n{end_of_verse}',
			'symbol',
			0,
			'label',
			defaultBisDisplayConfig,
			{},
			{ accidental: '#', accidentalMode: 'sharp' }
		);
		expect(preview.error).toBeNull();
		expect(preview.blocks.slice(0, 4).map((block) => block.kind)).toEqual([
			'comment',
			'comment',
			'comment',
			'comment'
		]);
		const comments = preview.blocks.filter((block) => block.kind === 'comment');
		expect(comments[0].parts?.map((part) => part.text)).toEqual([
			'Intro ',
			'Gb',
			'-',
			'G',
			'/',
			'B'
		]);
		for (const comment of comments.slice(1)) expect(comment.parts?.[0].text).toBe('Gb');
		expect(lines(sections(preview)[0])[0].commentParts?.[0].text).toBe('Gb');
		expect(preview.hasChords).toBe(true);
		expect(preview.chords.map((chord) => chord.symbol)).toContain('Gb');
	});

	it('infers the effective first chord from a comment after a leading transpose', () => {
		const preview = renderSongPreview(library, '{transpose: 2}\n{comment: Intro [F]}', 'symbol', 0);
		expect(preview.error).toBeNull();
		expect(preview.originalKey).toEqual({ pitchClass: 7, minor: false });
		expect(preview.hasChords).toBe(true);
		const comment = preview.blocks.find((block) => block.kind === 'comment');
		expect(comment?.kind === 'comment' ? comment.parts?.[1].text : null).toBe('G');
		expect(preview.chords.map((chord) => chord.symbol)).toEqual(['G']);
	});

	it('hides comment chords while keeping their transposed values in the chord list', () => {
		const preview = renderSongPreview(library, '{comment: Intro [F][*-][G]}', 'hidden', 2);
		expect(preview.error).toBeNull();
		const comment = preview.blocks[0];
		expect(comment.kind === 'comment' ? comment.parts?.map((part) => part.text) : null).toEqual([
			'Intro ',
			'',
			'-',
			''
		]);
		expect(preview.chords.map((chord) => chord.symbol)).toEqual(['G', 'A']);
	});

	it('applies transpose only from its directive and restores the preceding state', () => {
		const preview = renderSongPreview(
			library,
			'{key: C}\n[C]Before\n{transpose: 2}\n[C]After\n{transpose: -1}\n[C]Nested\n{transpose}\n[C]Restored\n{transpose}\n[C]Original',
			'symbol',
			0
		);
		expect(preview.error).toBeNull();
		expect(chords(sections(preview)[0])).toEqual(['C', 'D', 'C#', 'D', 'C']);
	});

	it('exposes actual and source keys to metadata substitutions', () => {
		const preview = renderSongPreview(
			library,
			'{title: From %{key_from} to %{key_actual}}\n{key: C}\n{transpose: -2}\n{comment: %{key_actual}}\n[C]Hello %{key_from}',
			'symbol',
			0,
			'label',
			defaultBisDisplayConfig,
			{},
			{ accidental: 'b', accidentalMode: 'directional' }
		);
		expect(preview.error).toBeNull();
		expect(preview.title).toBe('From C to Bb');
		expect(preview.blocks[0]).toMatchObject({ kind: 'comment', text: 'Bb' });
		expect(chords(sections(preview)[0])).toEqual(['Bb']);
		expect(lyrics(sections(preview)[0])).toBe('Hello C');
	});

	it('uses a fixed accidental preference for inline transpositions', () => {
		const content = '[C]First\n{transpose: 1}\n[C]Second';
		const flat = renderSongPreview(
			library,
			content,
			'symbol',
			0,
			'label',
			defaultBisDisplayConfig,
			{},
			{ accidental: 'b', accidentalMode: 'flat' }
		);
		expect(chords(sections(flat)[0])).toEqual(['C', 'Db']);
	});
	it('keeps every capo at its source position, including inside a verse', () => {
		const content =
			'{title: Test}\n{capo 2}\n[C]Antes\n' +
			'{start_of_verse}\n[D]Uno\n{capo: 3}\n[E]Dos\n{end_of_verse}\n' +
			'{capo 5}\n[F]Final';
		const preview = renderSongPreview(library, content, 'symbol', 2);
		expect(preview.error).toBeNull();
		expect(preview.blocks.map((block) => block.kind)).toEqual([
			'capo',
			'section',
			'section',
			'capo',
			'section'
		]);
		expect(preview.blocks[0]).toEqual({ kind: 'capo', fret: 2 });
		expect(sections(preview)[1].parts.map((part) => part.kind)).toEqual(['line', 'capo', 'line']);
		expect(sections(preview)[1].parts[1]).toEqual({ kind: 'capo', fret: 3 });
		expect(preview.blocks[3]).toEqual({ kind: 'capo', fret: 5 });
	});

	it('preserves capo diagrams when a chorus is expanded', () => {
		const content = '{start_of_chorus}\n[C]Antes\n{capo: 2}\n[D]Después\n{end_of_chorus}\n{chorus}';
		const preview = renderSongPreview(library, content, 'symbol', 0, 'expanded');
		expect(preview.error).toBeNull();
		expect(sections(preview).map((section) => section.parts.map((part) => part.kind))).toEqual([
			['line', 'capo', 'line'],
			['line', 'capo', 'line']
		]);
		expect(sections(preview)[1].parts[1]).toEqual({ kind: 'capo', fret: 2 });
	});

	it('renders absolute solfege without a key and prefers sharps', () => {
		const preview = renderSongPreview(library, '[C]Do [F#]Fa [Bb]Si', 'solfege', 0);
		expect(preview.error).toBeNull();
		expect(preview.hasKey).toBe(false);
		expect(preview.hasChords).toBe(true);
		expect(chords(sections(preview)[0])).toEqual(['Do', 'Fa#', 'La#']);
	});

	it('renders transposed accidentals using the chosen spelling', () => {
		const flat = renderSongPreview(
			library,
			'[C]Hola',
			'symbol',
			-2,
			'label',
			defaultBisDisplayConfig,
			{},
			{ accidental: 'b' }
		);
		const sharp = renderSongPreview(
			library,
			'[C]Hola',
			'symbol',
			-2,
			'label',
			defaultBisDisplayConfig,
			{},
			{ accidental: '#' }
		);
		expect(chords(sections(flat)[0])).toEqual(['Bb']);
		expect(chords(sections(sharp)[0])).toEqual(['A#']);
	});
	it('changes only the visible minor suffix and keeps diagram symbols canonical', () => {
		const preview = renderSongPreview(
			library,
			'{title: Test}\n[Am7]hola',
			'solfege',
			0,
			'label',
			defaultBisDisplayConfig,
			{},
			{ accidental: '#', minorChordDisplaySuffix: 'min' }
		);
		expect(chords(sections(preview)[0])).toEqual(['Lamin7']);
		expect(lines(sections(preview)[0])[0].segments[0].symbolChord).toBe('Am7');
		expect(preview.chords[0]).toMatchObject({ label: 'Lamin7', symbol: 'Am7' });
		const aliases = renderSongPreview(
			library,
			'{title: Test}\n[C-7]x [Cmaj7]y',
			'symbol',
			0,
			'label',
			defaultBisDisplayConfig,
			{},
			{ accidental: '#', minorChordDisplaySuffix: 'mi' }
		);
		expect(chords(sections(aliases)[0])).toEqual(['Cmi7', 'Cmaj7']);
	});
	it('keeps the displayed chord symbol for diagrams across notation and transposition', () => {
		const solfege = renderSongPreview(library, '[C]Hola', 'solfege', 2);
		const roman = renderSongPreview(library, '[C]Hola', 'roman', 2);
		expect(lines(sections(solfege)[0])[0].segments[0]).toMatchObject({
			chord: 'Re',
			symbolChord: 'D'
		});
		expect(lines(sections(roman)[0])[0].segments[0]).toMatchObject({
			chord: 'I',
			symbolChord: 'D'
		});
	});
	it('identifies a song with no chords even when it has a key directive', () => {
		const preview = renderSongPreview(
			library,
			'{title: Solo letra}\n{key: C}\nUna estrofa',
			'symbol',
			0
		);
		expect(preview.error).toBeNull();
		expect(preview.hasKey).toBe(true);
		expect(preview.hasChords).toBe(false);
		expect(preview.hasChorusReferences).toBe(false);
	});

	it('converts solfege source chords to symbols without a key', () => {
		const preview = renderSongPreview(library, '[Do]Hola [Fa]mundo', 'symbol', 0);
		expect(preview.error).toBeNull();
		expect(chords(sections(preview)[0])).toEqual(['C', 'F']);
	});

	it('keeps lyrics contiguous when chords split words', () => {
		const preview = renderSongPreview(library, 'Al[D]egria, alegria, alegri[A]a,', 'symbol', 0);
		expect(lyrics(sections(preview)[0])).toBe('Alegria, alegria, alegria,');
	});

	it('hides chords and their vertical spacing while keeping lyrics contiguous', () => {
		const preview = renderSongPreview(library, 'Al[D]egria, alegr[A]ia', 'hidden', 0);
		const line = lines(sections(preview)[0])[0];
		expect(preview.error).toBeNull();
		expect(preview.hasChords).toBe(true);
		expect(line.hasChords).toBe(false);
		expect(line.segments).toEqual([{ chord: '', lyrics: 'Alegria, alegria' }]);
	});

	it('also hides chords inside repeated choruses and bis groups', () => {
		const content =
			'{start_of_chorus}\n{x_chordrrific_start_of_bis}\nAl[D]egria\n{x_chordrrific_end_of_bis}\n{end_of_chorus}\n{chorus}';
		const preview = renderSongPreview(library, content, 'hidden', 0, 'expanded');
		expect(preview.error).toBeNull();
		for (const section of sections(preview)) {
			expect(lines(section)[0]).toMatchObject({
				hasChords: false,
				segments: [{ chord: '', lyrics: 'Alegria' }]
			});
		}
	});

	it('ignores the old bis names as unknown custom directives', () => {
		const preview = renderSongPreview(
			library,
			'{x_start_of_bis}\n[C]Uno\n{x_end_of_bis}',
			'symbol',
			0
		);
		expect(preview.error).toBeNull();
		expect(sections(preview)[0].parts.map((part) => part.kind)).toEqual(['line']);
	});

	it('reports incomplete input and recovers when it is complete', () => {
		const invalid = renderSongPreview(library, '{', 'symbol', 0);
		expect(invalid.error).toContain('end of input');
		expect(invalid.blocks).toEqual([]);

		const valid = renderSongPreview(library, '{key: C}\n[C]Hola', 'solfege', 0);
		expect(valid.error).toBeNull();
		expect(valid.hasKey).toBe(true);
		expect(chords(sections(valid)[0])).toEqual(['Do']);
	});

	it('infers the original tone from the first chord for Nashville notation', () => {
		const inferred = renderSongPreview(library, '[C]Hola [G]mundo', 'number', 0);
		expect(inferred.error).toBeNull();
		expect(inferred.originalKey).toEqual({ pitchClass: 0, minor: false });
		expect(chords(sections(inferred)[0])).toEqual(['1', '5']);
		const preview = renderSongPreview(library, '{key: C}\n[C]Hola', 'number', 0);
		expect(chords(sections(preview)[0])).toEqual(['1']);
	});

	it('infers the original key from the first effective chord after leading transpositions', () => {
		const content = '{transpose: 2}\n[C]Start\n{transpose}\n[C]Later';
		const preview = renderSongPreview(library, content, 'symbol', 0);
		expect(preview.error).toBeNull();
		expect(preview.originalKey).toEqual({ pitchClass: 2, minor: false });
		expect(preview.currentKey).toEqual({ pitchClass: 2, minor: false });
		expect(chords(sections(preview)[0])).toEqual(['D', 'C']);
		const selected = renderSongPreview(library, content, 'symbol', 1);
		expect(selected.originalKey).toEqual({ pitchClass: 2, minor: false });
		expect(selected.currentKey).toEqual({ pitchClass: 3, minor: false });
		expect(chords(sections(selected)[0])).toEqual(['D#', 'C#']);
		const numeric = renderSongPreview(library, content, 'number', 0);
		expect(chords(sections(numeric)[0])).toEqual(['1', '1']);
	});

	it('restores a leading transpose before inferring the first chord key', () => {
		const preview = renderSongPreview(
			library,
			'{transpose: 2}\n{transpose: -1}\n{transpose}\n[C]Start',
			'symbol',
			0
		);
		expect(preview.originalKey).toEqual({ pitchClass: 2, minor: false });
		expect(chords(sections(preview)[0])).toEqual(['D']);
	});

	it('keeps an explicit key ahead of a leading transpose', () => {
		const preview = renderSongPreview(library, '{key: G}\n{transpose: 2}\n[C]Start', 'symbol', 0);
		expect(preview.originalKey).toEqual({ pitchClass: 7, minor: false });
		expect(preview.currentKey).toEqual({ pitchClass: 7, minor: false });
		expect(chords(sections(preview)[0])).toEqual(['D']);
	});

	it('uses an explicit minor key for Nashville and Roman degrees', () => {
		const content = '{key: Am}\n[Am7]Uno [Dm]Dos [E7]Tres';
		const numeric = renderSongPreview(library, content, 'number', 0);
		const roman = renderSongPreview(library, content, 'roman', 0);
		expect(numeric.originalKey).toEqual({ pitchClass: 9, minor: true });
		expect(chords(sections(numeric)[0])).toEqual(['1m7', '4m', '57']);
		expect(chords(sections(roman)[0])).toEqual(['i7', 'iv', 'V7']);
	});

	it('uses capitalization to distinguish special solfege minor chords', () => {
		const preview = renderSongPreview(library, '[Am7]Uno [A7]Dos', 'special-solfege', 0);
		expect(chords(sections(preview)[0])).toEqual(['la7', 'LA7']);
	});

	it('shows a chorus reference as a label by default', () => {
		const content = '{title: Test}\n{start_of_chorus}\n[C]Uno\n{end_of_chorus}\n\n{chorus}';
		const preview = renderSongPreview(library, content, 'symbol', 0);
		expect(preview.title).toBe('Test');
		expect(preview.hasChorusReferences).toBe(true);
		expect(preview.blocks.map((block) => block.kind)).toEqual(['section', 'chorus-label']);
		const [original, reference] = preview.blocks;
		expect(original.kind).toBe('section');
		expect(reference.kind).toBe('chorus-label');
		if (original.kind !== 'section' || reference.kind !== 'chorus-label') return;
		expect(reference.targetSourceIndex).toBe(original.sourceIndex);
		expect(lyrics(sections(preview)[0])).toBe('Uno');
	});
	it('returns to the first group of consecutive plain lines after a chorus reference', () => {
		const content =
			'{start_of_chorus}\nEstribillo\n{end_of_chorus}\n' +
			'{chorus}\nAhora vienen líneas\nsin environment\n\nY luego vienen\nestas otras';
		for (const mode of ['label', 'expanded'] as const) {
			const preview = renderSongPreview(library, content, 'symbol', 0, mode);
			const reference = preview.blocks.find(
				(block) => block.kind === 'chorus-label' || (block.kind === 'section' && block.recalled)
			);
			const plain = sections(preview).filter((section) => section.section === 'plain');
			expect(reference).toBeDefined();
			if (!reference || !('sourceIndex' in reference)) continue;
			expect(plain.map(lyrics)).toEqual([
				'Ahora vienen líneas\nsin environment',
				'Y luego vienen\nestas otras'
			]);
			expect(nextTextBlockSourceIndex(preview.blocks, reference.sourceIndex)).toBe(
				plain[0].sourceIndex
			);
		}
	});
	it('returns to the next explicit text section and ignores presentation-only blocks', () => {
		const content =
			'{start_of_chorus}\nEstribillo\n{end_of_chorus}\n' +
			'{chorus}\n{comment: Nota}\n{start_of_bridge}\nPuente\n{end_of_bridge}';
		const preview = renderSongPreview(library, content, 'symbol', 0);
		const reference = preview.blocks.find((block) => block.kind === 'chorus-label');
		const bridge = sections(preview).find((section) => section.section === 'bridge');
		expect(reference?.kind).toBe('chorus-label');
		expect(bridge).toBeDefined();
		if (reference?.kind !== 'chorus-label' || !bridge) return;
		expect(nextTextBlockSourceIndex(preview.blocks, reference.sourceIndex)).toBe(
			bridge.sourceIndex
		);
	});
	it('returns to the end when no text follows a chorus reference in either display mode', () => {
		const content = '{start_of_chorus}\nEstribillo\n{end_of_chorus}\n{chorus}';
		for (const mode of ['label', 'expanded'] as const) {
			const preview = renderSongPreview(library, content, 'symbol', 0, mode);
			const reference = preview.blocks.at(-1);
			expect(reference?.kind).toBe(mode === 'label' ? 'chorus-label' : 'section');
			if (!reference || !('sourceIndex' in reference)) continue;
			expect(nextTextBlockSourceIndex(preview.blocks, reference.sourceIndex)).toBeNull();
		}
	});
	it('keeps a section label for verses and choruses', () => {
		const content =
			'{start_of_verse: Verso 1}\n[C]Hola\n{end_of_verse}\n' +
			'{start_of_chorus label="Principal"}\n[D]Chorus\n{end_of_chorus}';
		const preview = renderSongPreview(library, content, 'symbol', 0);
		expect(preview.error).toBeNull();
		expect(sections(preview).map((section) => section.label)).toEqual(['Verso 1', 'Principal']);
	});
	it('keeps the section label on an expanded chorus copy', () => {
		const content = '{start_of_chorus: Principal}\n[C]Uno\n{end_of_chorus}\n\n{chorus}';
		const preview = renderSongPreview(library, content, 'symbol', 0, 'expanded');
		expect(preview.error).toBeNull();
		expect(sections(preview).map((section) => section.label)).toEqual(['Principal', 'Principal']);
		expect(sections(preview).map((section) => section.recalled)).toEqual([false, true]);
	});
	it('carries the section label on a collapsed chorus reference', () => {
		const content = '{start_of_chorus: Principal}\n[C]Uno\n{end_of_chorus}\n\n{chorus}';
		const preview = renderSongPreview(library, content, 'symbol', 0, 'label');
		expect(preview.error).toBeNull();
		expect(preview.blocks[1]).toMatchObject({
			kind: 'chorus-label',
			sectionLabel: 'Principal'
		});
	});
	it('does not offer repeat controls for a chorus that is never recalled', () => {
		const preview = renderSongPreview(
			library,
			'{start_of_chorus}\nSolo letra\n{end_of_chorus}',
			'symbol',
			0
		);
		expect(preview.error).toBeNull();
		expect(preview.hasChords).toBe(false);
		expect(preview.hasChorusReferences).toBe(false);
	});
	it('keeps repeat controls available when references are globally hidden', () => {
		const preview = renderSongPreview(
			library,
			'{start_of_chorus}\nSolo letra\n{end_of_chorus}\n{chorus}',
			'symbol',
			0,
			'hidden'
		);
		expect(preview.error).toBeNull();
		expect(preview.hasChorusReferences).toBe(true);
		expect(preview.blocks).toHaveLength(1);
	});
	it('hides chorus references without changing the chorus content', () => {
		const content =
			'{title: Test}\n{start_of_chorus}\n[C]Uno\n{end_of_chorus}\n{chorus}\n{chorus: Missing}';
		const preview = renderSongPreview(library, content, 'symbol', 0, 'hidden');
		expect(preview.error).toBeNull();
		expect(preview.blocks.map((block) => block.kind)).toEqual(['section']);
		expect(chords(sections(preview)[0])).toEqual(['C']);
	});

	it('expands a chorus reference visually and transposes its chords', () => {
		const content = '{key: C}\n{start_of_chorus}\n[C]Uno\n{end_of_chorus}\n\n{chorus}';
		const preview = renderSongPreview(library, content, 'solfege', 2, 'expanded');
		const [original, repeated] = sections(preview);
		expect(preview.error).toBeNull();
		expect(original.recalled).toBe(false);
		expect(repeated.recalled).toBe(true);
		expect(repeated.targetSourceIndex).toBe(original.sourceIndex);
		expect(lyrics(repeated)).toBe('Uno');
		expect(chords(repeated)).toEqual(['Re']);
	});

	it('expands and collapses individual references without changing their targets', () => {
		const content =
			'{start_of_chorus: One}\n[C]Primero\n{end_of_chorus}\n' +
			'{start_of_chorus: Two}\n[D]Segundo\n{end_of_chorus}\n' +
			'{chorus: One}\n{chorus: Two}';
		const collapsed = renderSongPreview(library, content, 'symbol', 0);
		const labels = collapsed.blocks.filter((block) => block.kind === 'chorus-label');
		expect(labels).toHaveLength(2);
		expect(labels[0].targetSourceIndex).toBe(sections(collapsed)[0].sourceIndex);
		expect(labels[1].targetSourceIndex).toBe(sections(collapsed)[1].sourceIndex);

		const firstOnly = renderSongPreview(
			library,
			content,
			'symbol',
			0,
			'label',
			defaultBisDisplayConfig,
			{ [labels[0].sourceIndex]: 'expanded' }
		);
		expect(firstOnly.blocks.map((block) => block.kind)).toEqual([
			'section',
			'section',
			'section',
			'chorus-label'
		]);
		expect(sections(firstOnly)[2].targetSourceIndex).toBe(labels[0].targetSourceIndex);
		expect(lyrics(sections(firstOnly)[2])).toBe('Primero');

		const secondCollapsed = renderSongPreview(
			library,
			content,
			'symbol',
			0,
			'expanded',
			defaultBisDisplayConfig,
			{ [labels[1].sourceIndex]: 'label' }
		);
		expect(secondCollapsed.blocks.map((block) => block.kind)).toEqual([
			'section',
			'section',
			'section',
			'chorus-label'
		]);
		expect(sections(secondCollapsed)[2].targetSourceIndex).toBe(labels[0].targetSourceIndex);
	});

	it('reports a missing chorus in collapsed mode instead of rendering a broken link', () => {
		const preview = renderSongPreview(library, '{chorus: Missing}', 'symbol', 0);
		expect(preview.blocks).toEqual([{ kind: 'missing-chorus', label: 'Missing' }]);
	});

	it('uses the nearest preceding chorus for an unlabelled reference', () => {
		const content =
			'{start_of_chorus}\n[C]Primero\n{end_of_chorus}\n\n' +
			'{start_of_chorus}\n[D]Segundo\n{end_of_chorus}\n\n{chorus}';
		const preview = renderSongPreview(library, content, 'symbol', 0, 'expanded');
		expect(lyrics(sections(preview).at(-1)!)).toBe('Segundo');
	});

	it('uses the matching named chorus even after another chorus', () => {
		const content =
			'{start_of_chorus: Chorus 2}\n[C]Dos\n{end_of_chorus}\n\n' +
			'{start_of_chorus: Chorus 3}\n[D]Tres\n{end_of_chorus}\n\n' +
			'{chorus: Chorus 2}';
		const preview = renderSongPreview(library, content, 'symbol', 0, 'expanded');
		expect(lyrics(sections(preview).at(-1)!)).toBe('Dos');
	});

	it('accepts the explicit label attribute for named references', () => {
		const content =
			'{start_of_chorus: label="Chorus 2"}\n[C]Dos\n{end_of_chorus}\n\n' +
			'{chorus: label="Chorus 2"}';
		const preview = renderSongPreview(library, content, 'symbol', 0, 'expanded');
		expect(lyrics(sections(preview).at(-1)!)).toBe('Dos');
	});

	it('includes comments inside an expanded chorus', () => {
		const content =
			'{start_of_chorus}\n[C]Uno\n{comment: Suave}\n[D]Dos\n{end_of_chorus}\n\n{chorus}';
		const preview = renderSongPreview(library, content, 'symbol', 0, 'expanded');
		const repeated = sections(preview).at(-1)!;
		expect(lyrics(repeated)).toBe('Uno\nSuave\nDos');
		expect(lines(repeated)[1].commentStyle).toBe('standard');
	});

	it('keeps an empty comment as a blank line', () => {
		const content =
			'{title: Test}\n{comment: }\n{start_of_verse}\n[C]Hola\n{comment: }\n{end_of_verse}';
		const preview = renderSongPreview(library, content, 'symbol', 0);
		expect(preview.error).toBeNull();
		expect(preview.blocks.map((block) => block.kind)).toEqual(['comment', 'section']);
		expect(preview.blocks[0]).toEqual({ kind: 'comment', text: '', style: 'standard' });
		const empty = lines(sections(preview)[0]).find((line) => line.commentStyle);
		expect(empty?.segments).toEqual([{ chord: '', lyrics: '' }]);
	});

	it('keeps nested braces in directive values like the reference implementation', () => {
		const content =
			'{title: Test}\n{c: Título de la canción: {title}}\n{c: Segunda: {{{title}}}\n[C]Hola';
		const preview = renderSongPreview(library, content, 'symbol', 0);
		expect(preview.error).toBeNull();
		expect(preview.blocks.map((block) => block.kind)).toEqual(['comment', 'comment', 'section']);
		expect(preview.blocks[0]).toEqual({
			kind: 'comment',
			text: 'Título de la canción: {title}',
			style: 'standard'
		});
		expect(preview.blocks[1]).toEqual({
			kind: 'comment',
			text: 'Segunda: {{{title}}',
			style: 'standard'
		});
	});

	it('keeps nested braces in metadata values', () => {
		const preview = renderSongPreview(library, '{title: Canción {demo}}\n[C]Hola', 'symbol', 0);
		expect(preview.error).toBeNull();
		expect(preview.title).toBe('Canción {demo}');
	});

	it('shows an inline message when an expanded reference cannot be resolved', () => {
		const preview = renderSongPreview(library, '{chorus: Missing}', 'symbol', 0, 'expanded');
		expect(preview.blocks).toEqual([{ kind: 'missing-chorus', label: 'Missing' }]);
	});

	it('keeps an unparameterized bis inside its verse', () => {
		const content =
			'{start_of_verse}\n[E]Dim dom\nRep[B7]ican las camp[E]anas.\n' +
			'{x_chordrrific_start_of_bis}\nDim dom\nLleg[B7]ó la Navi[E]dad.\n{x_chordrrific_end_of_bis}\n{end_of_verse}';
		const preview = renderSongPreview(library, content, 'symbol', 0);
		const verse = sections(preview)[0];
		expect(preview.error).toBeNull();
		expect(verse.section).toBe('verse');
		expect(verse.parts.map((part) => part.kind)).toEqual(['line', 'line', 'bis']);
		expect(bis(verse)[0].marker).toBe('(bis)');
		expect(bis(verse)[0].label).toBeNull();
		expect(lyrics(verse)).toBe('Dim dom\nRepican las campanas.\nDim dom\nLlegó la Navidad.');
	});

	it('uses a numeric repeat and preserves the label as text', () => {
		const content =
			'{x_chordrrific_start_of_bis repeat="3" label="<script>alert(1)</script>"}\n[C]Uno\n{x_chordrrific_end_of_bis}';
		const preview = renderSongPreview(library, content, 'symbol', 0);
		const group = bis(sections(preview)[0])[0];
		expect(group.repeat).toBe(3);
		expect(group.marker).toBe('(x3)');
		expect(group.label).toBe('<script>alert(1)</script>');
	});

	it('allows the bis marker text to be configured', () => {
		const config = { markerTemplate: '%{chordrrific.bis.repeat|Play %{} times|Again}' };
		const plain = renderSongPreview(
			library,
			'{x_chordrrific_start_of_bis}\n[C]Uno\n{x_chordrrific_end_of_bis}',
			'symbol',
			0,
			'label',
			config
		);
		const counted = renderSongPreview(
			library,
			'{x_chordrrific_start_of_bis repeat="2"}\n[C]Uno\n{x_chordrrific_end_of_bis}',
			'symbol',
			0,
			'label',
			config
		);
		expect(bis(sections(plain)[0])[0].marker).toBe('Again');
		expect(bis(sections(counted)[0])[0].marker).toBe('Play 2 times');
	});

	it('substitutes the bis label without interpreting it as markup', () => {
		const preview = renderSongPreview(
			library,
			'{x_chordrrific_start_of_bis repeat="2" label="Tenores"}\n[C]Uno\n{x_chordrrific_end_of_bis}',
			'symbol',
			0,
			'label',
			{ markerTemplate: '%{chordrrific.bis.label|%{}: }%{chordrrific.bis.repeat|x%{}|bis}' }
		);
		expect(bis(sections(preview)[0])[0].marker).toBe('Tenores: x2');
	});

	it('repeats bis blocks when a chorus is expanded', () => {
		const content =
			'{start_of_chorus}\n[C]Uno\n' +
			'{x_chordrrific_start_of_bis repeat="2" label="Tenores"}\n[D]Dos\n{x_chordrrific_end_of_bis}\n' +
			'{end_of_chorus}\n\n{chorus}';
		const preview = renderSongPreview(library, content, 'solfege', 0, 'expanded');
		const repeated = sections(preview).at(-1)!;
		expect(repeated.recalled).toBe(true);
		expect(bis(repeated)[0].marker).toBe('(x2)');
		expect(bis(repeated)[0].label).toBe('Tenores');
		expect(chords(repeated)).toEqual(['Do', 'Re']);
	});

	it('nests one bis inside another and keeps the outer span around it', () => {
		const content =
			'{start_of_verse}\n[A]Antes\n' +
			'{x_chordrrific_start_of_bis repeat="2" label="Todos"}\n[B]Exterior\n' +
			'{x_chordrrific_start_of_bis repeat="3" label="Tenores"}\n[C]Interior\n{x_chordrrific_end_of_bis}\n' +
			'[D]Exterior otra\n{x_chordrrific_end_of_bis}\n[E]Después\n{end_of_verse}';
		const preview = renderSongPreview(library, content, 'symbol', 0);
		const verse = sections(preview)[0];
		const outer = bis(verse)[0];
		const inner = outer.parts[1];
		expect(preview.error).toBeNull();
		expect(verse.parts.map((part) => part.kind)).toEqual(['line', 'bis', 'line']);
		expect(outer.parts.map((part) => part.kind)).toEqual(['line', 'bis', 'line']);
		expect(outer.marker).toBe('(x2)');
		expect(outer.label).toBe('Todos');
		expect(inner.kind).toBe('bis');
		if (inner.kind !== 'bis') throw new Error('Expected inner bis');
		expect(inner.marker).toBe('(x3)');
		expect(inner.label).toBe('Tenores');
		expect(lyrics(verse)).toBe('Antes\nExterior\nInterior\nExterior otra\nDespués');
	});

	it('preserves nested bis blocks in an expanded chorus', () => {
		const content =
			'{start_of_chorus}\n{x_chordrrific_start_of_bis}\n[A]Outer\n' +
			'{x_chordrrific_start_of_bis}\n[B]Inner\n{x_chordrrific_end_of_bis}\n{x_chordrrific_end_of_bis}\n' +
			'{end_of_chorus}\n\n{chorus}';
		const preview = renderSongPreview(library, content, 'symbol', 0, 'expanded');
		const repeated = sections(preview).at(-1)!;
		const outer = bis(repeated)[0];
		expect(repeated.recalled).toBe(true);
		expect(outer.parts[1].kind).toBe('bis');
		expect(lyrics(repeated)).toBe('Outer\nInner');
	});

	it('reports a third bis level as a preview error', () => {
		const content =
			'{x_chordrrific_start_of_bis}\n{x_chordrrific_start_of_bis}\n{x_chordrrific_start_of_bis}\n[A]Too deep\n' +
			'{x_chordrrific_end_of_bis}\n{x_chordrrific_end_of_bis}\n{x_chordrrific_end_of_bis}';
		const preview = renderSongPreview(library, content, 'symbol', 0);
		expect(preview.error).toContain('at most two nested levels');
		expect(preview.blocks).toEqual([]);
	});

	it('reports invalid or unbalanced bis directives without crashing the preview', () => {
		expect(
			renderSongPreview(
				library,
				'{x_chordrrific_start_of_bis repeat="two"}\n[C]Uno\n{x_chordrrific_end_of_bis}',
				'symbol',
				0
			).error
		).toContain('positive integer');
		expect(
			renderSongPreview(library, '{x_chordrrific_start_of_bis}\n[C]Uno', 'symbol', 0).error
		).toContain('Missing {x_chordrrific_end_of_bis}');
		expect(renderSongPreview(library, '{x_chordrrific_end_of_bis}', 'symbol', 0).error).toContain(
			'Unexpected {x_chordrrific_end_of_bis}'
		);
	});

	it('ignores unrelated custom directives without adding blank paragraphs', () => {
		const preview = renderSongPreview(library, '[C]Uno\n{x_something: value}\n[D]Dos', 'symbol', 0);
		expect(preview.error).toBeNull();
		expect(sections(preview)).toHaveLength(1);
		expect(lyrics(sections(preview)[0])).toBe('Uno\nDos');
	});

	it('lists unique chords ordered by pitch class with active labels and symbols', () => {
		const preview = renderSongPreview(library, '[G]uno [C]dos [Am]tres [G]cuatro', 'solfege', 0);
		expect(preview.error).toBeNull();
		expect(preview.chords).toEqual([
			{ label: 'Do', symbol: 'C' },
			{ label: 'Sol', symbol: 'G' },
			{ label: 'Lam', symbol: 'Am' }
		]);
	});

	it('deduplicates chords that share a root while ignoring the bass', () => {
		const preview = renderSongPreview(
			library,
			'[C]uno [C/G]dos [Am]tres [Am/C]cuatro',
			'symbol',
			0
		);
		expect(preview.error).toBeNull();
		expect(preview.chords).toEqual([
			{ label: 'C', symbol: 'C' },
			{ label: 'Am', symbol: 'Am' }
		]);
	});

	it('transposes chord list labels while keeping symbols as diagram keys', () => {
		const preview = renderSongPreview(library, '[C]hola [Dm]adiós', 'solfege', 2);
		expect(preview.error).toBeNull();
		expect(preview.chords).toEqual([
			{ label: 'Re', symbol: 'D' },
			{ label: 'Mim', symbol: 'Em' }
		]);
	});

	it('lists solfege source chords using their English symbols', () => {
		const preview = renderSongPreview(library, '[Do]uno [Sim]dos [Lam]tres', 'symbol', 0);
		expect(preview.error).toBeNull();
		expect(preview.chords).toEqual([
			{ label: 'C', symbol: 'C' },
			{ label: 'Am', symbol: 'Am' },
			{ label: 'Bm', symbol: 'Bm' }
		]);
	});
});
