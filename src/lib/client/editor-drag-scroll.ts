export function editorDragScrollSpeed(
	y: number,
	top: number,
	bottom: number,
	margin = 56,
	maximum = 14
): number {
	if (y < top - 24 || y > bottom + 24 || bottom <= top) return 0;
	if (y < top + margin) return -Math.ceil(maximum * Math.min(1, (top + margin - y) / margin));
	if (y > bottom - margin) return Math.ceil(maximum * Math.min(1, (y - bottom + margin) / margin));
	return 0;
}

export type EditorTouchGestureMode = 'pending' | 'select' | 'scroll';

export function editorTouchGestureMode(
	dx: number,
	dy: number,
	elapsedMs: number,
	startsOnDirective: boolean
): EditorTouchGestureMode {
	const distance = Math.hypot(dx, dy);
	if (distance <= 6) return 'pending';
	if (startsOnDirective || Math.abs(dx) >= Math.abs(dy)) return 'select';
	return elapsedMs >= 80 || distance / Math.max(elapsedMs, 1) <= 0.35 ? 'select' : 'scroll';
}

export interface EditorTap {
	x: number;
	y: number;
	time: number;
	pointerType: string;
}

export function isEditorDoubleTap(first: EditorTap, second: EditorTap): boolean {
	return (
		first.pointerType === second.pointerType &&
		second.time >= first.time &&
		second.time - first.time <= 350 &&
		Math.hypot(second.x - first.x, second.y - first.y) <= 28
	);
}
