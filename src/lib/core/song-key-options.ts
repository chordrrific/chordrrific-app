/** Stored values shared by the assisted editor and ChordPro completion. */
export const songKeyRoots = [
	'C',
	'C#',
	'Db',
	'D',
	'D#',
	'Eb',
	'E',
	'F',
	'F#',
	'Gb',
	'G',
	'G#',
	'Ab',
	'A',
	'A#',
	'Bb',
	'B'
] as const;

export const songKeyValues: readonly string[] = songKeyRoots.flatMap((root) => [root, `${root}m`]);
