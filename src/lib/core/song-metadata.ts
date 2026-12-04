export const metadataKeys = [
	'artist',
	'composer',
	'lyricist',
	'album',
	'year',
	'key',
	'time',
	'tempo',
	'capo',
	'tag'
] as const;
export type MetadataKey = (typeof metadataKeys)[number];
export type SongMetadata = Record<MetadataKey, string[]>;

const metadataSet = new Set<string>(metadataKeys);
const lineDirective = /^[ \t]*\{([a-z_]+)(?:\s*:\s*|\s+)([^}\r\n]*)\}[ \t]*$/i;

function normalized(value: string): string {
	return value.toLocaleLowerCase();
}

export function songMetadata(content: string): SongMetadata {
	const values: SongMetadata = {
		artist: [],
		composer: [],
		lyricist: [],
		album: [],
		year: [],
		key: [],
		time: [],
		tempo: [],
		capo: [],
		tag: []
	};
	for (const line of content.split(/\r?\n/)) {
		const match = lineDirective.exec(line);
		if (!match) continue;
		const key = match[1].toLowerCase();
		if (!metadataSet.has(key)) continue;
		const value = match[2].trim();
		if (!value) continue;
		const list = values[key as MetadataKey];
		if (!list.some((current) => normalized(current) === normalized(value))) list.push(value);
	}
	return values;
}
