import { canonicalSongKey } from './chord-notation.js';

const letters = ['C', 'D', 'E', 'F', 'G', 'A', 'B'] as const;
const naturalPitches = [0, 2, 4, 5, 7, 9, 11] as const;
const sharpNames = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;
const flatNames = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'] as const;
const majorSteps = [0, 2, 4, 5, 7, 9, 11] as const;
const naturalMinorSteps = [0, 2, 3, 5, 7, 8, 10] as const;
const harmonicMinorSteps = [0, 2, 3, 5, 7, 8, 11] as const;
const majorQualities = ['', 'm', 'm', '', '', 'm', 'dim'] as const;
const naturalMinorQualities = ['m', 'dim', '', 'm', 'm', '', ''] as const;
const harmonicMinorQualities = ['m', 'dim', 'aug', 'm', '', '', 'dim'] as const;

function modulo(value: number): number {
	return ((value % 12) + 12) % 12;
}

function field(root: string, steps: readonly number[], qualities: readonly string[]): string[] {
	const match = /^([A-G])([#b]?)$/.exec(root);
	if (!match) return [];
	const rootIndex = letters.indexOf(match[1] as (typeof letters)[number]);
	const rootPitch = naturalPitches[rootIndex] + (match[2] === '#' ? 1 : match[2] === 'b' ? -1 : 0);
	return steps.map((step, degree) => {
		const pitch = modulo(rootPitch + step);
		const letterIndex = (rootIndex + degree) % letters.length;
		const offset = modulo(pitch - naturalPitches[letterIndex] + 6) - 6;
		const writtenRoot =
			Math.abs(offset) <= 1
				? `${letters[letterIndex]}${offset === 1 ? '#' : offset === -1 ? 'b' : ''}`
				: (match[2] === 'b' ? flatNames : sharpNames)[pitch];
		const canonicalRoot = canonicalSongKey(writtenRoot) ?? writtenRoot;
		return `${canonicalRoot}${qualities[degree]}`;
	});
}

export function chordHarmonicField(key: string): string[] {
	const canonical = canonicalSongKey(key);
	if (!canonical) return [];
	const minor = canonical.endsWith('m');
	const root = minor ? canonical.slice(0, -1) : canonical;
	if (!minor) return field(root, majorSteps, majorQualities);
	return [
		...field(root, naturalMinorSteps, naturalMinorQualities),
		...field(root, harmonicMinorSteps, harmonicMinorQualities)
	];
}
