import { describe, expect, it } from 'vitest';
import {
	editorDragScrollSpeed,
	editorTouchGestureMode,
	isEditorDoubleTap
} from './editor-drag-scroll.js';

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
	it('selects deliberate drags and directives while keeping fast vertical swipes for scrolling', () => {
		expect(editorTouchGestureMode(2, -3, 10, false)).toBe('pending');
		expect(editorTouchGestureMode(90, 2, 20, false)).toBe('select');
		expect(editorTouchGestureMode(0, -9, 65, false)).toBe('select');
		expect(editorTouchGestureMode(0, -9, 16, false)).toBe('scroll');
		expect(editorTouchGestureMode(0, -9, 16, true)).toBe('select');
	});
});
