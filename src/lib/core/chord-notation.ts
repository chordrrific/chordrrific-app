import { chordExtensionOptions } from './chord-extensions.js';

const solfege = [
	['sol', 'G'],
	['do', 'C'],
	['re', 'D'],
	['mi', 'E'],
	['fa', 'F'],
	['la', 'A'],
	['si', 'B']
] as const;
const letters = ['C', 'D', 'E', 'F', 'G', 'A', 'B'] as const;
const naturalPitches: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const majorSteps = [0, 2, 4, 5, 7, 9, 11];
const minorSteps = [0, 2, 3, 5, 7, 8, 10];
const romanDegrees = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
const suffixPattern = /^(?:(?:maj|min|mi|dim|aug|sus|add|alt|omit|no)|[mMh0-9+#b♯♭°øΔ()/^-])*$/i;
const majorVariantValues = new Map(
	[...chordExtensionOptions.major, ...chordExtensionOptions.special]
		.filter((option) => option.variant !== null)
		.map((option) => [option.variant!, option.value])
);
const minorVariantValues = new Map(
	chordExtensionOptions.minor
		.filter((option) => option.variant !== null)
		.map((option) => [option.variant!, option.value])
);
const minorQualifier = /^(?:min|mi|m(?!a)|-)/i;

interface AbsoluteChord {
	root: string;
	suffix: string;
	minor: boolean;
}

function normalizedAccidental(value: string): string {
	return value.replaceAll('♯', '#').replaceAll('♭', 'b');
}

function normalizedEnharmonicRoot(root: string): string {
	return ({ 'B#': 'C', 'E#': 'F', Cb: 'B', Fb: 'E' } as Record<string, string>)[root] ?? root;
}

function canonicalSuffix(value: string): string {
	const suffix = normalizedAccidental(value);
	const qualifier = minorQualifier.exec(suffix)?.[0];
	if (qualifier) {
		const rest = suffix.slice(qualifier.length);
		return `m${minorVariantValues.get(rest) ?? rest}`;
	}
	const minorVariant = minorVariantValues.get(suffix);
	return majorVariantValues.get(suffix) ?? (minorVariant ? `m${minorVariant}` : suffix);
}

function absoluteChord(value: string): AbsoluteChord | null {
	const solfegeRoot = solfege.find(([name]) => value.slice(0, name.length).toLowerCase() === name);
	const letterRoot = /^[A-Ga-g]/.test(value) ? value[0].toUpperCase() : null;
	const letterRest = value.slice(1).replace(/^[#b♯♭]{1,2}/, '');
	const useSolfege = Boolean(solfegeRoot && (!letterRoot || !suffixPattern.test(letterRest)));
	const rootLength = useSolfege ? solfegeRoot![0].length : 1;
	const root = useSolfege ? solfegeRoot![1] : letterRoot;
	if (!root) return null;
	const accidental = /^[#b♯♭]{1,2}/.exec(value.slice(rootLength))?.[0] ?? '';
	let suffix = value.slice(rootLength + accidental.length);
	if (!suffixPattern.test(suffix)) return null;
	const implicitMinor = Boolean(
		useSolfege && solfegeRoot && value.slice(0, rootLength) === solfegeRoot[0]
	);
	if (implicitMinor && !minorQualifier.test(suffix)) suffix = `m${suffix}`;
	suffix = canonicalSuffix(suffix);
	return {
		root: `${root}${normalizedAccidental(accidental)}`,
		suffix,
		minor: minorQualifier.test(suffix)
	};
}

export function canonicalSongKey(value: string): string | null {
	const chord = absoluteChord(value.trim());
	return chord && (chord.suffix === '' || chord.suffix === 'm')
		? `${normalizedEnharmonicRoot(chord.root)}${chord.suffix}`
		: null;
}

export function inferredSongKey(value: string): string | null {
	const chord = absoluteChord(value.split('/')[0]);
	return chord ? `${normalizedEnharmonicRoot(chord.root)}${chord.minor ? 'm' : ''}` : null;
}

function relativeChord(value: string, key: string): string | null {
	const numeral = /^([#b♯♭]?)([1-7])(.*)$/.exec(value);
	const roman = /^([#b♯♭]?)(VII|VI|IV|V|III|II|I|vii|vi|iv|v|iii|ii|i)(.*)$/.exec(value);
	const match = numeral ?? roman;
	if (!match || !suffixPattern.test(match[3])) return null;
	const tonic = absoluteChord(key);
	if (!tonic) return null;
	const degree = numeral ? Number(match[2]) - 1 : romanDegrees.indexOf(match[2].toUpperCase());
	if (degree < 0) return null;
	const steps = tonic.minor ? minorSteps : majorSteps;
	const tonicPitch =
		naturalPitches[tonic.root[0]] +
		[...tonic.root.slice(1)].reduce((sum, accidental) => sum + (accidental === '#' ? 1 : -1), 0);
	const alteration =
		match[1] === '#' || match[1] === '♯' ? 1 : match[1] === 'b' || match[1] === '♭' ? -1 : 0;
	const pitch = (tonicPitch + steps[degree] + alteration + 24) % 12;
	const letter = letters[(letters.indexOf(tonic.root[0] as (typeof letters)[number]) + degree) % 7];
	const spellingOffset = ((pitch - naturalPitches[letter] + 18) % 12) - 6;
	const root = `${letter}${spellingOffset < 0 ? 'b'.repeat(-spellingOffset) : '#'.repeat(spellingOffset)}`;
	let suffix = match[3];
	if (roman && match[2] === match[2].toLowerCase() && !minorQualifier.test(suffix))
		suffix = `m${suffix}`;
	suffix = canonicalSuffix(suffix);
	return `${normalizedEnharmonicRoot(root)}${suffix}`;
}

export function canonicalChord(value: string, key: string | null): string | null {
	if (!value || value.startsWith('*') || /^(?:N\.?C\.?|_)$/i.test(value)) return value;
	const slash = value.lastIndexOf('/');
	const bassValue = slash >= 0 ? value.slice(slash + 1) : '';
	if (bassValue && isRelativeChord(bassValue) && !key) return null;
	const bass = bassValue
		? (canonicalSongKey(bassValue) ?? (key ? relativeChord(bassValue, key) : null))
		: null;
	const main = bass ? value.slice(0, slash) : value;
	const absolute = absoluteChord(main);
	if (absolute)
		return `${normalizedEnharmonicRoot(absolute.root)}${absolute.suffix}${bass ? `/${bass.replace(/m$/, '')}` : ''}`;
	const relative = key ? relativeChord(main, key) : null;
	if (relative) return `${relative}${bass ? `/${bass.replace(/m$/, '')}` : ''}`;
	return null;
}

export function isRelativeChord(value: string): boolean {
	return relativeChord(value, 'C') !== null;
}
