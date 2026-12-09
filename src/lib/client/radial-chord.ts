import type { ChordPickerOrder } from '#lib/core/user-preferences.js';
import type { Notation } from '#lib/core/viewer-preferences.js';
import { parseSongKey } from './viewer-music.js';

const notes = [
	{ symbol: 'C', solfege: 'Do' },
	{ symbol: 'D', solfege: 'Re' },
	{ symbol: 'E', solfege: 'Mi' },
	{ symbol: 'F', solfege: 'Fa' },
	{ symbol: 'G', solfege: 'Sol' },
	{ symbol: 'A', solfege: 'La' },
	{ symbol: 'B', solfege: 'Si' }
] as const;
const majorSteps = [0, 2, 4, 5, 7, 9, 11] as const;
const minorSteps = [0, 2, 3, 5, 7, 8, 10] as const;
const romanDegrees = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'] as const;

export const radialNotes = notes;

export function radialChordName(
	root: string,
	accidental: 'b' | '' | '#',
	minor: boolean,
	suffix: string | null,
	stage: number,
	order: ChordPickerOrder
): string {
	const alteration = stage >= (order === 'accidentals-first' ? 2 : 3) ? accidental : '';
	const qualifier = stage >= (order === 'quality-first' ? 2 : 3) && minor ? 'm' : '';
	return `${root}${alteration}${stage >= 4 && suffix !== null ? suffix : qualifier}`;
}

export function radialChordDisplayName(
	root: string,
	accidental: 'b' | '' | '#',
	minor: boolean,
	suffix: string | null,
	notation: Notation,
	songKey: string
): string {
	const note = notes.find((item) => item.symbol === root);
	const symbol = `${root}${accidental}${suffix ?? (minor ? 'm' : '')}`;
	if (!note || notation === 'symbol' || notation === 'hidden') return symbol;
	const shownSuffix =
		(notation === 'special-solfege' || notation === 'roman') && minor
			? (suffix ?? 'm').replace(/^m/, '')
			: (suffix ?? (minor ? 'm' : ''));
	if (notation === 'solfege') return `${note.solfege}${accidental}${shownSuffix}`;
	if (notation === 'special-solfege') {
		const name = minor ? note.solfege.toLowerCase() : note.solfege.toUpperCase();
		return `${name}${accidental}${shownSuffix}`;
	}
	const key = parseSongKey(songKey);
	const selected = parseSongKey(`${root}${accidental}`);
	if (!key || !selected) return symbol;
	const interval = (selected.pitchClass - key.pitchClass + 12) % 12;
	const steps: readonly number[] = key.minor ? minorSteps : majorSteps;
	let degree = steps.indexOf(interval);
	let alteration = '';
	if (degree < 0) {
		if (accidental === 'b') {
			degree = steps.findIndex((step) => (step + 11) % 12 === interval);
			alteration = 'b';
		} else {
			degree = steps.findIndex((step) => (step + 1) % 12 === interval);
			alteration = '#';
		}
	}
	if (degree < 0) return symbol;
	const name = notation === 'number' ? String(degree + 1) : romanDegrees[degree];
	return `${alteration}${notation === 'roman' && minor ? name.toLowerCase() : name}${shownSuffix}`;
}
