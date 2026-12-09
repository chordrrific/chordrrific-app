import type { ChordPickerOrder } from '#lib/core/user-preferences.js';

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
