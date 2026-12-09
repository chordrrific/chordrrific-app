import { describe, expect, it } from 'vitest';
import { displaySongTitle, hasTitleDirective, titleFromChordPro } from './song-title.js';

describe('ChordPro title', () => {
	it('joins repeated title directives and accepts its short form', () => {
		expect(titleFromChordPro('{title: First}\n{title: Second}')).toBe('First / Second');
		expect(titleFromChordPro('{title: First}\n{title: Second}', '')).toBe('FirstSecond');
		expect(titleFromChordPro('{t: Short}\n[C]Song')).toBe('Short');
		expect(
			displaySongTitle({ content: '{title: First}\n{title: Second}', title: 'First / Second' }, '')
		).toBe('FirstSecond');
	});
	it('ignores title-like text inside raw environments', () => {
		expect(titleFromChordPro('{title: Real}\n{start_of_svg}\n{title: Literal}\n{end_of_svg}')).toBe(
			'Real'
		);
		expect(titleFromChordPro('{title: From %{key_from} to %{key_actual}}')).toBe(
			'From %{key_from} to %{key_actual}'
		);
	});

	it('requires a nonempty title when saving', () => {
		expect(hasTitleDirective('[C]Song')).toBe(false);
		expect(hasTitleDirective('{title: }\n[C]Song')).toBe(false);
		expect(() => titleFromChordPro('[C]Song')).toThrow('{title: ...}');
		expect(() => titleFromChordPro('{title: }')).toThrow();
	});
});
