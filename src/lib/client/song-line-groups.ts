import type { PreviewSegment } from './song-preview.js';

const ENDS_WORD = /[\p{L}\p{N}]$/u;
const STARTS_WORD = /^[\p{L}\p{N}]/u;
const CHUNK = /[^\s]+\s*|\s+/g;

function isBlank(text: string): boolean {
	return text.trim() === '';
}

/**
 * Splits a line into word-sized groups so the viewer can wrap at any word, and
 * glues the pieces of words that a mid-word chord split into a single group, so
 * wrapping never breaks a word between chords. Groups with a single segment
 * render as plain columns; multi-segment groups must stay together on one flex
 * line.
 */
export function groupLineSegments(segments: readonly PreviewSegment[]): PreviewSegment[][] {
	const groups: PreviewSegment[][] = [];
	let current: PreviewSegment[] = [];
	let lastText = '';

	function push(piece: PreviewSegment, join: boolean): void {
		if (!join && current.length > 0) {
			groups.push(current);
			current = [];
		}
		current.push(piece);
	}

	for (const segment of segments) {
		if (isBlank(segment.lyrics)) {
			push(segment, true);
			continue;
		}
		const chunks = segment.lyrics.match(CHUNK) ?? [];
		for (let index = 0; index < chunks.length; index++) {
			const chunk = chunks[index];
			const piece: PreviewSegment =
				index === 0 ? { ...segment, lyrics: chunk } : { chord: '', lyrics: chunk };
			push(piece, ENDS_WORD.test(lastText) && STARTS_WORD.test(chunk));
			lastText = chunk;
		}
	}
	if (current.length > 0) groups.push(current);
	return groups;
}
