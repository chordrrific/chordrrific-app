export interface UndoHistory {
	readonly canUndo: boolean;
	readonly canRedo: boolean;
	push(value: string, group?: string): void;
	undo(): string | null;
	redo(): string | null;
}

export function createUndoHistory(initialValue: string, limit = 100): UndoHistory {
	let current = initialValue;
	const past: string[] = [];
	const future: string[] = [];
	let lastGroup: string | null = null;
	let lastChange = 0;
	return {
		get canUndo() {
			return past.length > 0;
		},
		get canRedo() {
			return future.length > 0;
		},
		push(value, group) {
			if (value === current) return;
			const now = Date.now();
			if (!group || group !== lastGroup || now - lastChange > 500) {
				past.push(current);
				if (past.length > limit) past.shift();
			}
			current = value;
			future.length = 0;
			lastGroup = group ?? null;
			lastChange = now;
		},
		undo() {
			const previous = past.pop();
			if (previous === undefined) return null;
			future.push(current);
			current = previous;
			lastGroup = null;
			return current;
		},
		redo() {
			const next = future.pop();
			if (next === undefined) return null;
			past.push(current);
			current = next;
			lastGroup = null;
			return current;
		}
	};
}
