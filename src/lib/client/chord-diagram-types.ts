export interface ChordBarre {
	fret: number;
	fromString: number;
	toString: number;
}

export interface FrettedChordShape {
	kind: 'fretted';
	/** Strings run from the lowest pitched string to the highest pitched string. */
	frets: readonly (number | null)[];
	/** Absolute fret number shown at the top of the grid. */
	baseFret: number;
	fingers?: readonly (number | null)[];
	barres?: readonly ChordBarre[];
}

export interface PianoChordShape {
	kind: 'piano';
	/** Semitone positions from C4, allowing different inversions to remain distinct. */
	notes: readonly number[];
	bassPitchClass: number | null;
}

export type ChordDiagramShape = FrettedChordShape | PianoChordShape;
