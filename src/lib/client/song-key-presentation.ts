import type { Notation } from '#lib/core/viewer-preferences.js';
import { parseSongKey, toneLabel } from './viewer-music.js';

/** Show a song key in the selected absolute notation without changing its stored value. */
export function songKeyOptionLabel(value: string, notation: Notation): string {
	if (notation !== 'solfege' && notation !== 'special-solfege') return value;
	const key = parseSongKey(value);
	if (!key) return value;
	const accidental = value.includes('b') ? 'b' : '#';
	const shown = toneLabel(notation === 'solfege' ? { ...key, minor: false } : key, notation, {
		accidental
	});
	return `${shown}${notation === 'solfege' && key.minor ? ' menor' : ''} (${value})`;
}
