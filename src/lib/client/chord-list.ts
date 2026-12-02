import type { ChordDiagramShape } from './chord-diagram-types.js';
import { chordsSizeRange, type ChordsRows } from '#lib/core/viewer-preferences.js';

export const chordListBaseSizeEm = 5;
export const chordListPreviewWidthEm = 20;
export const chordListPreviewRows = 5;
const previewGapEm = 0.5;

export interface ChordListEntry {
	chord: { label: string; symbol: string };
	shape: ChordDiagramShape;
}

export function chordListEntries(
	chords: readonly { label: string; symbol: string }[],
	shapes: readonly (readonly ChordDiagramShape[] | undefined)[]
): ChordListEntry[] {
	const entries: ChordListEntry[] = [];
	for (const [index, chord] of chords.entries()) {
		const shape = shapes[index]?.[0];
		if (shape) entries.push({ chord, shape });
	}
	return entries;
}

export function chordListColumns(
	count: number,
	rows: number,
	naturalColumns: number
): number | null {
	if (rows <= 0) return null;
	const needed = Math.ceil(count / rows);
	return needed > naturalColumns ? needed : null;
}

function fitColumns(sizeEm: number): number {
	return Math.max(
		1,
		Math.floor((chordListPreviewWidthEm + previewGapEm) / (sizeEm + previewGapEm))
	);
}

function overflowColumns(): number {
	const minSizeEm = (chordListBaseSizeEm * chordsSizeRange.min) / 100;
	return fitColumns(minSizeEm) + 1;
}

export function chordListPreviewCount(rows: ChordsRows, size: number): number {
	if (rows > 0) return rows * overflowColumns();
	return chordListPreviewRows * fitColumns((chordListBaseSizeEm * size) / 100);
}

export function chordListSizeValue(size: number): string {
	return `calc(${chordListBaseSizeEm}em * ${size} / 100)`;
}

export function chordListPreviewMaxWidth(): string {
	return `${chordListPreviewWidthEm}em`;
}

export function rowsToSlider(rows: ChordsRows): number {
	return rows === 0 ? 6 : rows;
}

export function sliderToRows(slider: number): ChordsRows {
	return slider === 6 ? 0 : (slider as ChordsRows);
}
