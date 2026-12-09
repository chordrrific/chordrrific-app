import { describe, expect, it } from 'vitest';
import {
	assistantInlineTokens,
	assistantInsertionPoint,
	assistantTokenAt,
	moveAssistantInlineToken,
	removeAssistantInlineToken
} from './assistant-inline-tokens.js';

describe('assistant inline blocks', () => {
	it('recognizes chords and inline annotations as whole blocks', () => {
		const text = 'Ho[C]la [*rit.] fin';
		expect(assistantInlineTokens(text).map((token) => token.text)).toEqual(['[C]', '[*rit.]']);
		expect(assistantTokenAt(text, 3)?.text).toBe('[C]');
		expect(assistantTokenAt(text, 9)?.text).toBe('[*rit.]');
	});
	it('moves blocks without splitting another block', () => {
		const text = '[C]Hola [G]mundo';
		const first = assistantInlineTokens(text)[0];
		expect(moveAssistantInlineToken(text, first, text.indexOf('[G]') + 1).text).toBe(
			'Hola [C][G]mundo'
		);
		expect(moveAssistantInlineToken(text, first, text.length).text).toBe('Hola [G]mundo[C]');
		expect(removeAssistantInlineToken(text, first)).toBe('Hola [G]mundo');
		expect(assistantInsertionPoint(text, text.indexOf('[G]') + 2)).toBe(text.indexOf('[G]') + 3);
	});
});
