type ChordSheetLibrary = typeof import('chordsheetjs');
import { expandMetadataTemplate } from '#lib/core/metadata-template.js';
import { chordProInlineTokens, isCommentDirective } from '#lib/core/chordpro-inline.js';
import { normalizePreviewSolfege } from '#lib/core/chordpro-format.js';
import { bisMetadataNames, defaultBisMarkerTemplate } from '#lib/core/user-preferences.js';
import {
	defaultTransposeDisplayPreferences,
	transposeDisplayText,
	type TransposeDisplayPreferences
} from '#lib/core/transpose-presentation.js';
import {
	defaultViewerMusicConfig,
	displayViewerChord,
	originalSongKey,
	parseRootPitchClass,
	parseSongKey,
	symbolKeyName,
	transposeSongKey,
	accidentalForOffset,
	type SongKey,
	type ViewerMusicConfig
} from './viewer-music.js';

export type { Notation } from './viewer-music.js';
import type { Notation } from './viewer-music.js';
export type { ChorusMode } from '#lib/core/viewer-preferences.js';
import type { ChorusMode } from '#lib/core/viewer-preferences.js';

export interface PreviewSegment {
	chord: string;
	annotation?: string;
	symbolChord?: string;
	lyrics: string;
}

export interface PreviewCommentToken {
	kind: 'text' | 'chord' | 'annotation';
	text: string;
	symbolChord?: string;
}

export interface PreviewLine {
	kind: 'line';
	segments: PreviewSegment[];
	hasChords: boolean;
	commentStyle?: CommentStyle;
	commentParts?: PreviewCommentToken[];
	key?: SongKey | null;
	accidental?: '#' | 'b';
}

export type CommentStyle = 'standard' | 'italic' | 'box';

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

export interface PreviewTranspose {
	kind: 'transpose';
	text: string;
	direction: 'up' | 'down' | null;
	semitones: number;
}

export type PreviewPart = PreviewLine | PreviewBis | PreviewCapo | PreviewTranspose;

type SectionKind = 'plain' | 'verse' | 'chorus' | 'bridge';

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
	style: CommentStyle;
	parts?: PreviewCommentToken[];
}

type SourceBlock = SectionBlock | ChorusReference | CommentBlock | PreviewCapo | PreviewTranspose;
interface CommentChordDisplay {
	chord: string;
	key: SongKey | null;
	accidental: '#' | 'b';
}
export type PreviewBlock =
	| SectionBlock
	| CommentBlock
	| PreviewCapo
	| PreviewTranspose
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
	subtitle: string | null;
	byline: string | null;
	copyright: string | null;
	blocks: PreviewBlock[];
	hasKey: boolean;
	hasChords: boolean;
	hasChorusReferences: boolean;
	originalKey: SongKey | null;
	currentKey: SongKey | null;
	chords: SongPreviewChord[];
	error: string | null;
}

function containsSongText(parts: readonly PreviewPart[]): boolean {
	return parts.some((part) =>
		part.kind === 'bis'
			? containsSongText(part.parts)
			: part.kind === 'line' &&
				!part.commentStyle &&
				part.segments.some((segment) => Boolean(segment.chord || segment.lyrics.trim()))
	);
}

export function nextTextBlockSourceIndex(
	blocks: readonly PreviewBlock[],
	referenceSourceIndex: number
): number | null {
	const next = blocks.find(
		(block) =>
			block.kind === 'section' &&
			block.sourceIndex > referenceSourceIndex &&
			containsSongText(block.parts)
	);
	return next?.kind === 'section' ? next.sourceIndex : null;
}

function displayParts(
	library: ChordSheetLibrary,
	parts: PreviewPart[],
	notation: Notation,
	key: SongKey | null,
	musicDisplay: ViewerMusicConfig
): PreviewPart[] {
	return parts.map((part): PreviewPart => {
		if (part.kind === 'capo' || part.kind === 'transpose') return part;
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
				const lineKey = part.key === undefined ? key : part.key;
				const lineDisplay = part.accidental
					? { ...musicDisplay, accidental: part.accidental }
					: musicDisplay;
				let symbolChord: string | null = null;
				if (segment.chord) {
					try {
						const parsed = library.Chord.parse(segment.chord);
						if (parsed?.isChordSymbol() && parsed.root)
							symbolChord = displayViewerChord(library, segment.chord, 'symbol', lineKey, {
								accidental: lineDisplay.accidental
							});
					} catch {
						// Keep rendering the displayed text if this token is not a chord symbol.
					}
				}
				return {
					...segment,
					chord: segment.chord
						? displayViewerChord(library, segment.chord, notation, lineKey, lineDisplay)
						: '',
					...(symbolChord ? { symbolChord } : {})
				};
			})
		};
	});
}

function displayCommentContent(
	library: ChordSheetLibrary,
	value: string,
	notation: Notation,
	offset: number,
	key: SongKey | null,
	accidental: '#' | 'b',
	minorChordDisplaySuffix: ViewerMusicConfig['minorChordDisplaySuffix']
): { parts: PreviewCommentToken[] | undefined; chords: CommentChordDisplay[] } {
	const tokens = chordProInlineTokens(value);
	if (tokens.every((token) => token.kind === 'text')) return { parts: undefined, chords: [] };
	const chords: CommentChordDisplay[] = [];
	const parts = tokens.map((token): PreviewCommentToken => {
		if (token.kind !== 'chord') return { kind: token.kind, text: token.value };
		try {
			const parsed = library.Chord.parse(token.value);
			if (parsed?.root) {
				const transposed = parsed.transpose(offset).useAccidental(accidental).toString();
				const symbolChord = displayViewerChord(library, transposed, 'symbol', key, {
					accidental
				});
				chords.push({ chord: transposed, key, accidental });
				return {
					kind: 'chord',
					text: displayViewerChord(library, transposed, notation, key, {
						accidental,
						minorChordDisplaySuffix
					}),
					symbolChord
				};
			}
		} catch {
			// An unrecognized bracketed value is displayed without transposition.
		}
		return { kind: 'annotation', text: token.value };
	});
	return { parts, chords };
}

function collectChordList(
	library: ChordSheetLibrary,
	song: import('chordsheetjs').Song,
	notation: Notation,
	key: SongKey | null,
	musicDisplay: ViewerMusicConfig,
	chordDisplay: ReadonlyMap<
		import('chordsheetjs').ChordLyricsPair,
		{ key: SongKey | null; accidental: '#' | 'b' }
	>,
	commentChordDisplay: ReadonlyMap<import('chordsheetjs').Tag, CommentChordDisplay[]>
): SongPreviewChord[] {
	const seen = new Set<string>();
	const entries: {
		pitchClass: number;
		chord: string;
		key: SongKey | null;
		accidental: '#' | 'b';
	}[] = [];
	function addChord(chord: string, display: { key: SongKey | null; accidental: '#' | 'b' }) {
		try {
			const parsed = library.Chord.parse(chord);
			if (!parsed?.root) return;
			const symbolRoot = parsed.toChordSymbol('C').root?.toString() ?? '';
			const pitchClass =
				parseRootPitchClass(symbolRoot) ?? parseRootPitchClass(parsed.root.toString());
			if (pitchClass === null) return;
			const identity = `${pitchClass}:${parsed.suffix || ''}`;
			if (seen.has(identity)) return;
			seen.add(identity);
			entries.push({
				pitchClass,
				chord,
				key: display.key,
				accidental: display.accidental
			});
		} catch {
			// Skip annotations that cannot be interpreted as chords.
		}
	}
	for (const line of song.lines) {
		for (const item of line.items) {
			if (item instanceof library.ChordLyricsPair && item.chords) {
				addChord(
					item.chords,
					chordDisplay.get(item) ?? { key, accidental: musicDisplay.accidental }
				);
			} else if (item instanceof library.Tag) {
				for (const entry of commentChordDisplay.get(item) ?? []) addChord(entry.chord, entry);
			}
		}
	}
	entries.sort((a, b) => a.pitchClass - b.pitchClass);
	const displayNotation = notation === 'hidden' ? 'symbol' : notation;
	return entries.map((entry) => ({
		label: displayViewerChord(library, entry.chord, displayNotation, entry.key, {
			accidental: entry.accidental,
			minorChordDisplaySuffix: musicDisplay.minorChordDisplaySuffix
		}),
		symbol: displayViewerChord(library, entry.chord, 'symbol', entry.key, {
			accidental: entry.accidental
		})
	}));
}

function parseTransposeValue(
	value: string
): { offset: number; accidental: '#' | 'b' | null } | null {
	const trimmed = value.trim();
	if (!trimmed) return null;
	const match = /^([+-]?\d+)([sf])?$/i.exec(trimmed);
	if (!match || !Number.isSafeInteger(Number(match[1])))
		throw new Error('Invalid {transpose} value.');
	return {
		offset: Number(match[1]),
		accidental: match[2] ? (match[2].toLowerCase() === 's' ? '#' : 'b') : null
	};
}

function leadingTransposeOffset(
	library: ChordSheetLibrary,
	song: import('chordsheetjs').Song
): number {
	const offsets: number[] = [];
	for (const line of song.lines) {
		const directive = line.items.find((item) => item instanceof library.Tag);
		if (directive instanceof library.Tag) {
			if (directive.name === 'transpose') {
				const transpose = parseTransposeValue(directive.value);
				if (transpose) offsets.push(transpose.offset);
				else offsets.pop();
			} else if (isCommentDirective(directive.name)) {
				for (const token of chordProInlineTokens(directive.value)) {
					if (token.kind !== 'chord') continue;
					try {
						if (library.Chord.parse(token.value)?.root)
							return offsets.reduce((total, offset) => total + offset, 0);
					} catch {
						// Continue until the first usable chord.
					}
				}
			}
			continue;
		}
		for (const item of line.items) {
			if (!(item instanceof library.ChordLyricsPair) || !item.chords) continue;
			try {
				const chord = library.Chord.parse(item.chords);
				if (chord?.isChordSymbol() && chord.root)
					return offsets.reduce((total, offset) => total + offset, 0);
			} catch {
				// Continue until the first usable chord.
			}
		}
	}
	return 0;
}

function collectBlocks(
	library: ChordSheetLibrary,
	song: import('chordsheetjs').Song,
	notation: Notation,
	globalOffset: number,
	bisDisplay: BisDisplayConfig,
	baseKey: SongKey | null,
	musicDisplay: ViewerMusicConfig,
	metadata: Record<string, string>,
	transposeDisplay: TransposeDisplayPreferences,
	chordDisplay: Map<
		import('chordsheetjs').ChordLyricsPair,
		{ key: SongKey | null; accidental: '#' | 'b' }
	>,
	commentChordDisplay: Map<import('chordsheetjs').Tag, CommentChordDisplay[]>
): SourceBlock[] {
	const blocks: SourceBlock[] = [];
	let current: SectionBlock | null = null;
	const bisStack: PreviewBis[] = [];
	const transposeStack: { offset: number; accidental: '#' | 'b' | null }[] = [];
	let currentBaseKey = baseKey;
	let localOffset = 0;
	let localAccidental = musicDisplay.accidental;
	let seenChord = false;

	function updateTransposition() {
		localOffset = transposeStack.reduce((total, entry) => total + entry.offset, 0);
		const override = transposeStack.findLast((entry) => entry.accidental !== null)?.accidental;
		localAccidental =
			override ??
			(musicDisplay.accidentalMode && localOffset !== 0
				? accidentalForOffset(musicDisplay.accidentalMode, localOffset)
				: musicDisplay.accidental);
		if (currentBaseKey && metadata.key) {
			metadata.key_actual = symbolKeyName(transposeSongKey(currentBaseKey, localOffset), {
				accidental: localAccidental
			});
			if (transposeStack.length > 0) {
				metadata.key_from = symbolKeyName(currentBaseKey, { accidental: localAccidental });
			} else delete metadata.key_from;
		}
	}
	updateTransposition();

	function flush() {
		if (bisStack.length > 0) throw new Error('Missing {x_chordrrific_end_of_bis} directive.');
		if (current && (current.parts.length > 0 || current.section === 'chorus')) blocks.push(current);
		current = null;
	}

	for (const [sourceIndex, line] of song.lines.entries()) {
		const directive = line.items.find((item) => item instanceof library.Tag);
		if (directive instanceof library.Tag) {
			if (directive.name === 'key') {
				currentBaseKey = parseSongKey(directive.value);
				updateTransposition();
				continue;
			}
			if (directive.name === 'transpose') {
				const previousOffset = localOffset;
				const transpose = parseTransposeValue(directive.value);
				if (transpose) transposeStack.push(transpose);
				else transposeStack.pop();
				updateTransposition();
				if (
					transposeDisplay.showTranspose &&
					(seenChord || transposeDisplay.showInitialTranspose)
				) {
					const semitones = localOffset - previousOffset;
					const key = currentBaseKey
						? symbolKeyName(transposeSongKey(currentBaseKey, localOffset), {
								accidental: localAccidental
							})
						: '';
					const marker: PreviewTranspose = {
						kind: 'transpose',
						text: transposeDisplayText(transposeDisplay.transposeTextTemplate, key, semitones),
						direction: semitones > 0 ? 'up' : semitones < 0 ? 'down' : null,
						semitones
					};
					if (bisStack.length > 0) bisStack.at(-1)!.parts.push(marker);
					else if (current) current.parts.push(marker);
					else blocks.push(marker);
				}
				continue;
			}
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
			if (['start_of_chorus', 'start_of_verse', 'start_of_bridge'].includes(directive.name)) {
				flush();
				current = {
					kind: 'section',
					section:
						directive.name === 'start_of_chorus'
							? 'chorus'
							: directive.name === 'start_of_bridge'
								? 'bridge'
								: 'verse',
					parts: [],
					label: directive.label.trim() || null,
					sourceIndex,
					recalled: false
				};
				continue;
			}
			if (['end_of_chorus', 'end_of_verse', 'end_of_bridge'].includes(directive.name)) {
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
			const commentStyle: CommentStyle | null =
				directive.name === 'comment_italic' || directive.name === 'ci'
					? 'italic'
					: directive.name === 'comment_box' || directive.name === 'cb'
						? 'box'
						: directive.name === 'comment' ||
							  directive.name === 'c' ||
							  directive.name === 'highlight'
							? 'standard'
							: null;
			if (commentStyle) {
				const commentText = expandMetadataTemplate(
					restoreAutomaticMetadata(directive.value),
					metadata
				);
				const comment = displayCommentContent(
					library,
					commentText,
					notation,
					globalOffset + localOffset,
					currentBaseKey ? transposeSongKey(currentBaseKey, localOffset) : null,
					localAccidental,
					musicDisplay.minorChordDisplaySuffix
				);
				if (comment.chords.length) {
					commentChordDisplay.set(directive, comment.chords);
					seenChord = true;
				}
				if (bisStack.length > 0 || current) {
					const commentLine: PreviewLine = {
						kind: 'line',
						segments: [{ chord: '', lyrics: commentText }],
						hasChords: false,
						commentStyle,
						...(comment.parts ? { commentParts: comment.parts } : {})
					};
					if (bisStack.length > 0) bisStack.at(-1)!.parts.push(commentLine);
					else current?.parts.push(commentLine);
				} else {
					blocks.push({
						kind: 'comment',
						text: commentText,
						style: commentStyle,
						...(comment.parts ? { parts: comment.parts } : {})
					});
				}
				continue;
			}
		}

		const segments: PreviewSegment[] = [];
		for (const item of line.items) {
			if (item instanceof library.ChordLyricsPair) {
				if (item.chords) seenChord = true;
				const chord =
					item.chords && localOffset
						? item.transpose(localOffset).useAccidental(localAccidental).chords
						: item.chords;
				item.chords = chord;
				chordDisplay.set(item, {
					key: currentBaseKey ? transposeSongKey(currentBaseKey, localOffset) : null,
					accidental: localAccidental
				});
				segments.push({
					chord,
					...(item.annotation ? { annotation: item.annotation } : {}),
					lyrics: expandMetadataTemplate(restoreAutomaticMetadata(item.lyrics ?? ''), metadata)
				});
			} else if (item instanceof library.Literal) {
				segments.push({
					chord: '',
					lyrics: expandMetadataTemplate(restoreAutomaticMetadata(item.string), metadata)
				});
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
			hasChords: segments.some((segment) => Boolean(segment.chord || segment.annotation)),
			key: currentBaseKey ? transposeSongKey(currentBaseKey, localOffset) : null,
			accidental: localAccidental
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
const automaticKeyTokens = { key_actual: '\uE001', key_from: '\uE002' } as const;
const literalHash = '\uE003';

function protectLiteralHashes(content: string): string {
	return content
		.split('\n')
		.map((line) => {
			if (line.startsWith('#')) return line;
			if (line.startsWith('\\#')) return literalHash + line.slice(2);
			return line.replace(/^([ \t]+)\\?#/, `$1${literalHash}`);
		})
		.join('\n');
}

function protectAutomaticMetadata(content: string): string {
	return content
		.replaceAll('%{key_actual}', automaticKeyTokens.key_actual)
		.replaceAll('%{key_from}', automaticKeyTokens.key_from);
}

function restoreAutomaticMetadata(value: string): string {
	return value
		.replaceAll(automaticKeyTokens.key_actual, '%{key_actual}')
		.replaceAll(automaticKeyTokens.key_from, '%{key_from}')
		.replaceAll(literalHash, '#');
}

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
	musicDisplay: ViewerMusicConfig = defaultViewerMusicConfig,
	transposeDisplay: TransposeDisplayPreferences & {
		metadataSeparator?: string;
	} = defaultTransposeDisplayPreferences
): SongPreview {
	let hasKey = false;
	let hasChords = false;
	let hasChorusReferences = false;
	let originalKey: SongKey | null = null;
	let currentKey: SongKey | null = null;
	try {
		let song = new library.ChordProParser().parse(
			protectDirectiveClosures(
				protectLiteralHashes(protectAutomaticMetadata(normalizePreviewSolfege(content)))
			)
		);
		restoreDirectiveClosures(library, song);
		hasKey = Boolean(song.key);
		hasChords = song.lines.some((line) =>
			line.items.some((item) => item instanceof library.ChordLyricsPair && Boolean(item.chords))
		);
		const sourceKey = originalSongKey(library, song);
		originalKey =
			sourceKey && !hasKey
				? transposeSongKey(sourceKey, leadingTransposeOffset(library, song))
				: sourceKey;
		currentKey = originalKey ? transposeSongKey(originalKey, semitones) : null;
		const sourceDisplayKey = sourceKey ? transposeSongKey(sourceKey, semitones) : null;
		song = song.transpose(semitones, { accidental: musicDisplay.accidental });
		const metadata = Object.fromEntries(
			Object.entries(song.metadata.metadata).map(([name, value]) => [
				name,
				(Array.isArray(value) ? value : [value])
					.map((part) => restoreAutomaticMetadata(part))
					.join(transposeDisplay.metadataSeparator ?? ' / ')
			])
		) as Record<string, string>;
		const chordDisplay = new Map<
			import('chordsheetjs').ChordLyricsPair,
			{ key: SongKey | null; accidental: '#' | 'b' }
		>();
		const commentChordDisplay = new Map<import('chordsheetjs').Tag, CommentChordDisplay[]>();
		const source = collectBlocks(
			library,
			song,
			notation,
			semitones,
			bisDisplay,
			sourceDisplayKey,
			musicDisplay,
			metadata,
			transposeDisplay,
			chordDisplay,
			commentChordDisplay
		).map((block): SourceBlock =>
			block.kind === 'section'
				? {
						...block,
						parts: displayParts(library, block.parts, notation, currentKey, musicDisplay)
					}
				: block
		);
		hasChords ||= commentChordDisplay.size > 0;
		const chords = collectChordList(
			library,
			song,
			notation,
			currentKey,
			musicDisplay,
			chordDisplay,
			commentChordDisplay
		);
		hasChorusReferences = source.some((block) => block.kind === 'chorus-reference');
		const artist = metadata.artist ?? '';
		const album = metadata.album ?? '';
		const year = metadata.year ?? '';
		const albumYear = `${album}${year ? ` (${year})` : ''}`.trim();
		const byline = album
			? [artist, albumYear].filter(Boolean).join(' - ')
			: `${artist}${year ? ` (${year})` : ''}`.trim();

		return {
			title: metadata.title ? expandMetadataTemplate(metadata.title, metadata) : null,
			subtitle: metadata.subtitle ? expandMetadataTemplate(metadata.subtitle, metadata) : null,
			byline: byline ? expandMetadataTemplate(byline, metadata) : null,
			copyright: metadata.copyright ? expandMetadataTemplate(metadata.copyright, metadata) : null,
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
			subtitle: null,
			byline: null,
			copyright: null,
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
