import {
	chorusModes,
	chordsModes,
	chordsRowsValues,
	viewerInstruments,
	viewerNotations,
	type ChorusMode,
	type ChordsMode,
	type ChordsRows,
	type Notation,
	type ViewerInstrument
} from './viewer-preferences.js';
import { ValidationError } from './validation.js';
import type { ViewerTheme } from './viewer-styles.js';

export interface PresentationScroll {
	blockId: string | null;
	offsetRatio: number;
	fallbackRatio: number;
	advanceSteps?: number;
}

export interface PresentationView {
	themeMode?: ViewerTheme;
	semitones: number;
	notation: Notation;
	instrument: ViewerInstrument;
	chorusMode: ChorusMode;
	referenceModes: Record<number, ChorusMode>;
	chordsMode: ChordsMode;
	chordsSize: number;
	chordsRows: ChordsRows;
	chordsScrollGlow: boolean;
	zoom: number;
	query: string;
	scroll: PresentationScroll;
}

export interface PresentationBlockPosition {
	id: string;
	top: number;
	height: number;
}

const zoomRange = { min: 50, max: 250, step: 5 } as const;

function record(input: unknown, label: string): Record<string, unknown> {
	if (input === null || typeof input !== 'object' || Array.isArray(input)) {
		throw new ValidationError(`${label} must be an object`);
	}
	return input as Record<string, unknown>;
}

function integer(input: unknown, label: string, min: number, max: number): number {
	if (typeof input !== 'number' || !Number.isInteger(input) || input < min || input > max) {
		throw new ValidationError(`${label} is out of range`);
	}
	return input;
}

function ratio(input: unknown, label: string): number {
	if (typeof input !== 'number' || !Number.isFinite(input) || input < 0 || input > 1) {
		throw new ValidationError(`${label} must be between 0 and 1`);
	}
	return input;
}

function choice<const T extends readonly string[]>(
	input: unknown,
	values: T,
	label: string
): T[number] {
	if (typeof input !== 'string' || !values.some((value) => value === input)) {
		throw new ValidationError(`${label} is invalid`);
	}
	return input as T[number];
}

export function parsePresentationScroll(input: unknown): PresentationScroll {
	const value = record(input, 'Scroll');
	const blockId = value.blockId;
	if (blockId !== null && (typeof blockId !== 'string' || blockId.length > 128)) {
		throw new ValidationError('Scroll block is invalid');
	}
	return {
		blockId,
		offsetRatio: ratio(value.offsetRatio, 'Scroll offset'),
		fallbackRatio: ratio(value.fallbackRatio, 'Scroll fallback'),
		...(value.advanceSteps === undefined
			? {}
			: { advanceSteps: integer(value.advanceSteps, 'Scroll steps', 0, 1000) })
	};
}

export function retainPresentationAdvance(
	previous: PresentationScroll,
	next: PresentationScroll
): PresentationScroll {
	const samePassage =
		previous.blockId === next.blockId &&
		(previous.blockId !== null || Math.abs(previous.fallbackRatio - next.fallbackRatio) <= 0.02);
	return samePassage && previous.advanceSteps
		? { ...next, advanceSteps: previous.advanceSteps }
		: next;
}

export function parsePresentationView(input: unknown): PresentationView {
	const value = record(input, 'Presentation view');
	const references = record(value.referenceModes, 'Chorus references');
	if (Object.keys(references).length > 500) throw new ValidationError('Too many chorus references');
	const referenceModes: Record<number, ChorusMode> = {};
	for (const [key, mode] of Object.entries(references)) {
		if (!/^(0|[1-9]\d*)$/.test(key) || !Number.isSafeInteger(Number(key))) {
			throw new ValidationError('Chorus reference index is invalid');
		}
		referenceModes[Number(key)] = choice(mode, chorusModes, 'Chorus reference mode');
	}
	const chordsSize = integer(value.chordsSize, 'Chord size', 50, 200);
	const zoom = integer(value.zoom, 'Zoom', zoomRange.min, zoomRange.max);
	if ((zoom - zoomRange.min) % zoomRange.step !== 0) {
		throw new ValidationError('Zoom step is invalid');
	}
	if (typeof value.chordsScrollGlow !== 'boolean') {
		throw new ValidationError('Chord scroll glow must be a boolean');
	}
	if (typeof value.query !== 'string' || value.query.length > 200) {
		throw new ValidationError('Search query is invalid');
	}
	const chordsRows = integer(value.chordsRows, 'Chord rows', 0, 5);
	if (!chordsRowsValues.some((rows) => rows === chordsRows)) {
		throw new ValidationError('Chord rows are invalid');
	}
	return {
		...(value.themeMode === undefined
			? {}
			: { themeMode: choice(value.themeMode, ['light', 'dark'] as const, 'Theme mode') }),
		semitones: integer(value.semitones, 'Semitones', -5, 6),
		notation: choice(value.notation, viewerNotations, 'Notation'),
		instrument: choice(value.instrument, viewerInstruments, 'Instrument'),
		chorusMode: choice(value.chorusMode, chorusModes, 'Chorus mode'),
		referenceModes,
		chordsMode: choice(value.chordsMode, chordsModes, 'Chord mode'),
		chordsSize,
		chordsRows: chordsRows as ChordsRows,
		chordsScrollGlow: value.chordsScrollGlow,
		zoom,
		query: value.query,
		scroll: parsePresentationScroll(value.scroll)
	};
}

export function resolvePresentationScrollTop(
	anchor: PresentationScroll,
	blocks: PresentationBlockPosition[],
	maxScrollTop: number,
	viewportHeight = 0
): number {
	const maximum = Number.isFinite(maxScrollTop) ? Math.max(0, maxScrollTop) : 0;
	const block = blocks.find((item) => item.id === anchor.blockId);
	const base = block
		? block.top + block.height * anchor.offsetRatio
		: maximum * anchor.fallbackRatio;
	const height = Number.isFinite(viewportHeight) ? Math.max(0, viewportHeight) : 0;
	const target = base + (anchor.advanceSteps ?? 0) * height * 0.5;
	return Math.min(maximum, Math.max(0, target));
}
