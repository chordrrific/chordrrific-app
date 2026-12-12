import { describe, expect, it } from 'vitest';
import {
	deleteSelectedTextLines,
	moveDirectiveToLine,
	moveSelectedTextLines,
	pairedEnvironmentLines,
	placeSelectedTextLines,
	removeSelectedTextToken
} from './text-line-selection.js';

describe('line selection in the text editor', () => {
	it('moves disjoint lines together without changing their relative order', () => {
		const source = 'A\nB\nC\nD\nE';
		expect(moveSelectedTextLines(source, [0, 2], 1)).toEqual({
			text: 'B\nA\nD\nC\nE',
			selected: [1, 3]
		});
		expect(placeSelectedTextLines(source, [0, 2], 5)).toEqual({
			text: 'B\nD\nE\nA\nC',
			selected: [3, 4]
		});
	});
	it('removes both environment markers and keeps their content', () => {
		const source = '{start_of_verse}\nLine\n{end_of_verse}\nAfter';
		expect(pairedEnvironmentLines(source, [0])).toEqual([0, 2]);
		expect(deleteSelectedTextLines(source, [0])).toBe('Line\nAfter');
		expect(removeSelectedTextToken(source, 0, '{start_of_verse}'.length)).toBe('Line\nAfter');
		expect(
			removeSelectedTextToken(
				'{start_of_verse}\nLine\n{end_of_verse}',
				0,
				'{start_of_verse}'.length
			)
		).toBe('Line');
		expect(deleteSelectedTextLines(source, [0], false)).toBe('Line\n{end_of_verse}\nAfter');
		expect(removeSelectedTextToken(source, 0, '{start_of_verse}'.length, false)).toBe(
			'Line\n{end_of_verse}\nAfter'
		);
	});
	it('moves an inline directive onto a separate line', () => {
		const source = 'One {comment: hi}\nTwo';
		const from = source.indexOf('{');
		expect(moveDirectiveToLine(source, from, source.indexOf('}') + 1, 2)).toEqual({
			text: 'One \nTwo\n{comment: hi}',
			from: 'One \nTwo\n'.length,
			to: 'One \nTwo\n{comment: hi}'.length
		});
	});
});
