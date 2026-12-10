import { describe, expect, it } from 'vitest';
import { songSearchText } from './song-search-text.js';

describe('song search text', () => {
	it('excludes column-zero code comments but includes literal hash lines', () => {
		expect(songSearchText('{title: Prueba}\n# oculto\n # visible\n\\# literal').lyrics).toBe(
			' # visible\n\\# literal'
		);
	});
});
