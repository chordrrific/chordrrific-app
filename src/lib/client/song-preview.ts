type ChordSheetLibrary = typeof import('chordsheetjs');
import { expandMetadataTemplate } from '#lib/core/metadata-template.js';
import { bisMetadataNames, defaultBisMarkerTemplate } from '#lib/core/user-preferences.js';
import {
	defaultViewerMusicConfig,
	displayViewerChord,
	originalSongKey,
	parseRootPitchClass,
	transposeSongKey,
	type SongKey,
	type ViewerMusicConfig
} from './viewer-music.js';

export type { Notation } from './viewer-music.js';
import type { Notation } from './viewer-music.js';
export type { ChorusMode } from '#lib/core/viewer-preferences.js';
import type { ChorusMode } from '#lib/core/viewer-preferences.js';

export interface PreviewSegment {
	chord: string;
	symbolChord?: string;
	lyrics: string;
}

export interface PreviewLine {
	kind: 'line';
	segments: PreviewSegment[];
	hasChords: boolean;
	comment?: boolean;
}

export interface BisDisplayConfig {
	markerTemplate: string;
}

export const defaultBisDisplayConfig: BisDisplayConfig = {
	markerTemplate: defaultBisMarkerTemplate
};

export interface PreviewBis {
	kind: 'bis';
	parts: PreviewPart[];
	repeat: number | null;
	label: string | null;
	marker: string;
}

export interface PreviewCapo {
	kind: 'capo';
	fret: number;
}

export type PreviewPart = PreviewLine | PreviewBis | PreviewCapo;

type SectionKind = 'plain' | 'verse' | 'chorus';

interface SectionBlock {
	kind: 'section';
	section: SectionKind;
	parts: PreviewPart[];
	label: string | null;
	sourceIndex: number;
	recalled: boolean;
	targetSourceIndex?: number;
}

interface ChorusReference {
	kind: 'chorus-reference';
	label: string | null;
	sourceIndex: number;
}

interface CommentBlock {
	kind: 'comment';
	text: string;
}

type SourceBlock = SectionBlock | ChorusReference | CommentBlock | PreviewCapo;
export type PreviewBlock =
	| SectionBlock
	| CommentBlock
	| PreviewCapo
	| {
			kind: 'chorus-label';
			sourceIndex: number;
			targetSourceIndex: number;
			sectionLabel: string | null;
	  }
	| { kind: 'missing-chorus'; label: string | null };

export interface SongPreviewChord {
	label: string;
	symbol: string;
}

export interface SongPreview {
	title: string | null;
	blocks: PreviewBlock[];
	hasKey: boolean;
	hasChords: boolean;
	hasChorusReferences: boolean;
	originalKey: SongKey | null;
	currentKey: SongKey | null;
	chords: SongPreviewChord[];
	error: string | null;
}

function displayParts(
	library: ChordSheetLibrary,
	parts: PreviewPart[],
	notation: Notation,
	key: SongKey | null,
	musicDisplay: ViewerMusicConfig
): PreviewPart[] {
	return parts.map((part): PreviewPart => {
		if (part.kind === 'capo') return part;
		if (part.kind === 'bis') {
			return { ...part, parts: displayParts(library, part.parts, notation, key, musicDisplay) };
		}
		if (notation === 'hidden') {
			return {
				...part,
				hasChords: false,
				segments: [{ chord: '', lyrics: part.segments.map((segment) => segment.lyrics).join('') }]
			};
		}
		return {
			...part,
			segments: part.segments.map((segment) => {
				let symbolChord: string | null = null;
				if (segment.chord) {
					try {
						const parsed = library.Chord.parse(segment.chord);
						if (parsed?.isChordSymbol() && parsed.root)
							symbolChord = displayViewerChord(library, segment.chord, 'symbol', key, musicDisplay);
					} catch {
						// Keep rendering the displayed text if this token is not a chord symbol.
					}
				}
				return {
					...segment,
					chord: segment.chord
						? displayViewerChord(library, segment.chord, notation, key, musicDisplay)
						: '',
					...(symbolChord ? { symbolChord } : {})
				};
			})
		};
	});
}

function collectChordList(
	library: ChordSheetLibrary,
	song: import('chordsheetjs').Song,
	notation: Notation,
	key: SongKey | null,
	musicDisplay: ViewerMusicConfig
): SongPreviewChord[] {
	const seen = new Set<string>();
	const entries: { pitchClass: number; chord: string }[] = [];
	for (const line of song.lines) {
		for (const item of line.items) {
			if (!(item instanceof library.ChordLyricsPair) || !item.chords) continue;
			try {
				const parsed = library.Chord.parse(item.chords);
				if (!parsed?.root) continue;
				const symbolRoot = parsed.toChordSymbol('C').root?.toString() ?? '';
				const pitchClass =
					parseRootPitchClass(symbolRoot) ?? parseRootPitchClass(parsed.root.toString());
				if (pitchClass === null) continue;
				const identity = `${pitchClass}:${parsed.suffix || ''}`;
				if (seen.has(identity)) continue;
				seen.add(identity);
				entries.push({ pitchClass, chord: item.chords });
			} catch {
				// Skip annotations that cannot be interpreted as chords.
			}
		}
	}
	entries.sort((a, b) => a.pitchClass - b.pitchClass);
	const displayNotation = notation === 'hidden' ? 'symbol' : notation;
	return entries.map((entry) => ({
		label: displayViewerChord(library, entry.chord, displayNotation, key, musicDisplay),
		symbol: displayViewerChord(library, entry.chord, 'symbol', key, musicDisplay)
	}));
}

function collectBlocks(
	library: ChordSheetLibrary,
	song: import('chordsheetjs').Song,
	bisDisplay: BisDisplayConfig
): SourceBlock[] {
	const blocks: SourceBlock[] = [];
	let current: SectionBlock | null = null;
	const bisStack: PreviewBis[] = [];

	function flush() {
		if (bisStack.length > 0) throw new Error('Missing {x_chordrrific_end_of_bis} directive.');
		if (current && (current.parts.length > 0 || current.section === 'chorus')) blocks.push(current);
		current = null;
	}

	for (const [sourceIndex, line] of song.lines.entries()) {
		const directive = line.items.find((item) => item instanceof library.Tag);
		if (directive instanceof library.Tag) {
			if (directive.name === 'capo') {
				const value = directive.value.trim();
				if (/^\d+$/.test(value)) {
					const fret = Number(value);
					if (Number.isSafeInteger(fret)) {
						const capo: PreviewCapo = { kind: 'capo', fret };
						if (bisStack.length > 0) bisStack.at(-1)!.parts.push(capo);
						else if (current) current.parts.push(capo);
						else blocks.push(capo);
					}
				}
				continue;
			}
			if (directive.name === 'start_of_chorus' || directive.name === 'start_of_verse') {
				flush();
				current = {
					kind: 'section',
					section: directive.name === 'start_of_chorus' ? 'chorus' : 'verse',
					parts: [],
					label: directive.label.trim() || null,
					sourceIndex,
					recalled: false
				};
				continue;
			}
			if (directive.name === 'end_of_chorus' || directive.name === 'end_of_verse') {
				flush();
				continue;
			}
			if (directive.name === 'x_chordrrific_start_of_bis') {
				if (bisStack.length >= 2) {
					throw new Error('{x_chordrrific_start_of_bis} supports at most two nested levels.');
				}
				if (!current) {
					current = {
						kind: 'section',
						section: 'plain',
						parts: [],
						label: null,
						sourceIndex,
						recalled: false
					};
				}
				const rawRepeat = directive.attributes.repeat?.trim();
				let repeat: number | null = null;
				if (rawRepeat !== undefined) {
					repeat = Number(rawRepeat);
					if (!/^\d+$/.test(rawRepeat) || !Number.isSafeInteger(repeat) || repeat < 1) {
						throw new Error(
							'The repeat attribute of {x_chordrrific_start_of_bis} must be a positive integer.'
						);
					}
				}
				const bis: PreviewBis = {
					kind: 'bis',
					parts: [],
					repeat,
					label: directive.attributes.label ?? null,
					marker: expandMetadataTemplate(
						bisDisplay.markerTemplate,
						{
							'chordrrific.bis.label': directive.attributes.label ?? null,
							'chordrrific.bis.repeat': repeat
						},
						bisMetadataNames
					)
				};
				const parent = bisStack.at(-1);
				if (parent) parent.parts.push(bis);
				else current.parts.push(bis);
				bisStack.push(bis);
				continue;
			}
			if (directive.name === 'x_chordrrific_end_of_bis') {
				if (bisStack.length === 0)
					throw new Error('Unexpected {x_chordrrific_end_of_bis} directive.');
				bisStack.pop();
				continue;
			}
			if (directive.name.startsWith('x_')) continue;
			if (directive.name === 'chorus') {
				flush();
				blocks.push({
					kind: 'chorus-reference',
					label: directive.label.trim() || null,
					sourceIndex
				});
				continue;
			}
			if (directive.isComment()) {
				if (bisStack.length > 0 || current) {
					const comment: PreviewLine = {
						kind: 'line',
						segments: [{ chord: '', lyrics: directive.value }],
						hasChords: false,
						comment: true
					};
					if (bisStack.length > 0) bisStack.at(-1)!.parts.push(comment);
					else current?.parts.push(comment);
				} else {
					blocks.push({ kind: 'comment', text: directive.value });
				}
				continue;
			}
		}

		const segments: PreviewSegment[] = [];
		for (const item of line.items) {
			if (item instanceof library.ChordLyricsPair) {
				segments.push({ chord: item.chords, lyrics: item.lyrics ?? '' });
			} else if (item instanceof library.Literal) {
				segments.push({ chord: '', lyrics: item.string });
			}
		}
		if (segments.length === 0) {
			const blank: PreviewLine = {
				kind: 'line',
				segments: [{ chord: '', lyrics: '' }],
				hasChords: false
			};
			if (bisStack.length > 0) bisStack.at(-1)!.parts.push(blank);
			else if (current?.section === 'plain') flush();
			else current?.parts.push(blank);
			continue;
		}
		if (!current) {
			current = {
				kind: 'section',
				section: 'plain',
				parts: [],
				label: null,
				sourceIndex,
				recalled: false
			};
		}
		const previewLine: PreviewLine = {
			kind: 'line',
			segments,
			hasChords: segments.some((segment) => Boolean(segment.chord))
		};
		if (bisStack.length > 0) bisStack.at(-1)!.parts.push(previewLine);
		else current.parts.push(previewLine);
	}
	flush();
	return blocks;
}

function resolveChorus(
	reference: ChorusReference,
	choruses: SectionBlock[]
): SectionBlock | undefined {
	const matches = reference.label
		? choruses.filter((chorus) => chorus.label === reference.label)
		: choruses;
	const previous = matches.filter((chorus) => chorus.sourceIndex < reference.sourceIndex);
	return previous.at(-1) ?? (reference.label ? matches[0] : undefined);
}

function displayBlocks(
	source: SourceBlock[],
	mode: ChorusMode,
	referenceModes: Readonly<Record<number, ChorusMode>>
): PreviewBlock[] {
	const choruses = source.filter(
		(block): block is SectionBlock => block.kind === 'section' && block.section === 'chorus'
	);
	return source.flatMap((block): PreviewBlock[] => {
		if (block.kind !== 'chorus-reference') return [block];
		const displayMode = referenceModes[block.sourceIndex] ?? mode;
		if (displayMode === 'hidden') return [];
		const target = resolveChorus(block, choruses);
		if (!target) return [{ kind: 'missing-chorus', label: block.label }];
		if (displayMode === 'label') {
			return [
				{
					kind: 'chorus-label',
					sourceIndex: block.sourceIndex,
					targetSourceIndex: target.sourceIndex,
					sectionLabel: target.label
				}
			];
		}
		return [
			{
				...target,
				sourceIndex: block.sourceIndex,
				recalled: true,
				targetSourceIndex: target.sourceIndex
			}
		];
	});
}

const nestedDirectiveClose = '\uE000';

function protectDirectiveClosures(content: string): string {
	return content
		.split('\n')
		.map((line) => {
			if (!/^\s*\{.*\}\s*$/.test(line)) return line;
			const lastClose = line.lastIndexOf('}');
			return `${line.slice(0, lastClose).replaceAll('}', nestedDirectiveClose)}${line.slice(lastClose)}`;
		})
		.join('\n');
}

function restoreDirectiveClosures(
	library: ChordSheetLibrary,
	song: import('chordsheetjs').Song
): void {
	for (const line of song.lines) {
		for (const item of line.items) {
			if (!(item instanceof library.Tag)) continue;
			if (item.value.includes(nestedDirectiveClose))
				item.value = item.value.replaceAll(nestedDirectiveClose, '}');
			for (const [name, value] of Object.entries(item.attributes)) {
				if (value.includes(nestedDirectiveClose))
					item.attributes[name] = value.replaceAll(nestedDirectiveClose, '}');
			}
		}
	}
}

export function renderSongPreview(
	library: ChordSheetLibrary,
	content: string,
	notation: Notation,
	semitones: number,
	chorusMode: ChorusMode = 'label',
	bisDisplay: BisDisplayConfig = defaultBisDisplayConfig,
	referenceModes: Readonly<Record<number, ChorusMode>> = {},
	musicDisplay: ViewerMusicConfig = defaultViewerMusicConfig
): SongPreview {
	let hasKey = false;
	let hasChords = false;
	let hasChorusReferences = false;
	let originalKey: SongKey | null = null;
	let currentKey: SongKey | null = null;
	try {
		let song = new library.ChordProParser().parse(protectDirectiveClosures(content));
		restoreDirectiveClosures(library, song);
		hasKey = Boolean(song.key);
		hasChords = song.lines.some((line) =>
			line.items.some((item) => item instanceof library.ChordLyricsPair && Boolean(item.chords))
		);
		originalKey = originalSongKey(library, song);
		currentKey = originalKey ? transposeSongKey(originalKey, semitones) : null;
		if (notation !== 'hidden')
			song = song.transpose(semitones, { accidental: musicDisplay.accidental });
		const chords = collectChordList(library, song, notation, currentKey, musicDisplay);
		const source = collectBlocks(library, song, bisDisplay).map((block): SourceBlock =>
			block.kind === 'section'
				? {
						...block,
						parts: displayParts(library, block.parts, notation, currentKey, musicDisplay)
					}
				: block
		);
		hasChorusReferences = source.some((block) => block.kind === 'chorus-reference');

		return {
			title: song.getSingleMetadataValue('title'),
			blocks: displayBlocks(source, chorusMode, referenceModes),
			hasKey,
			hasChords,
			hasChorusReferences,
			originalKey,
			currentKey,
			chords,
			error: null
		};
	} catch (cause) {
		return {
			title: null,
			blocks: [],
			hasKey,
			hasChords,
			hasChorusReferences,
			originalKey,
			currentKey,
			chords: [],
			error: cause instanceof Error ? cause.message : String(cause)
		};
	}
}
