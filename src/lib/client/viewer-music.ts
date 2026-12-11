import type { Song } from 'chordsheetjs';
import { chordProInlineTokens, isCommentDirective } from '#lib/core/chordpro-inline.js';
import type { Notation } from '#lib/core/viewer-preferences.js';
import type { AccidentalMode } from '#lib/core/user-preferences.js';
import type { MinorChordDisplaySuffix } from '#lib/core/user-preferences.js';
import { chordLabelForDisplay } from '#lib/core/chord-display.js';
import { canonicalChord } from '#lib/core/chord-notation.js';

type ChordSheetLibrary = typeof import('chordsheetjs');

export type { Notation } from '#lib/core/viewer-preferences.js';
export type AccidentalPreference = '#' | 'b';

export interface ViewerMusicConfig {
	accidental: AccidentalPreference;
	accidentalMode?: AccidentalMode;
	minorChordDisplaySuffix?: MinorChordDisplaySuffix;
}

export const defaultViewerMusicConfig: ViewerMusicConfig = { accidental: '#' };

export function accidentalForOffset(mode: AccidentalMode, semitones: number): AccidentalPreference {
	return mode === 'flat' || (mode === 'directional' && semitones < 0) ? 'b' : '#';
}

export interface SongKey {
	pitchClass: number;
	minor: boolean;
}

const sharpNames = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;
const flatNames = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'] as const;
const solfegeNames = [
	'Do',
	'Do#',
	'Re',
	'Re#',
	'Mi',
	'Fa',
	'Fa#',
	'Sol',
	'Sol#',
	'La',
	'La#',
	'Si'
] as const;
const flatSolfegeNames = [
	'Do',
	'Reb',
	'Re',
	'Mib',
	'Mi',
	'Fa',
	'Solb',
	'Sol',
	'Lab',
	'La',
	'Sib',
	'Si'
] as const;
const naturalPitch = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 } as const;
const majorSteps = [0, 2, 4, 5, 7, 9, 11] as const;
const minorSteps = [0, 2, 3, 5, 7, 8, 10] as const;
const romanDegrees = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'] as const;

const modulo = (value: number) => ((value % 12) + 12) % 12;

export function parseSongKey(value: string): SongKey | null {
	const match = /^([A-G])([#b♯♭]?)(m?)$/.exec(value.trim());
	if (!match) return null;
	const base = naturalPitch[match[1] as keyof typeof naturalPitch];
	const accidental =
		match[2] === '#' || match[2] === '♯' ? 1 : match[2] === 'b' || match[2] === '♭' ? -1 : 0;
	return { pitchClass: modulo(base + accidental), minor: match[3] === 'm' };
}

export function parseRootPitchClass(value: string): number | null {
	const parsed = parseSongKey(value);
	if (parsed) return parsed.pitchClass;
	const trimmed = value.trim();
	const sharp = solfegeNames.indexOf(trimmed as (typeof solfegeNames)[number]);
	if (sharp >= 0) return sharp;
	const flat = flatSolfegeNames.indexOf(trimmed as (typeof flatSolfegeNames)[number]);
	if (flat >= 0) return flat;
	if (trimmed.endsWith('m')) return parseRootPitchClass(trimmed.slice(0, -1));
	return null;
}

export function originalSongKey(library: ChordSheetLibrary, song: Song): SongKey | null {
	if (song.key) {
		const explicit = parseSongKey(song.key);
		if (explicit) return explicit;
	}
	for (const line of song.lines) {
		for (const item of line.items) {
			const values =
				item instanceof library.ChordLyricsPair
					? [item.chords]
					: item instanceof library.Tag && isCommentDirective(item.name)
						? chordProInlineTokens(item.value)
								.filter((token) => token.kind === 'chord')
								.map((token) => token.value)
						: [];
			for (const value of values) {
				if (!value) continue;
				try {
					const chord = library.Chord.parse(value);
					if (!chord?.root) continue;
					const symbolRoot = chord.toChordSymbol('C').root?.toString() ?? '';
					const inferred = parseSongKey(symbolRoot) ?? parseSongKey(chord.root.toString());
					if (inferred) return inferred;
				} catch {
					// Skip annotations that cannot be interpreted as chords.
				}
			}
		}
	}
	return null;
}

export function transposeSongKey(key: SongKey, semitones: number): SongKey {
	return { pitchClass: modulo(key.pitchClass + semitones), minor: key.minor };
}

export function offsetForTone(original: SongKey, targetPitchClass: number): number {
	const upward = modulo(targetPitchClass - original.pitchClass);
	return upward > 6 ? upward - 12 : upward;
}

export function symbolKeyName(
	key: SongKey,
	config: ViewerMusicConfig = defaultViewerMusicConfig
): string {
	const name = (config.accidental === '#' ? sharpNames : flatNames)[key.pitchClass];
	return `${name}${key.minor ? 'm' : ''}`;
}

export function toneLabel(
	key: SongKey,
	notation: Notation,
	config: ViewerMusicConfig = defaultViewerMusicConfig
): string {
	const symbol = symbolKeyName(key, config);
	const minorSuffix = config.minorChordDisplaySuffix ?? 'm';
	const shownSymbol = key.minor ? symbol.slice(0, -1) + minorSuffix : symbol;
	const solfege = (config.accidental === '#' ? solfegeNames : flatSolfegeNames)[key.pitchClass];
	switch (notation) {
		case 'symbol':
			return shownSymbol;
		case 'solfege':
			return `${solfege}${key.minor ? minorSuffix : ''}`;
		case 'special-solfege':
			return key.minor ? solfege.toLowerCase() : solfege.toUpperCase();
		case 'number':
			return `1${key.minor ? minorSuffix : ''}·${shownSymbol}`;
		case 'roman':
			return `${key.minor ? 'i' : 'I'}·${shownSymbol}`;
		case 'hidden':
			return `${solfege}${key.minor ? minorSuffix : ''}`;
	}
}

export function chromaticTones(
	original: SongKey,
	notation: Notation,
	config: ViewerMusicConfig = defaultViewerMusicConfig,
	mode?: AccidentalMode
): { offset: number; label: string }[] {
	return Array.from({ length: 12 }, (_, index) => {
		const offset = index - 5;
		const toneConfig = mode ? { ...config, accidental: accidentalForOffset(mode, offset) } : config;
		return { offset, label: toneLabel(transposeSongKey(original, offset), notation, toneConfig) };
	});
}

function specialSolfege(value: string, canonicalSuffix: string): string {
	const minor = /^m(?!aj)/.test(canonicalSuffix);
	return value
		.split('/')
		.map((part, index) => {
			const match = /^(Do|Re|Mi|Fa|Sol|La|Si)([#b]?)/.exec(part);
			if (!match) return part;
			const [, note, accidental] = match;
			const root = minor && index === 0 ? note.toLowerCase() : note.toUpperCase();
			const suffix =
				index === 0
					? minor
						? canonicalSuffix.slice(1)
						: canonicalSuffix
					: part.slice(match[0].length);
			return `${root}${accidental}${suffix}`;
		})
		.join('/');
}

function minorDegree(
	pitchClass: number,
	key: SongKey,
	notation: 'number' | 'roman',
	minorChord: boolean,
	config: ViewerMusicConfig
): string {
	const interval = modulo(pitchClass - key.pitchClass);
	const steps: readonly number[] = key.minor ? minorSteps : majorSteps;
	let degree = steps.indexOf(interval);
	let accidental = '';
	if (degree < 0) {
		if (config.accidental === '#') {
			degree = steps.findIndex((step) => modulo(step + 1) === interval);
			accidental = '#';
		} else {
			degree = steps.findIndex((step) => modulo(step - 1) === interval);
			accidental = 'b';
		}
	}
	if (degree < 0) throw new Error('Cannot determine relative chord degree.');
	const name = notation === 'number' ? String(degree + 1) : romanDegrees[degree];
	return `${accidental}${notation === 'roman' && minorChord ? name.toLowerCase() : name}`;
}

function relativeMinorChord(
	library: ChordSheetLibrary,
	value: string,
	key: SongKey,
	notation: 'number' | 'roman',
	config: ViewerMusicConfig
): string {
	const chord = library.Chord.parse(value);
	if (!chord?.root) return value;
	const root = parseSongKey(chord.root.toString());
	if (!root) return value;
	const rootLabel = minorDegree(root.pitchClass, key, notation, chord.root.isMinor(), config);
	const suffix = chord.suffix ?? '';
	const shownSuffix =
		notation === 'roman' && chord.root.isMinor() ? suffix.replace(/^m(?!aj)/, '') : suffix;
	let bass = '';
	if (chord.bass) {
		const bassKey = parseSongKey(chord.bass.toString());
		if (bassKey) bass = `/${minorDegree(bassKey.pitchClass, key, notation, false, config)}`;
	}
	return `${rootLabel}${shownSuffix}${bass}`;
}

export function displayViewerChord(
	library: ChordSheetLibrary,
	value: string,
	notation: Notation,
	key: SongKey | null,
	config: ViewerMusicConfig = defaultViewerMusicConfig
): string {
	if (notation === 'hidden') return '';
	const chord = library.Chord.parse(value);
	if (!chord) return value;
	const reference = key ? symbolKeyName(key, config) : 'C';
	const symbol = chord.toChordSymbol(reference).useAccidental(config.accidental).normalize('C');
	const canonicalMain = canonicalChord(value, null)?.split('/')[0];
	const canonicalSuffix = canonicalMain?.match(/^[A-G][#b]{0,2}(.*)$/)?.[1] ?? chord.suffix ?? '';
	const formatLabel = (label: string) =>
		chordLabelForDisplay(
			label,
			canonicalSuffix,
			symbol.suffix ?? '',
			config.minorChordDisplaySuffix ?? 'm'
		);
	if (notation === 'symbol') return formatLabel(symbol.toString());
	if (notation === 'solfege' || notation === 'special-solfege') {
		const solfege = symbol
			.toChordSolfege(reference)
			.useAccidental(config.accidental)
			.normalize('Do')
			.toString();
		return notation === 'special-solfege'
			? specialSolfege(solfege, canonicalSuffix)
			: formatLabel(solfege);
	}
	if (!key) return formatLabel(symbol.toString());
	if (key.minor)
		return formatLabel(relativeMinorChord(library, symbol.toString(), key, notation, config));
	return notation === 'number'
		? formatLabel(symbol.toNumeric(reference).toString())
		: formatLabel(symbol.toNumeral(reference).toString());
}
