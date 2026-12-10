import { describe, expect, it } from 'vitest';
import { availableSongSortFields, isSongSortKey, sortLibrarySongs } from './song-sort.js';
import type { Collection, Song } from './types.js';

const collection: Collection = {
	id: 'concert',
	name: 'Concierto',
	songs: [
		{ songId: 'b', position: 0, song: { id: 'b', title: 'B' } },
		{ songId: 'a', position: 1, song: { id: 'a', title: 'A' } }
	]
};
const songs: Song[] = [
	{
		id: 'a',
		title: 'Árbol',
		content: '{title: Árbol}\n{artist: Zeta}\n{year: 2020}',
		createdAt: '2026-12-04T10:00:00Z',
		updatedAt: '2026-12-04T10:00:00Z',
		importedAt: null,
		tags: [],
		collections: [{ collectionId: collection.id, collection }],
		pinnedTone: null,
		pinnedNotation: null,
		pinnedInstrument: null,
		pinnedChorusMode: null,
		pinnedChordsMode: null,
		pinnedChordsSize: null,
		pinnedChordsRows: null,
		pinnedChordsScrollGlow: null
	},
	{
		id: 'b',
		title: 'Balada',
		content: '{title: Balada}\n{artist: Ana}\n{year: 1999}',
		createdAt: '2026-12-04T10:00:00Z',
		updatedAt: '2026-12-04T10:00:00Z',
		importedAt: null,
		tags: [],
		collections: [{ collectionId: collection.id, collection }],
		pinnedTone: null,
		pinnedNotation: null,
		pinnedInstrument: null,
		pinnedChorusMode: null,
		pinnedChordsMode: null,
		pinnedChordsSize: null,
		pinnedChordsRows: null,
		pinnedChordsScrollGlow: null
	},
	{
		id: 'c',
		title: 'Canción',
		content: '{title: Canción}\n{composer: Bach}',
		createdAt: '2026-12-04T10:00:00Z',
		updatedAt: '2026-12-04T10:00:00Z',
		importedAt: null,
		tags: [],
		collections: [],
		pinnedTone: null,
		pinnedNotation: null,
		pinnedInstrument: null,
		pinnedChorusMode: null,
		pinnedChordsMode: null,
		pinnedChordsSize: null,
		pinnedChordsRows: null,
		pinnedChordsScrollGlow: null
	}
];

describe('song sorting', () => {
	it('offers only fields present in the currently visible songs', () => {
		expect(availableSongSortFields(songs)).toEqual([
			'artist',
			'composer',
			'year',
			'collection',
			'creationDate',
			'modificationDate'
		]);
		expect(availableSongSortFields(songs.slice(0, 2))).toEqual([
			'artist',
			'year',
			'collection',
			'creationDate',
			'modificationDate'
		]);
		expect(availableSongSortFields(songs.slice(2))).toEqual([
			'composer',
			'creationDate',
			'modificationDate'
		]);
		expect(availableSongSortFields([])).toEqual([]);
	});

	it('sorts dates chronologically and leaves songs without an import date last', () => {
		const dated = [
			{
				...songs[0],
				createdAt: '2026-12-05T00:00:00Z',
				updatedAt: '2026-12-06T00:00:00Z',
				importedAt: '2026-12-05T00:00:00Z'
			},
			{
				...songs[1],
				createdAt: '2026-12-04T00:00:00Z',
				updatedAt: '2026-12-04T00:00:00Z',
				importedAt: null
			},
			{
				...songs[2],
				createdAt: '2026-12-06T00:00:00Z',
				updatedAt: '2026-12-05T00:00:00Z',
				importedAt: '2026-12-04T00:00:00Z'
			}
		];
		expect(availableSongSortFields(dated)).toContain('importationDate');
		expect(sortLibrarySongs(dated, 'creationDate', null, 'es').map((song) => song.id)).toEqual([
			'b',
			'a',
			'c'
		]);
		expect(sortLibrarySongs(dated, 'modificationDate', null, 'es').map((song) => song.id)).toEqual([
			'b',
			'c',
			'a'
		]);
		expect(sortLibrarySongs(dated, 'importationDate', null, 'es').map((song) => song.id)).toEqual([
			'c',
			'a',
			'b'
		]);
		expect(
			sortLibrarySongs(dated, 'importationDate', null, 'es', 'desc').map((song) => song.id)
		).toEqual(['a', 'c', 'b']);
	});

	it('sorts titles and metadata, with missing metadata last', () => {
		expect(sortLibrarySongs(songs, 'title', null, 'es').map((song) => song.id)).toEqual([
			'a',
			'b',
			'c'
		]);
		expect(sortLibrarySongs(songs, 'artist', null, 'es').map((song) => song.id)).toEqual([
			'b',
			'a',
			'c'
		]);
		expect(sortLibrarySongs(songs, 'year', null, 'es').map((song) => song.id)).toEqual([
			'b',
			'a',
			'c'
		]);
	});

	it('uses collection positions only when collection order is selected', () => {
		const inCollection = songs.slice(0, 2);
		expect(
			sortLibrarySongs(inCollection, 'collection-order', collection, 'es').map((song) => song.id)
		).toEqual(['b', 'a']);
		expect(
			sortLibrarySongs(inCollection, 'title', collection, 'es').map((song) => song.id)
		).toEqual(['a', 'b']);
	});

	it('reverses title and metadata order while keeping missing values last', () => {
		expect(sortLibrarySongs(songs, 'title', null, 'es', 'desc').map((song) => song.id)).toEqual([
			'c',
			'b',
			'a'
		]);
		expect(sortLibrarySongs(songs, 'artist', null, 'es', 'desc').map((song) => song.id)).toEqual([
			'a',
			'b',
			'c'
		]);
		expect(
			sortLibrarySongs(songs.slice(0, 2), 'collection-order', collection, 'es', 'desc').map(
				(song) => song.id
			)
		).toEqual(['b', 'a']);
	});

	it('accepts only the persisted fields available in the menu', () => {
		expect(isSongSortKey('collection')).toBe(true);
		expect(isSongSortKey('tempo')).toBe(false);
		expect(isSongSortKey('creationDate')).toBe(true);
		expect(isSongSortKey('modificationDate')).toBe(true);
		expect(isSongSortKey('importationDate')).toBe(true);
		expect(isSongSortKey('collection-order')).toBe(false);
		expect(isSongSortKey('unknown')).toBe(false);
	});

	it('uses sorttitle and sortartist while keeping displayed metadata unchanged', () => {
		const withSort = [
			{ ...songs[0], content: `${songs[0].content}\n{sorttitle: Zebra}\n{sortartist: Abel}` },
			{
				...songs[1],
				content: `${songs[1].content}\n{meta: sorttitle Apple}\n{meta: sortartist Zulu}`
			}
		];
		expect(sortLibrarySongs(withSort, 'title', null, 'en').map((song) => song.id)).toEqual([
			'b',
			'a'
		]);
		expect(sortLibrarySongs(withSort, 'artist', null, 'en').map((song) => song.id)).toEqual([
			'a',
			'b'
		]);
	});
});
