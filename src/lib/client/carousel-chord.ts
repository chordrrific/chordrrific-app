import type { Notation } from '#lib/core/viewer-preferences.js';
import { radialChordDisplayName } from './radial-chord.js';

export interface CarouselNote {
	root: string;
	accidental: '' | '#' | 'b';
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

export function carouselChord(
	note: CarouselNote | null,
	quality: 'major' | 'minor' | null,
	suffix: string | null,
	bass: CarouselNote | null,
	notation: Notation,
	songKey: string
): { stored: string; display: string } | null {
	if (!note) return null;
	const minor = quality === 'minor';
	const bassSymbol = bass ? `/${bass.root}${bass.accidental}` : '';
	const bassDisplay = bass
		? `/${radialChordDisplayName(bass.root, bass.accidental, false, null, notation, songKey)}`
		: '';
	return {
		stored: `${note.root}${note.accidental}${suffix ?? (minor ? 'm' : '')}${bassSymbol}`,
		display: `${radialChordDisplayName(note.root, note.accidental, minor, suffix, notation, songKey)}${bassDisplay}`
	};
}
