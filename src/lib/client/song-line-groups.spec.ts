import { describe, expect, it } from 'vitest';
import type { PreviewSegment } from './song-preview.js';
import { groupLineSegments } from './song-line-groups.js';

function segment(chord: string, lyrics: string): PreviewSegment {
	return { chord, lyrics };
}

function lyrics(groups: PreviewSegment[][]): string {
	return groups
		.flat()
		.map((piece) => piece.lyrics)
		.join('');
}

describe('groupLineSegments', () => {
	it('splits segments into word groups', () => {
		const segments = [segment('Dm', 'Camina la Virgen pura'), segment('C', ' camino')];
		expect(groupLineSegments(segments)).toEqual([
			[segment('Dm', 'Camina ')],
			[segment('', 'la ')],
			[segment('', 'Virgen ')],
			[segment('', 'pura')],
			[segment('C', ' ')],
			[segment('', 'camino')]
		]);
	});

	it('glues the pieces of a word split by a mid-word chord', () => {
		const segments = [
			segment('', 'como el camino es tan largo, al niño le ha d'),
			segment('A7', 'ado '),
			segment('', 'sed.')
		];
		const groups = groupLineSegments(segments);
		expect(groups).toEqual([
			[segment('', 'como ')],
			[segment('', 'el ')],
			[segment('', 'camino ')],
			[segment('', 'es ')],
			[segment('', 'tan ')],
			[segment('', 'largo, ')],
			[segment('', 'al ')],
			[segment('', 'niño ')],
			[segment('', 'le ')],
			[segment('', 'ha ')],
			[segment('', 'd'), segment('A7', 'ado ')],
			[segment('', 'sed.')]
		]);
		expect(lyrics(groups)).toBe('como el camino es tan largo, al niño le ha dado sed.');
	});

	it('keeps the chord on the first piece of each split segment', () => {
		const groups = groupLineSegments([
			segment('Dm', 'Camina la Virgen pura, camino de Nazar'),
			segment('C', 'et;')
		]);
		expect(groups).toEqual([
			[segment('Dm', 'Camina ')],
			[segment('', 'la ')],
			[segment('', 'Virgen ')],
			[segment('', 'pura, ')],
			[segment('', 'camino ')],
			[segment('', 'de ')],
			[segment('', 'Nazar'), segment('C', 'et;')]
		]);
		expect(groups[0][0].chord).toBe('Dm');
		expect(groups.at(-1)!.at(-1)!.chord).toBe('C');
	});

	it('glues words across blank segments that carry only a chord', () => {
		const groups = groupLineSegments([segment('', 'abc'), segment('X', ''), segment('', 'def')]);
		expect(groups).toEqual([[segment('', 'abc'), segment('X', ''), segment('', 'def')]]);
	});

	it('glues a chain of mid-word chord splits', () => {
		const groups = groupLineSegments([
			segment('', 'aa'),
			segment('B', 'bb cc'),
			segment('D', 'ee ff')
		]);
		expect(lyrics(groups)).toBe('aabb ccee ff');
		expect(groups).toEqual([
			[segment('', 'aa'), segment('B', 'bb ')],
			[segment('', 'cc'), segment('D', 'ee ')],
			[segment('', 'ff')]
		]);
	});

	it('never breaks between groups in the middle of a word', () => {
		const groups = groupLineSegments([
			segment('Dm', 'Camina la Virgen pura, camino de Nazar'),
			segment('C', 'et; como el camino es tan largo, al niño le ha d'),
			segment('A7', 'ado sed.')
		]);
		for (let index = 1; index < groups.length; index++) {
			const previous = groups[index - 1].at(-1)!;
			const next = groups[index][0];
			const midWord = /[\p{L}\p{N}]$/u.test(previous.lyrics) && /^[\p{L}\p{N}]/u.test(next.lyrics);
			expect(midWord).toBe(false);
		}
		expect(lyrics(groups)).toBe(
			'Camina la Virgen pura, camino de Nazaret; como el camino es tan largo, al niño le ha dado sed.'
		);
	});

	it('keeps a trailing chord-only segment with the preceding word', () => {
		const groups = groupLineSegments([segment('', 'hola '), segment('Am', '')]);
		expect(groups).toEqual([[segment('', 'hola '), segment('Am', '')]]);
	});

	it('does not glue across punctuation or spaces', () => {
		const groups = groupLineSegments([segment('', 'hola,'), segment('C', 'adios')]);
		expect(groups).toEqual([[segment('', 'hola,')], [segment('C', 'adios')]]);
	});
});
