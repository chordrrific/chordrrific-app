import type * as ChordSheetLibrary from 'chordsheetjs';
import { canonicalChord, canonicalSongKey, inferredSongKey } from '#lib/core/chord-notation.js';
import type { Notation } from '#lib/core/viewer-preferences.js';
import type { MinorChordDisplaySuffix } from '#lib/core/user-preferences.js';
import { assistantInlineTokens } from './assistant-inline-tokens.js';
import { displayViewerChord, parseSongKey } from './viewer-music.js';

export interface AssistantChordPreview {
	from: number;
	to: number;
	label: string;
}

export function assistantChordPreviews(
	text: string,
	notation: Notation,
	songKey: string,
	library: typeof ChordSheetLibrary,
	minorChordDisplaySuffix: MinorChordDisplaySuffix = 'm'
): AssistantChordPreview[] {
	if (notation === 'hidden') return [];
	const tokens = assistantInlineTokens(text);
	const key =
		canonicalSongKey(songKey) ??
		tokens
			.map((token) => canonicalChord(token.text.slice(1, -1), null))
			.map((chord) => (chord ? inferredSongKey(chord) : null))
			.find((candidate) => candidate !== null) ??
		null;
	const displayKey = key ? parseSongKey(key) : null;
	const previews: AssistantChordPreview[] = [];
	for (const token of tokens) {
		const chord = canonicalChord(token.text.slice(1, -1), key);
		if (!chord || chord.startsWith('*')) continue;
		try {
			if (!library.Chord.parse(chord)?.root) continue;
			const label = displayViewerChord(library, chord, notation, displayKey, {
				accidental: '#',
				minorChordDisplaySuffix
			});
			if (label) previews.push({ from: token.from, to: token.to, label });
		} catch {
			// An incomplete or invalid chord has no preview while it is being edited.
		}
	}
	return previews;
}
