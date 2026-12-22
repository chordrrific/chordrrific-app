import type * as ChordSheetLibrary from 'chordsheetjs';
import type { Notation } from '#lib/core/viewer-preferences.js';
import type { MinorChordDisplaySuffix } from '#lib/core/user-preferences.js';
import { canonicalChord, canonicalSongKey, inferredSongKey } from '#lib/core/chord-notation.js';
import { chordHarmonicField } from '#lib/core/chord-harmonic-field.js';
import { assistantChordPreviews } from './assistant-chord-preview.js';
import { assistantInlineTokens } from './assistant-inline-tokens.js';
import {
	serializeAssistantSong,
	type AssistantNode,
	type AssistantSong
} from './assistant-song.js';
import { scanDirectives } from './chordpro-language.js';
import { radialChordDisplayName, radialNotes } from './radial-chord.js';
import { displayViewerChord, parseSongKey } from './viewer-music.js';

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

export function assistantSongContentAroundNode(
	song: AssistantSong,
	editingId: string
): { before: string; after: string } {
	const marker = `__chord_row_edit_${editingId}__`;
	function mark(nodes: AssistantNode[]): AssistantNode[] {
		return nodes.map((node) =>
			node.id === editingId
				? { ...node, text: marker }
				: node.children
					? { ...node, children: mark(node.children) }
					: node
		);
	}
	const content = serializeAssistantSong({ ...song, body: mark(song.body) });
	const at = content.indexOf(marker);
	return at < 0
		? { before: content, after: '' }
		: { before: content.slice(0, at), after: content.slice(at + marker.length) };
}

function completeChordRow(
	content: string,
	notation: Notation,
	songKey: string,
	library: typeof ChordSheetLibrary,
	minorChordDisplaySuffix: MinorChordDisplaySuffix
): AssistantChordRowItem[] {
	const shownNotation = notation === 'hidden' ? 'symbol' : notation;
	const directives = scanDirectives(content)
		.filter((token) => token.name.toLowerCase() === 'key' && token.closed)
		.map((token) => ({
			from: token.from,
			key: canonicalSongKey(content.slice(token.bodyFrom, token.to - 1).replace(/^\s*:\s*/, ''))
		}))
		.filter((item): item is { from: number; key: string } => item.key !== null);
	const chordTokens = assistantInlineTokens(content);
	const inferred = directives.length
		? null
		: (chordTokens
				.map((token) => canonicalChord(token.text.slice(1, -1), null))
				.map((chord) => (chord ? inferredSongKey(chord) : null))
				.find((key) => key !== null) ?? null);
	const activeKey = directives.length ? (canonicalSongKey(songKey) ?? directives[0].key) : inferred;
	const seenChords = new Set<string>();
	const seenLabels = new Set<string>();
	const items: AssistantChordRowItem[] = [];
	function add(chord: string, key: string | null = activeKey): void {
		if (seenChords.has(chord)) return;
		try {
			if (!library.Chord.parse(chord)?.root) return;
			const label = displayViewerChord(
				library,
				chord,
				shownNotation,
				key ? parseSongKey(key) : null,
				{
					accidental: '#',
					minorChordDisplaySuffix
				}
			);
			if (!label || seenLabels.has(label)) return;
			seenChords.add(chord);
			seenLabels.add(label);
			items.push({ label, chord });
		} catch {
			// An incomplete chord does not become an insertion shortcut.
		}
	}
	const events = [
		...directives.map((item) => ({ from: item.from, kind: 'key' as const, value: item.key })),
		...chordTokens.map((token) => ({
			from: token.from,
			kind: 'chord' as const,
			value: token.text.slice(1, -1)
		}))
	].sort((a, b) => a.from - b.from);
	let currentKey: string | null = inferred;
	for (const event of events) {
		if (event.kind === 'key') {
			currentKey = event.value;
			add(event.value);
		} else {
			const canonical = canonicalChord(event.value, currentKey);
			if (canonical) add(canonical, currentKey);
		}
	}
	const orderedKeys = [activeKey, ...directives.map((item) => item.key)].filter(
		(key): key is string => key !== null && key !== undefined
	);
	const seenKeys = new Set<string>();
	for (const key of orderedKeys) {
		if (seenKeys.has(key)) continue;
		seenKeys.add(key);
		for (const chord of chordHarmonicField(key)) add(chord, key);
	}
	for (const note of radialNotes) {
		for (const minor of [false, true]) add(`${note.symbol}${minor ? 'm' : ''}`);
	}
	return items;
}

export function assistantChordRow(
	text: string,
	songContent: string,
	notation: Notation,
	songKey: string,
	library: typeof ChordSheetLibrary,
	minorChordDisplaySuffix: MinorChordDisplaySuffix = 'm',
	completeSongContent = false
): AssistantChordRowItem[] {
	if (completeSongContent || !text || !songContent)
		return completeChordRow(
			songContent || text,
			notation,
			songKey,
			library,
			minorChordDisplaySuffix
		);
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
