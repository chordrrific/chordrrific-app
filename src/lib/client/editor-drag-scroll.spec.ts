import { describe, expect, it } from 'vitest';
import { editorDragScrollSpeed, isEditorDoubleTap } from './editor-drag-scroll.js';

describe('editor drag scrolling', () => {
	it('accelerates towards either edge and stops away from them', () => {
		expect(editorDragScrollSpeed(50, 100, 500)).toBe(0);
		expect(editorDragScrollSpeed(100, 100, 500)).toBe(-14);
		expect(editorDragScrollSpeed(150, 100, 500)).toBeLessThan(0);
		expect(editorDragScrollSpeed(300, 100, 500)).toBe(0);
		expect(editorDragScrollSpeed(450, 100, 500)).toBeGreaterThan(0);
		expect(editorDragScrollSpeed(500, 100, 500)).toBe(14);
		expect(editorDragScrollSpeed(550, 100, 500)).toBe(0);
	});
	it('recognizes two nearby taps but not a drag or a later tap', () => {
		const first = { x: 100, y: 120, time: 1000, pointerType: 'mouse' };
		expect(isEditorDoubleTap(first, { ...first, x: 110, time: 1200 })).toBe(true);
		expect(isEditorDoubleTap(first, { ...first, x: 145, time: 1200 })).toBe(false);
		expect(isEditorDoubleTap(first, { ...first, time: 1400 })).toBe(false);
		expect(isEditorDoubleTap(first, { ...first, pointerType: 'touch', time: 1200 })).toBe(false);
	});
});
