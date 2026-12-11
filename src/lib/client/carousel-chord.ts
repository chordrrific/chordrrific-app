import type { Notation } from '#lib/core/viewer-preferences.js';
import type { ChordQuality } from '#lib/core/chord-extensions.js';
import type { MinorChordDisplaySuffix } from '#lib/core/user-preferences.js';
import { radialChordDisplayName } from './radial-chord.js';

export interface CarouselNote {
	root: string;
	accidental: '' | '#' | 'b';
}

export function isCarouselNoteAvailable(
	root: string,
	accidental: CarouselNote['accidental']
): boolean {
	return !(
		(accidental === 'b' && (root === 'C' || root === 'F')) ||
		(accidental === '#' && (root === 'E' || root === 'B'))
	);
}

export interface CarouselTap {
	x: number;
	y: number;
	time: number;
}

export function isCarouselDoubleTap(first: CarouselTap, second: CarouselTap): boolean {
	return (
		second.time - first.time <= 350 &&
		second.time >= first.time &&
		Math.hypot(second.x - first.x, second.y - first.y) <= 28
	);
}

export function selectedCarouselExtension(
	current: string | null,
	pressed: string,
	accepting: boolean
): string | null {
	return accepting ? pressed : current === pressed ? null : pressed;
}

export function carouselChord(
	note: CarouselNote | null,
	quality: ChordQuality | null,
	suffix: string | null,
	bass: CarouselNote | null,
	notation: Notation,
	songKey: string,
	minorChordDisplaySuffix: MinorChordDisplaySuffix = 'm'
): { stored: string; display: string } | null {
	if (!note) return null;
	const minor = quality === 'minor';
	const bassSymbol = bass ? `/${bass.root}${bass.accidental}` : '';
	const bassDisplay = bass
		? `/${radialChordDisplayName(bass.root, bass.accidental, false, null, notation, songKey)}`
		: '';
	return {
		stored: `${note.root}${note.accidental}${suffix ?? (minor ? 'm' : '')}${bassSymbol}`,
		display: `${radialChordDisplayName(note.root, note.accidental, minor, suffix, notation, songKey, minorChordDisplaySuffix)}${bassDisplay}`
	};
}
