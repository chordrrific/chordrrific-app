import Fuse from 'fuse.js';
import {
	metadataKeys,
	songMetadata,
	type MetadataKey,
	type SongMetadata
} from '#lib/core/song-metadata.js';
import { songSearchText } from '#lib/core/song-search-text.js';
import { songSortValues } from '#lib/core/song-sort-values.js';
import { searchWords } from './search-highlight.js';
import type { Collection, Song } from './types.js';

interface SongSearchDocument {
	song: Song;
	title: string[];
	metadata: string[];
	collections: string[];
	lyrics: string[];
}

export function createSongSearch(songs: readonly Song[]): Fuse<SongSearchDocument> {
	return new Fuse(
		songs.map((song) => {
			const content = songSearchText(song.content);
			return {
				song,
				title: searchWords(song.title),
				metadata: [...content.metadata, ...song.tags.map((link) => link.tag.name)].flatMap(
					searchWords
				),
				collections: song.collections.flatMap((link) => searchWords(link.collection.name)),
				lyrics: searchWords(content.lyrics)
			};
		}),
		{
			keys: [
				{ name: 'title', weight: 4 },
				{ name: 'metadata', weight: 2 },
				{ name: 'collections', weight: 2 },
				{ name: 'lyrics', weight: 1 }
			],
			ignoreDiacritics: true,
			ignoreLocation: true,
			threshold: 0.2,
			shouldSort: false
		}
	);
}

export type DateFacetKey = 'creationDate' | 'modificationDate' | 'importationDate';
export type FacetKey = MetadataKey | 'collection' | DateFacetKey;
export type FacetMode = 'include' | 'exclude';
export interface FacetSelection {
	key: FacetKey;
	value?: string;
	mode: FacetMode;
}
export interface FacetValue {
	value: string;
	count: number;
	depth?: number;
	parent?: string;
	label?: string;
}
export interface Facet {
	key: FacetKey;
	count: number;
	values: FacetValue[];
}

export const dateFacetKeys: readonly DateFacetKey[] = [
	'creationDate',
	'modificationDate',
	'importationDate'
];
const facetKeys: readonly FacetKey[] = [
	...metadataKeys.filter((key) => key !== 'tempo'),
	'collection',
	...dateFacetKeys
];
const dateFormatters = new Map<string, Intl.DateTimeFormat>();

function isDateFacet(key: FacetKey): key is DateFacetKey {
	return dateFacetKeys.some((dateKey) => dateKey === key);
}

export function dateValues(value: string | null, seconds: boolean, timeZone: string): string[] {
	if (!value) return [];
	const date = new Date(value);
	if (Number.isNaN(date.getTime())) return [];
	const zone = timeZone === 'local' ? Intl.DateTimeFormat().resolvedOptions().timeZone : timeZone;
	const formatterKey = `${zone}:${seconds}`;
	let formatter = dateFormatters.get(formatterKey);
	if (!formatter) {
		formatter = new Intl.DateTimeFormat('en-GB', {
			timeZone: zone,
			year: 'numeric',
			month: '2-digit',
			day: '2-digit',
			...(seconds
				? { hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' as const }
				: {})
		});
		dateFormatters.set(formatterKey, formatter);
	}
	const parts = Object.fromEntries(
		formatter.formatToParts(date).map((part) => [part.type, part.value])
	);
	const year = parts.year;
	const month = `${year}-${parts.month}`;
	const day = `${month}-${parts.day}`;
	if (!seconds) return [year, month, day];
	return [year, month, day, `${day} ${parts.hour}:${parts.minute}:${parts.second}`];
}

function dateValueParent(value: string): string | undefined {
	if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value)) return value.slice(0, 10);
	if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value.slice(0, 7);
	if (/^\d{4}-\d{2}$/.test(value)) return value.slice(0, 4);
	if (/^\d{4}$/.test(value)) return undefined;
	return undefined;
}

export function songValues(song: Song, key: FacetKey, timeZone = 'UTC'): string[] {
	if (key === 'collection') return song.collections.map((link) => link.collection.name);
	if (key === 'tag') return song.tags.map((link) => link.tag.name);
	if (key === 'creationDate') return dateValues(song.createdAt, false, timeZone);
	if (key === 'modificationDate') return dateValues(song.updatedAt, false, timeZone);
	if (key === 'importationDate') return dateValues(song.importedAt, true, timeZone);
	return songMetadata(song.content)[key];
}

export function libraryFacets(songs: readonly Song[], timeZone = 'UTC'): Facet[] {
	const documents = songs.map((song) => ({ song, metadata: songMetadata(song.content) }));
	return facetKeys.flatMap((key) => {
		const counts = new Map<string, FacetValue>();
		const artistSort = new Map<string, string>();
		let count = 0;
		for (const { song, metadata } of documents) {
			if (key === 'artist') {
				const sortNames = songSortValues(song.content).sortartist;
				metadata.artist.forEach((artist, index) => {
					const normalized = artist.toLocaleLowerCase();
					if (!artistSort.has(normalized)) artistSort.set(normalized, sortNames[index] ?? artist);
				});
			}
			const values =
				key === 'collection'
					? song.collections.map((link) => link.collection.name)
					: key === 'tag'
						? song.tags.map((link) => link.tag.name)
						: isDateFacet(key)
							? songValues(song, key, timeZone)
							: metadata[key];
			if (values.length) count += 1;
			for (const value of new Set(values)) {
				const normalized = value.toLocaleLowerCase();
				const found = counts.get(normalized);
				if (found) found.count += 1;
				else counts.set(normalized, { value, count: 1 });
			}
		}
		if (count === 0) return [];
		const values = [...counts.values()].sort((a, b) =>
			(artistSort.get(a.value.toLocaleLowerCase()) ?? a.value).localeCompare(
				artistSort.get(b.value.toLocaleLowerCase()) ?? b.value
			)
		);
		if (isDateFacet(key)) {
			for (const entry of values) {
				entry.parent = dateValueParent(entry.value);
				entry.depth = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(entry.value)
					? 3
					: /^\d{4}-\d{2}-\d{2}$/.test(entry.value)
						? 2
						: /^\d{4}-\d{2}$/.test(entry.value)
							? 1
							: /^\d{4}$/.test(entry.value)
								? 0
								: 0;
				if (key === 'importationDate' && entry.depth === 3) entry.label = entry.value.slice(11);
			}
		}
		return [{ key, count, values }];
	});
}

export function contextualLibraryFacets(
	visibleSongs: readonly Song[],
	active: readonly FacetSelection[],
	timeZone = 'UTC'
): Facet[] {
	const facets = new Map(libraryFacets(visibleSongs, timeZone).map((facet) => [facet.key, facet]));
	for (const selection of active) {
		let facet = facets.get(selection.key);
		if (!facet) {
			facet = { key: selection.key, count: 0, values: [] };
			facets.set(selection.key, facet);
		}
		if (
			selection.value !== undefined &&
			!facet.values.some(
				(entry) => entry.value.toLocaleLowerCase() === selection.value?.toLocaleLowerCase()
			)
		) {
			facet.values.push({ value: selection.value, count: 0 });
			if (selection.key !== 'artist') facet.values.sort((a, b) => a.value.localeCompare(b.value));
		}
	}
	return facetKeys.flatMap((key) => {
		const facet = facets.get(key);
		return facet ? [facet] : [];
	});
}

export function retainAvailableFacets(
	active: readonly FacetSelection[],
	available: readonly Facet[]
): FacetSelection[] {
	const byKey = new Map(available.map((facet) => [facet.key, facet]));
	return active.filter((selection) => {
		const facet = byKey.get(selection.key);
		if (!facet) return false;
		if (selection.value === undefined) return true;
		return facet.values.some(
			(entry) => entry.value.toLocaleLowerCase() === selection.value?.toLocaleLowerCase()
		);
	});
}

export function cycleFacet(
	active: readonly FacetSelection[],
	key: FacetKey,
	value: string | undefined,
	additive: boolean
): FacetSelection[] {
	const index = active.findIndex(
		(item) =>
			item.key === key &&
			(item.value === undefined || value === undefined
				? item.value === value
				: item.value.toLocaleLowerCase() === value.toLocaleLowerCase())
	);
	const current = index < 0 ? undefined : active[index];
	const nextMode =
		current?.mode === 'include' ? 'exclude' : current?.mode === 'exclude' ? null : 'include';
	const base = additive || current ? active.filter((_, itemIndex) => itemIndex !== index) : [];
	return nextMode ? [...base, { key, value, mode: nextMode }] : [...base];
}

export function selectFacet(key: FacetKey, value: string | undefined): FacetSelection[] {
	return [{ key, value, mode: 'include' }];
}

export function soleDisplayFilter(
	active: readonly FacetSelection[],
	search: string
): FacetSelection | null {
	return active.length === 1 && !search.trim() ? active[0] : null;
}

export function soleCollectionFilter(
	active: readonly FacetSelection[],
	search: string,
	collections: readonly Collection[]
): Collection | null {
	const filter = soleDisplayFilter(active, search);
	if (!filter || filter.key !== 'collection' || filter.mode !== 'include' || !filter.value)
		return null;
	return (
		collections.find(
			(collection) => collection.name.toLocaleLowerCase() === filter.value?.toLocaleLowerCase()
		) ?? null
	);
}

export function visibleLibrarySongs(
	songs: readonly Song[],
	active: readonly FacetSelection[],
	search: string,
	collections: readonly Collection[],
	searchIndex = createSongSearch(songs),
	timeZone = 'UTC'
): Song[] {
	const term = search.trim();
	const words = searchWords(term);
	const matchingIds = term
		? (words.reduce<Set<string> | null>((ids, word) => {
				const matches = new Set(searchIndex.search(word).map(({ item }) => item.song.id));
				return ids === null ? matches : new Set([...ids].filter((id) => matches.has(id)));
			}, null) ?? new Set<string>())
		: null;
	const result = songs.filter(
		(song) =>
			(!matchingIds || matchingIds.has(song.id)) &&
			active.every((item) => {
				const values = songValues(song, item.key, timeZone);
				const matches =
					item.value === undefined
						? values.length > 0
						: values.some((value) => value.toLocaleLowerCase() === item.value?.toLocaleLowerCase());
				return item.mode === 'include' ? matches : !matches;
			})
	);
	const collectionFilter = active.find(
		(item) => item.key === 'collection' && item.value && item.mode === 'include'
	);
	const collection = collections.find((item) => item.name === collectionFilter?.value);
	const positions = new Map(collection?.songs.map((entry) => [entry.songId, entry.position]));
	return result.sort((a, b) => {
		if (collection) {
			const positionA = positions.get(a.id) ?? Number.MAX_SAFE_INTEGER;
			const positionB = positions.get(b.id) ?? Number.MAX_SAFE_INTEGER;
			if (positionA !== positionB) return positionA - positionB;
		}
		return (songSortValues(a.content).sorttitle ?? a.title).localeCompare(
			songSortValues(b.content).sorttitle ?? b.title
		);
	});
}

export function displayAuthor(metadata: SongMetadata): string | undefined {
	return displayAuthorFacet(metadata)?.value;
}

export function displayAuthorFacet(
	metadata: SongMetadata
): { key: 'artist' | 'composer' | 'lyricist'; value: string } | null {
	for (const key of ['artist', 'composer', 'lyricist'] as const) {
		const value = metadata[key][0];
		if (value) return { key, value };
	}
	return null;
}
