import { metadataKeys, songMetadata, type MetadataKey } from '#lib/core/song-metadata.js';
import { songSortValues } from '#lib/core/song-sort-values.js';
import { libraryFacets } from './library.js';
import type { Collection, Song } from './types.js';

export const songSortFields = [...metadataKeys, 'collection'] as const;
export type SongSortKey = 'title' | MetadataKey | 'collection';
export type SongSortMode = SongSortKey | 'collection-order';
export type SongSortDirection = 'asc' | 'desc';

export function isSongSortKey(value: string | null): value is SongSortKey {
	return value === 'title' || songSortFields.some((field) => field === value);
}

export function availableSongSortFields(songs: readonly Song[]): (typeof songSortFields)[number][] {
	const present = new Set(libraryFacets(songs).map((facet) => facet.key));
	return songSortFields.filter((field) => present.has(field));
}

export function sortLibrarySongs(
	songs: readonly Song[],
	mode: SongSortMode,
	collection: Collection | null,
	locale: string,
	direction: SongSortDirection = 'asc'
): Song[] {
	const collator = new Intl.Collator(locale, { sensitivity: 'base', numeric: true });
	const multiplier = mode !== 'collection-order' && direction === 'desc' ? -1 : 1;
	const positions = new Map(collection?.songs.map((entry) => [entry.songId, entry.position]));
	const decorated = songs.map((song) => {
		const sorting = songSortValues(song.content);
		const values =
			mode === 'title' || mode === 'collection-order'
				? []
				: mode === 'collection'
					? song.collections.map((entry) => entry.collection.name)
					: mode === 'tag'
						? song.tags.map((entry) => entry.tag.name)
						: mode === 'artist'
							? songMetadata(song.content).artist.map(
									(artist, index) => sorting.sortartist[index] ?? artist
								)
							: songMetadata(song.content)[mode];
		return {
			song,
			value: values.sort(collator.compare)[0] ?? null,
			title: sorting.sorttitle ?? song.title
		};
	});
	decorated.sort((a, b) => {
		if (mode === 'collection-order' && collection) {
			const positionA = positions.get(a.song.id) ?? Number.MAX_SAFE_INTEGER;
			const positionB = positions.get(b.song.id) ?? Number.MAX_SAFE_INTEGER;
			if (positionA !== positionB) return positionA - positionB;
		} else if (mode !== 'title' && mode !== 'collection-order') {
			if (a.value === null && b.value !== null) return 1;
			if (a.value !== null && b.value === null) return -1;
			if (a.value !== null && b.value !== null) {
				const byValue = collator.compare(a.value, b.value);
				if (byValue !== 0) return byValue * multiplier;
			}
		}
		return (
			collator.compare(a.title, b.title) * multiplier ||
			collator.compare(a.song.title, b.song.title) * multiplier ||
			a.song.id.localeCompare(b.song.id)
		);
	});
	return decorated.map(({ song }) => song);
}
