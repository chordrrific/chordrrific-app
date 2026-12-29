import { cleanText, ValidationError } from './validation.js';

export interface SharedCollection {
	name: string;
	/** One-based position in the source collection. */
	order: number;
}

export interface SharedSong {
	content: string;
	collections: readonly SharedCollection[];
}

const collectionStart = /^\s*\{x_chordrrific_collection\b/i;
const collectionDirective =
	/^\s*\{x_chordrrific_collection\s+name=("(?:\\.|[^"\\])*")\s+order="(\d+)"\s*\}\s*$/i;
const songSeparator = /^\s*\{(?:new_song|ns)(?:\s*:\s*[^{}]*|\s+[^{}]*)?\}\s*$/i;

export function cleanSharedCollection(value: SharedCollection): SharedCollection {
	const name = cleanText(value.name, 'Collection name', 100);
	if (!Number.isSafeInteger(value.order) || value.order < 1) {
		throw new ValidationError('Collection order must be a positive integer');
	}
	return { name, order: value.order };
}

export function exportChordPro(songs: readonly SharedSong[], includeCollections = true): string {
	if (!songs.length) throw new ValidationError('At least one song is required');
	return songs
		.map((song) => {
			const metadata = includeCollections
				? song.collections
						.map(cleanSharedCollection)
						.sort((a, b) => a.name.localeCompare(b.name))
						.map(
							({ name, order }) =>
								`{x_chordrrific_collection name=${JSON.stringify(name)} order="${order}"}`
						)
				: [];
			const content = song.content.replace(/\r\n/g, '\n').replace(/\n+$/, '');
			return [...metadata, content].join('\n');
		})
		.join('\n\n{new_song}\n\n');
}

export function splitImportedChordPro(source: string): SharedSong[] {
	const groups: string[][] = [[]];
	for (const line of source.replace(/\r\n/g, '\n').split('\n')) {
		if (songSeparator.test(line)) groups.push([]);
		else groups.at(-1)!.push(line);
	}
	return groups.flatMap((group) => {
		if (!group.join('').trim()) return [];
		const collections: SharedCollection[] = [];
		const contentLines: string[] = [];
		for (const line of group) {
			if (!collectionStart.test(line)) {
				contentLines.push(line);
				continue;
			}
			const match = collectionDirective.exec(line);
			if (!match) throw new ValidationError('Invalid x_chordrrific_collection directive');
			let name: unknown;
			try {
				name = JSON.parse(match[1]);
			} catch {
				throw new ValidationError('Invalid collection name');
			}
			const cleaned = cleanSharedCollection({ name: name as string, order: Number(match[2]) });
			if (collections.some((item) => item.name === cleaned.name)) {
				throw new ValidationError(`Duplicate collection directive: ${cleaned.name}`);
			}
			collections.push(cleaned);
		}
		const content = contentLines.join('\n').replace(/^\n+|\n+$/g, '');
		if (!content.trim()) throw new ValidationError('A song has no ChordPro content');
		return [{ content, collections }];
	});
}
