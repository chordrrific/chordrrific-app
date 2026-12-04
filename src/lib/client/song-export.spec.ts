import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Collection, Song } from './types.js';
import { buildChordProExport, deliverChordProExport } from './song-export.js';

const collection: Collection = {
	id: 'set',
	name: 'Prueba',
	songs: [
		{ songId: 'second', position: 0, song: { id: 'second', title: 'Dos' } },
		{ songId: 'first', position: 7, song: { id: 'first', title: 'Uno' } }
	]
};
const songs: Song[] = [
	{
		id: 'first',
		title: 'Uno/Primero',
		content: '{title: Uno/Primero}\n[C]Uno',
		createdAt: '2026-12-04T10:00:00Z',
		updatedAt: '2026-12-04T10:01:00Z',
		importedAt: null,
		collections: [{ collectionId: 'set', collection }],
		tags: [],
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
		id: 'second',
		title: 'Dos',
		content: '{title: Dos}\n[G]Dos',
		createdAt: '2026-12-05T10:00:00Z',
		updatedAt: '2026-12-05T10:01:00Z',
		importedAt: null,
		collections: [{ collectionId: 'set', collection }],
		tags: [],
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

describe('song export', () => {
	afterEach(() => vi.unstubAllGlobals());

	it('uses collection order rather than the current song list order', () => {
		expect(
			buildChordProExport(songs, [collection], { includeCollections: true, includeTags: true })
		).toEqual({
			fileName: 'Chordrrific-2-songs.chordpro',
			content:
				'{x_chordrrific_collection name="Prueba" order="8"}\n' +
				'{title: Uno/Primero}\n{meta creation_date 2026-12-04T10:00:00Z}\n{meta modification_date 2026-12-04T10:01:00Z}\n[C]Uno\n\n{new_song}\n\n' +
				'{x_chordrrific_collection name="Prueba" order="1"}\n' +
				'{title: Dos}\n{meta creation_date 2026-12-05T10:00:00Z}\n{meta modification_date 2026-12-05T10:01:00Z}\n[G]Dos'
		});
	});

	it('can omit collection metadata without changing the saved songs', () => {
		expect(
			buildChordProExport([songs[0]], [], { includeCollections: false, includeTags: true })
		).toEqual({
			fileName: 'Uno Primero.chordpro',
			content:
				'{title: Uno/Primero}\n{meta creation_date 2026-12-04T10:00:00Z}\n{meta modification_date 2026-12-04T10:01:00Z}\n[C]Uno'
		});
		expect(songs[0].content).toContain('{title: Uno/Primero}');
	});

	it('does not silently export an unknown collection position', () => {
		expect(() =>
			buildChordProExport([songs[0]], [], { includeCollections: true, includeTags: true })
		).toThrow('Collection order');
	});

	it('omits tag directives only from the exported copy when requested', () => {
		const song: Song = {
			...songs[0],
			content: '{title: Uno/Primero}\n{artist: Ejemplo}\n[C]Uno',
			tags: [{ tagId: 'navidad', tag: { id: 'navidad', name: 'Navidad' } }]
		};
		const options = { includeCollections: false, includeTags: true };
		expect(buildChordProExport([song], [], options).content).toContain('{tag: Navidad}');
		expect(
			buildChordProExport([song], [], { ...options, includeTags: false }).content
		).not.toContain('{tag: Navidad}');
		expect(song.content).not.toContain('{tag: Navidad}');
	});

	it('opens the native file share on a touch device', async () => {
		const share = vi.fn().mockResolvedValue(undefined);
		vi.stubGlobal('window', { matchMedia: () => ({ matches: true }) });
		vi.stubGlobal('navigator', { canShare: () => true, share });
		await deliverChordProExport({ fileName: 'song.chordpro', content: '{title: Song}' });
		expect(share).toHaveBeenCalledOnce();
		const request = share.mock.calls[0][0] as { files: File[] };
		expect(request.files[0].name).toBe('song.chordpro');
		expect(await request.files[0].text()).toBe('{title: Song}');
	});

	it('opens the native save picker on a desktop', async () => {
		const write = vi.fn().mockResolvedValue(undefined);
		const close = vi.fn().mockResolvedValue(undefined);
		const showSaveFilePicker = vi
			.fn()
			.mockResolvedValue({ createWritable: async () => ({ write, close }) });
		vi.stubGlobal('window', {
			matchMedia: () => ({ matches: false }),
			showSaveFilePicker
		});
		vi.stubGlobal('navigator', {});
		await deliverChordProExport({ fileName: 'song.chordpro', content: '{title: Song}' });
		expect(showSaveFilePicker).toHaveBeenCalledWith(
			expect.objectContaining({ suggestedName: 'song.chordpro' })
		);
		expect(await (write.mock.calls[0][0] as File).text()).toBe('{title: Song}');
		expect(close).toHaveBeenCalledOnce();
	});

	it('downloads the file when the browser has no native save picker', async () => {
		const click = vi.fn();
		const remove = vi.fn();
		const append = vi.fn();
		const link = { href: '', download: '', click, remove };
		const revokeObjectURL = vi.fn();
		vi.stubGlobal('window', {
			matchMedia: () => ({ matches: false }),
			setTimeout: (callback: () => void) => callback()
		});
		vi.stubGlobal('navigator', {});
		vi.stubGlobal('document', { createElement: () => link, body: { append } });
		vi.stubGlobal('URL', {
			createObjectURL: () => 'blob:song',
			revokeObjectURL
		});
		await deliverChordProExport({ fileName: 'song.chordpro', content: '{title: Song}' });
		expect(link).toMatchObject({ href: 'blob:song', download: 'song.chordpro' });
		expect(append).toHaveBeenCalledWith(link);
		expect(click).toHaveBeenCalledOnce();
		expect(remove).toHaveBeenCalledOnce();
		expect(revokeObjectURL).toHaveBeenCalledWith('blob:song');
	});
});
