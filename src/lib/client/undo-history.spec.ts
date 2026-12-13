import { describe, expect, it, vi } from 'vitest';
import { createUndoHistory } from './undo-history.js';

describe('undo history', () => {
	it('restores destructive steps and invalidates redo after a new change', () => {
		const history = createUndoHistory('A');
		history.push('AB');
		history.push('B');
		expect(history.undo()).toBe('AB');
		expect(history.undo()).toBe('A');
		expect(history.redo()).toBe('AB');
		history.push('AC');
		expect(history.canRedo).toBe(false);
		expect(history.undo()).toBe('AB');
	});

	it('groups typing in one field but separates another field and later edits', () => {
		vi.useFakeTimers();
		try {
			const history = createUndoHistory('');
			history.push('a', 'title');
			vi.advanceTimersByTime(200);
			history.push('ab', 'title');
			history.push('abc', 'artist');
			expect(history.undo()).toBe('ab');
			expect(history.undo()).toBe('');
			vi.advanceTimersByTime(600);
			history.push('x', 'title');
			vi.advanceTimersByTime(600);
			history.push('xy', 'title');
			expect(history.undo()).toBe('x');
		} finally {
			vi.useRealTimers();
		}
	});
});
