import type * as ChordSheetLibrary from 'chordsheetjs';
import type { Notation } from '#lib/core/viewer-preferences.js';
import type { MinorChordDisplaySuffix } from '#lib/core/user-preferences.js';
import { assistantChordPreviews } from './assistant-chord-preview.js';
import type { AssistantNode } from './assistant-song.js';
import { radialChordDisplayName, radialNotes } from './radial-chord.js';

export interface AssistantChordRowItem {
	label: string;
	chord: string;
}

export function assistantOtherSongText(nodes: AssistantNode[], editingId: string): string {
	return nodes
		.flatMap((node) => [
			node.id === editingId ? '' : (node.text ?? ''),
			...(node.children ? [assistantOtherSongText(node.children, editingId)] : [])
		])
		.join('\n');
}

export function assistantChordRow(
	text: string,
	songContent: string,
	notation: Notation,
	songKey: string,
	library: typeof ChordSheetLibrary,
	minorChordDisplaySuffix: MinorChordDisplaySuffix = 'm'
): AssistantChordRowItem[] {
	const shownNotation = notation === 'hidden' ? 'symbol' : notation;
	const seen = new Set<string>();
	const items: AssistantChordRowItem[] = [];
	for (const source of [text, songContent]) {
		for (const preview of assistantChordPreviews(
			source,
			shownNotation,
			songKey,
			library,
			minorChordDisplaySuffix
		)) {
			const lineStart = source.lastIndexOf('\n', preview.from - 1) + 1;
			if (source[lineStart] === '#' || seen.has(preview.label)) continue;
			seen.add(preview.label);
			items.push({ label: preview.label, chord: source.slice(preview.from + 1, preview.to - 1) });
		}
	}
	for (const note of radialNotes) {
		for (const minor of [false, true]) {
			const chord = `${note.symbol}${minor ? 'm' : ''}`;
			const label = radialChordDisplayName(
				note.symbol,
				'',
				minor,
				null,
				shownNotation,
				songKey,
				minorChordDisplaySuffix
			);
			if (seen.has(label)) continue;
			seen.add(label);
			items.push({ label, chord });
		}
	}
	return items;
}
