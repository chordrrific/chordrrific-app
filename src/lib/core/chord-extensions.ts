import { ValidationError } from './validation.js';

// Chord suffixes accepted by ChordPro. Keep the two menus separate so a minor
// extension always includes its minor qualifier when inserted.
export const majorChordExtensions = [
	'5',
	'6',
	'7',
	'maj7',
	'9',
	'maj9',
	'11',
	'13',
	'maj13',
	'add2',
	'add4',
	'add9',
	'sus2',
	'sus4',
	'7sus4',
	'69',
	'7b5',
	'7#5',
	'7b9',
	'7#9',
	'7#11',
	'7b13',
	'dim',
	'dim7',
	'aug'
] as const;
export const minorChordExtensions = [
	'm6',
	'm7',
	'm9',
	'm11',
	'madd9',
	'm7b5',
	'mmaj7',
	'm69',
	'm#5',
	'm7-5',
	'mmaj9',
	'm9maj7',
	'mb6',
	'msus4',
	'm7sus4'
] as const;

export const defaultMajorChordExtensions = ['6', '7', 'maj7', '9', 'add9', 'sus4'];
export const defaultMinorChordExtensions = ['m6', 'm7', 'm9', 'm11', 'm7b5', 'madd9'];

export function chordExtensionLabel(suffix: string, minor: boolean): string {
	return minor ? suffix.replace(/^m/, '') : suffix;
}

export function cleanChordExtensions(input: unknown, minor: boolean): string[] {
	const allowed: readonly string[] = minor ? minorChordExtensions : majorChordExtensions;
	if (
		!Array.isArray(input) ||
		input.length > 12 ||
		input.some((value) => typeof value !== 'string' || !allowed.includes(value)) ||
		new Set(input).size !== input.length
	)
		throw new ValidationError('Invalid chord extensions');
	return [...input];
}
