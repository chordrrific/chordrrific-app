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
export const viewerInstruments = ['guitar', 'ukulele', 'piano'] as const;
export type ViewerInstrument = (typeof viewerInstruments)[number];

export interface SongViewerPins {
	pinnedTone: number | null;
	pinnedNotation: Notation | null;
	pinnedInstrument: ViewerInstrument | null;
	pinnedChorusMode: ChorusMode | null;
	pinnedChordsMode: ChordsMode | null;
}

export type SongViewerPinUpdate = Partial<SongViewerPins>;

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
	return pins;
}
