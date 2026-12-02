import type { Action } from 'svelte/action';

interface ChordBounds {
	left: number;
	width: number;
}

export interface PositionedChordBounds extends ChordBounds {
	top: number;
}

export function chordOffsets(bounds: ChordBounds[], gap: number): number[] {
	let previousRight = Number.NEGATIVE_INFINITY;
	return bounds.map(({ left, width }) => {
		const adjustedLeft = Math.max(left, previousRight + gap);
		previousRight = adjustedLeft + width;
		return adjustedLeft - left;
	});
}

export function chordOffsetsByLine(
	chords: readonly PositionedChordBounds[],
	gap: number
): number[] {
	const offsets = new Array<number>(chords.length).fill(0);
	const lines = new Map<number, number[]>();
	chords.forEach(({ top }, index) => {
		const key = Math.round(top);
		const line = lines.get(key);
		if (line) line.push(index);
		else lines.set(key, [index]);
	});
	for (const indices of lines.values()) {
		const lineOffsets = chordOffsets(
			indices.map((index) => chords[index]),
			gap
		);
		indices.forEach((index, position) => {
			offsets[index] = lineOffsets[position];
		});
	}
	return offsets;
}

export function continuationStarts(tops: readonly number[]): boolean[] {
	const seen = new Set<number>();
	let firstLine = true;
	return tops.map((top) => {
		const key = Math.round(top);
		if (seen.has(key)) return false;
		seen.add(key);
		if (firstLine) {
			firstLine = false;
			return false;
		}
		return true;
	});
}

export const preventChordOverlap: Action<HTMLDivElement, number> = (node) => {
	let frame: number | null = null;
	let destroyed = false;

	function layout() {
		const bisContents = node.querySelectorAll<HTMLElement>('.bis-content');
		for (const content of bisContents) content.style.paddingRight = '';

		for (const row of node.querySelectorAll<HTMLElement>('.chord-sheet .row')) {
			const columns = [...row.querySelectorAll<HTMLElement>('.column')];
			const columnTops = columns.map((column) => column.getBoundingClientRect().top);
			const starts = continuationStarts(columnTops);
			columns.forEach((column, index) => {
				column.classList.toggle('line-start', starts[index]);
			});
			const lineByColumn = new Map<Element, number>(
				columns.map((column, index) => [column, Math.round(columnTops[index])])
			);

			const labels = [...row.querySelectorAll<HTMLElement>('.column > .chord')].filter((label) =>
				label.textContent?.trim()
			);

			for (const label of labels) label.style.transform = '';
			const bounds = labels.map((label) => {
				const rect = label.getBoundingClientRect();
				const line = label.parentElement ? lineByColumn.get(label.parentElement) : undefined;
				return { left: rect.left, width: rect.width, top: line ?? rect.top };
			});
			const offsets = chordOffsetsByLine(bounds, 4);
			labels.forEach((label, index) => {
				if (offsets[index] > 0) label.style.transform = `translateX(${offsets[index]}px)`;
			});
		}

		for (const content of [...bisContents].reverse()) {
			const contentRight = content.getBoundingClientRect().right;
			const chordRights = [...content.querySelectorAll<HTMLElement>('.column > .chord')]
				.filter((label) => label.textContent?.trim())
				.map((label) => label.getBoundingClientRect().right);
			const rightmostChord = Math.max(contentRight, ...chordRights);
			const padding = rightmostChord > contentRight ? rightmostChord - contentRight + 4 : 0;
			if (padding > 0) content.style.paddingRight = `${padding}px`;
		}
	}

	function schedule() {
		if (frame !== null) return;
		frame = requestAnimationFrame(() => {
			frame = null;
			layout();
		});
	}

	layout();
	const mutationObserver = new MutationObserver(schedule);
	mutationObserver.observe(node, { childList: true, subtree: true, characterData: true });
	const resizeObserver = new ResizeObserver(schedule);
	resizeObserver.observe(node);
	void document.fonts.ready.then(() => {
		if (!destroyed) schedule();
	});

	return {
		update() {
			schedule();
		},
		destroy() {
			destroyed = true;
			mutationObserver.disconnect();
			resizeObserver.disconnect();
			if (frame !== null) cancelAnimationFrame(frame);
		}
	};
};
