import { describe, expect, it } from 'vitest';
import {
	assistantCursorTarget,
	assistantInlineTokens,
	assistantInsertionPoint,
	assistantSelectableTokens,
	assistantTokenAt,
	moveAssistantInlineToken,
	moveSelectedAssistantInlineToken,
	removeAssistantInlineToken
} from './assistant-inline-tokens.js';

describe('assistant inline blocks', () => {
	it('recognizes chords and inline annotations as whole blocks', () => {
		const text = 'Ho[C]la [*rit.] fin';
		expect(assistantInlineTokens(text).map((token) => token.text)).toEqual(['[C]', '[*rit.]']);
		expect(assistantTokenAt(text, 3)?.text).toBe('[C]');
		expect(assistantTokenAt(text, 9)?.text).toBe('[*rit.]');
	});
	it('ignores apparent chords inside code comments and directive values', () => {
		expect(
			assistantInlineTokens('# [C] hidden\n{comment: [D] hidden}\n[E]shown').map(
				(token) => token.text
			)
		).toEqual(['[E]']);
		expect(assistantCursorTarget('{comment: x} next', 0, 1, 'word', true)).toBe(
			'{comment: x}'.length
		);
		expect(
			assistantSelectableTokens('# {comment: ignored}\n{comment: active}').map(
				(token) => token.text
			)
		).toEqual(['{comment: active}']);
		expect(assistantInsertionPoint('Before {comment: hi} after', 12)).toBe(7);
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
	it('moves a selected block one character or word and keeps its new range', () => {
		const text = 'Ho[C]la [G]mundo';
		const selected = { from: 2, to: 5 };
		expect(moveSelectedAssistantInlineToken(text, selected, -1, 'character')).toEqual({
			text: 'H[C]ola [G]mundo',
			from: 1,
			to: 4
		});
		const right = moveSelectedAssistantInlineToken(text, selected, 1, 'character');
		expect(right).toEqual({ text: 'Hol[C]a [G]mundo', from: 3, to: 6 });
		expect(moveSelectedAssistantInlineToken(right!.text, right!, 1, 'character')).toEqual({
			text: 'Hola[C] [G]mundo',
			from: 4,
			to: 7
		});
		expect(moveSelectedAssistantInlineToken(text, selected, -1, 'word')?.text).toBe(
			'[C]Hola [G]mundo'
		);
		expect(moveSelectedAssistantInlineToken(text, selected, 1, 'word')?.text).toBe(
			'Hola[C] [G]mundo'
		);
	});
	it('moves a selected block past adjacent blocks and preserves selection at an edge', () => {
		const text = '[C][*rit.]Hola';
		const first = { from: 0, to: 3 };
		expect(moveSelectedAssistantInlineToken(text, first, 1, 'character')).toEqual({
			text: '[*rit.][C]Hola',
			from: 7,
			to: 10
		});
		expect(moveSelectedAssistantInlineToken(text, first, -1, 'character')).toEqual({
			text,
			...first
		});
		expect(moveSelectedAssistantInlineToken(text, { from: 0, to: 2 }, 1, 'character')).toBeNull();
		expect(assistantCursorTarget(text, 0, 1, 'character', true)).toBe(3);
	});
});
