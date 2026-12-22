import type { Chord, ChordDefinition } from 'chordsheetjs';
import type {
	ChordDiagramShape,
	FrettedChordShape,
	PianoChordShape
} from './chord-diagram-types.js';
import { parseSongKey } from './viewer-music.js';
import type { ViewerInstrument } from '#lib/core/viewer-preferences.js';

export type ChordDiagramInstrument = ViewerInstrument;

interface DatabasePosition {
	frets: number[];
	fingers?: number[];
	baseFret: number;
	barres?: number[];
	midi?: number[];
}

interface DatabaseChord {
	suffix: string;
	positions: DatabasePosition[];
}

interface ChordDatabase {
	keys: string[];
	chords: Record<string, DatabaseChord[]>;
}

interface PianoPosition {
	frets: string[];
}

interface PianoChord {
	suffix: string;
	positions: PianoPosition[];
}

interface PianoDatabase {
	keys: string[];
	chords: Record<string, PianoChord[]>;
}

const databases: Partial<Record<Exclude<ChordDiagramInstrument, 'piano'>, Promise<ChordDatabase>>> =
	{};
let pianoDatabase: Promise<PianoDatabase> | null = null;

function loadDatabase(instrument: 'guitar' | 'ukulele'): Promise<ChordDatabase> {
	const cached = databases[instrument];
	if (cached) return cached;
	const loading = (
		instrument === 'guitar'
			? import('@tombatossals/chords-db/lib/guitar.json')
			: import('@tombatossals/chords-db/lib/ukulele.json')
	).then((module) => module.default as ChordDatabase);
	databases[instrument] = loading;
	return loading;
}

function loadPianoDatabase(): Promise<PianoDatabase> {
	pianoDatabase ??= import('./data/piano-chords.json').then(
		(module) => module.default as PianoDatabase
	);
	return pianoDatabase;
}

function absoluteFret(value: number, baseFret: number): number | null {
	if (!Number.isInteger(value)) return null;
	if (value < 0) return null;
	return value === 0 ? 0 : baseFret + value - 1;
}

function shapeFromPosition(position: DatabasePosition): FrettedChordShape {
	const baseFret = Math.max(1, position.baseFret);
	const frets = position.frets.map((fret) => absoluteFret(fret, baseFret));
	const barres = (position.barres ?? []).flatMap((relativeFret) => {
		const strings = position.frets.flatMap((fret, index) => (fret === relativeFret ? [index] : []));
		return strings.length > 1
			? [{ fret: baseFret + relativeFret - 1, fromString: strings[0], toString: strings.at(-1)! }]
			: [];
	});
	return { kind: 'fretted', baseFret, frets, fingers: position.fingers, barres };
}

function shapeFromDefinition(definition: ChordDefinition): FrettedChordShape {
	const baseFret = Math.max(1, definition.baseFret);
	return {
		kind: 'fretted',
		baseFret,
		frets: definition.frets.map((fret) => absoluteFret(Number(fret), baseFret)),
		fingers: definition.fingers
	};
}

function chordSuffix(chord: Chord): string {
	return chord.suffix === 'm' ? 'minor' : chord.suffix || 'major';
}

function matchingRoot(keys: string[], pitchClass: number): string | undefined {
	return keys.find(
		(key) =>
			parseSongKey(key.replace(/sharp$/i, '#').replace(/flat$/i, 'b'))?.pitchClass === pitchClass
	);
}

function chordMatchesSuffix(
	databaseSuffix: string,
	quality: string,
	bassPitchClass: number | null
): boolean {
	if (bassPitchClass === null) return databaseSuffix === quality;
	const match = /^(.*)\/([A-G][#b]?)$/.exec(databaseSuffix);
	if (!match) return false;
	const expectedQuality = quality === 'major' ? '' : quality === 'minor' ? 'm' : quality;
	return match[1] === expectedQuality && parseSongKey(match[2])?.pitchClass === bassPitchClass;
}

function uniqueShapes(shapes: ChordDiagramShape[]): ChordDiagramShape[] {
	const seen = new Set<string>();
	return shapes.filter((shape) => {
		const key = JSON.stringify(shape);
		if (seen.has(key)) return false;
		seen.add(key);
		return true;
	});
}

function pianoShapes(
	entry: PianoChord | undefined,
	bassPitchClass: number | null
): PianoChordShape[] {
	return (entry?.positions ?? []).flatMap((position) => {
		const pitchClasses = position.frets
			.map((note) => parseSongKey(note)?.pitchClass)
			.filter((value): value is number => value !== undefined);
		const notes: number[] = [];
		for (const pitchClass of pitchClasses) {
			let note = pitchClass;
			while (notes.length > 0 && note <= notes[notes.length - 1]) note += 12;
			notes.push(note);
		}
		return pitchClasses.length ? [{ kind: 'piano' as const, notes, bassPitchClass }] : [];
	});
}

function pianoDefinitions(
	content: string,
	symbol: string,
	rootPitchClass: number,
	bassPitchClass: number | null
): PianoChordShape[] {
	const shapes: PianoChordShape[] = [];
	for (const line of content.split(/\r?\n/)) {
		const match = /^\s*\{define:\s*(\S+)\s+keys\s+([\d\s]+)\s*\}\s*$/.exec(line);
		if (!match || match[1] !== symbol) continue;
		const intervals = match[2].trim().split(/\s+/).map(Number);
		if (intervals.length === 0 || intervals.some((value) => !Number.isSafeInteger(value))) continue;
		shapes.push({
			kind: 'piano',
			notes: intervals.map((value) => rootPitchClass + value),
			bassPitchClass
		});
	}
	return shapes;
}

export async function chordDiagramShapes(
	library: typeof import('chordsheetjs'),
	content: string,
	symbol: string,
	instrument: ChordDiagramInstrument
): Promise<ChordDiagramShape[]> {
	const chord = library.Chord.parse(symbol);
	if (!chord?.root) return [];
	const rootPitchClass = parseSongKey(chord.root.toString())?.pitchClass;
	if (rootPitchClass === undefined) return [];
	const bassPitchClass = chord.bass
		? (parseSongKey(chord.bass.toString())?.pitchClass ?? null)
		: null;
	const quality = chordSuffix(chord);
	if (instrument === 'piano') {
		const database = await loadPianoDatabase();
		const root = matchingRoot(Object.keys(database.chords), rootPitchClass);
		if (!root) return [];
		const pianoSuffix = quality === 'minor' ? 'm' : quality;
		const entry = database.chords[root]?.find((item) => item.suffix === pianoSuffix);
		return uniqueShapes([
			...pianoDefinitions(content, symbol, rootPitchClass, bassPitchClass),
			...pianoShapes(entry, bassPitchClass)
		]);
	}
	const database = await loadDatabase(instrument);
	const root = matchingRoot(Object.keys(database.chords), rootPitchClass);
	if (!root) return [];
	const stored = database.chords[root]?.find((entry) =>
		chordMatchesSuffix(entry.suffix, quality, bassPitchClass)
	);
	const count = instrument === 'guitar' ? 6 : 4;
	let custom: FrettedChordShape[] = [];
	try {
		const parsed = new library.ChordProParser().parse(content);
		custom = parsed.lines.flatMap((line) =>
			line.items.flatMap((item) => {
				if (!(item instanceof library.Tag)) return [];
				const definition = item.chordDefinition;
				return definition?.name === symbol && definition.frets.length === count
					? [shapeFromDefinition(definition)]
					: [];
			})
		);
	} catch {
		// The preview reports malformed ChordPro; the diagram can still use bundled shapes.
	}
	const positions = [...(stored?.positions ?? [])];
	if (bassPitchClass !== null && positions.length === 0) {
		const plain = database.chords[root]?.find((entry) => entry.suffix === quality);
		positions.push(
			...(plain?.positions.filter((position) => {
				const midi = position.midi;
				return midi?.length ? Math.min(...midi) % 12 === bassPitchClass : false;
			}) ?? [])
		);
	}
	return uniqueShapes([...custom, ...positions.map(shapeFromPosition)]);
}
