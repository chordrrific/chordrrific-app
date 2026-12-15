import { ValidationError } from './validation.js';

export const viewerNotations = [
	'symbol',
	'solfege',
	'special-solfege',
	'number',
	'roman',
	'hidden'
] as const;
export type Notation = (typeof viewerNotations)[number];
export const chorusModes = ['label', 'expanded', 'hidden'] as const;
export type ChorusMode = (typeof chorusModes)[number];
export const chordsModes = ['hidden', 'above', 'below'] as const;
export type ChordsMode = (typeof chordsModes)[number];
export const chordsSizeRange = { min: 50, max: 200, step: 10 } as const;
export const chordsRowsValues = [0, 1, 2, 3, 4, 5] as const;
export type ChordsRows = (typeof chordsRowsValues)[number];
export const viewerInstruments = ['guitar', 'ukulele', 'piano'] as const;
export type ViewerInstrument = (typeof viewerInstruments)[number];

export interface SongViewerPins {
	pinnedTone: number | null;
	pinnedNotation: Notation | null;
	pinnedInstrument: ViewerInstrument | null;
	pinnedChorusMode: ChorusMode | null;
	pinnedChordsMode: ChordsMode | null;
	pinnedChordsSize: number | null;
	pinnedChordsRows: ChordsRows | null;
	pinnedChordsScrollGlow: boolean | null;
}

export type SongViewerPinUpdate = Partial<SongViewerPins>;

export interface ViewerPinContext {
	kind: 'collection' | 'tag';
	id: string;
	name: string;
}

export function resolveSongViewerPins(
	song: SongViewerPins,
	context: SongViewerPinUpdate | null
): SongViewerPins {
	return {
		pinnedTone: context?.pinnedTone ?? song.pinnedTone,
		pinnedNotation: context?.pinnedNotation ?? song.pinnedNotation,
		pinnedInstrument: context?.pinnedInstrument ?? song.pinnedInstrument,
		pinnedChorusMode: context?.pinnedChorusMode ?? song.pinnedChorusMode,
		pinnedChordsMode: context?.pinnedChordsMode ?? song.pinnedChordsMode,
		pinnedChordsSize: context?.pinnedChordsSize ?? song.pinnedChordsSize,
		pinnedChordsRows: context?.pinnedChordsRows ?? song.pinnedChordsRows,
		pinnedChordsScrollGlow: context?.pinnedChordsScrollGlow ?? song.pinnedChordsScrollGlow
	};
}

export function cleanSongViewerPins(input: Record<string, unknown>): SongViewerPinUpdate {
	const pins: SongViewerPinUpdate = {};
	if ('pinnedTone' in input) {
		const value = input.pinnedTone;
		if (
			value !== null &&
			(typeof value !== 'number' || !Number.isInteger(value) || value < 0 || value > 11)
		) {
			throw new ValidationError('Pinned tone must be a pitch class from 0 to 11 or null');
		}
		pins.pinnedTone = value;
	}
	if ('pinnedNotation' in input) {
		const value = input.pinnedNotation;
		if (value !== null && !viewerNotations.some((notation) => notation === value)) {
			throw new ValidationError('Pinned notation is invalid');
		}
		pins.pinnedNotation = value as Notation | null;
	}
	if ('pinnedInstrument' in input) {
		const value = input.pinnedInstrument;
		if (value !== null && !viewerInstruments.some((instrument) => instrument === value)) {
			throw new ValidationError('Pinned instrument is invalid');
		}
		pins.pinnedInstrument = value as ViewerInstrument | null;
	}
	if ('pinnedChorusMode' in input) {
		const value = input.pinnedChorusMode;
		if (value !== null && !chorusModes.some((mode) => mode === value)) {
			throw new ValidationError('Pinned chorus mode is invalid');
		}
		pins.pinnedChorusMode = value as ChorusMode | null;
	}
	if ('pinnedChordsMode' in input) {
		const value = input.pinnedChordsMode;
		if (value !== null && !chordsModes.some((mode) => mode === value)) {
			throw new ValidationError('Pinned chords mode is invalid');
		}
		pins.pinnedChordsMode = value as ChordsMode | null;
	}
	if ('pinnedChordsSize' in input) {
		const value = input.pinnedChordsSize;
		if (
			value !== null &&
			(typeof value !== 'number' ||
				!Number.isInteger(value) ||
				value < chordsSizeRange.min ||
				value > chordsSizeRange.max ||
				(value - chordsSizeRange.min) % chordsSizeRange.step !== 0)
		) {
			throw new ValidationError('Pinned chords size is invalid');
		}
		pins.pinnedChordsSize = value;
	}
	if ('pinnedChordsRows' in input) {
		const value = input.pinnedChordsRows;
		if (value !== null && !chordsRowsValues.some((rows) => rows === value)) {
			throw new ValidationError('Pinned chords rows is invalid');
		}
		pins.pinnedChordsRows = value as ChordsRows | null;
	}
	if ('pinnedChordsScrollGlow' in input) {
		const value = input.pinnedChordsScrollGlow;
		if (value !== null && typeof value !== 'boolean') {
			throw new ValidationError('Pinned chords scroll glow is invalid');
		}
		pins.pinnedChordsScrollGlow = value as boolean | null;
	}
	return pins;
}
