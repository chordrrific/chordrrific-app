import * as library from 'chordsheetjs';
import { describe, expect, it, vi } from 'vitest';
import { importChordProFiles, prepareChordProFile, prepareSongFile } from './song-import.js';

describe('ChordPro import', () => {
	it('uses the ChordPro title and preserves the original text', async () => {
		const content = '{title: 25 de Diciembre}\n[Am]Venticinco de Diciembre';
		const file = new File([content], 'another-name.cho');
		expect(await prepareChordProFile(file, library)).toEqual([
			{
				title: '25 de Diciembre',
				content,
				collections: []
			}
		]);
		expect(await file.text()).toBe(content);
	});

	it('adds the filename as a title directive when the imported file has none', async () => {
		const untitled = new File(['[C]Hola'], 'mi.canción.CHORDPRO');
		const blankTitle = new File(['{title:   }\n[C]Hola'], 'villancico.cho');
		const metaOnly = new File(['{meta: title Different}\n[C]Hola'], 'filename.pro');
		expect(await prepareChordProFile(untitled, library)).toEqual([
			{
				title: 'mi.canción',
				content: '{title: mi.canción}\n[C]Hola',
				collections: []
			}
		]);
		expect(await prepareChordProFile(blankTitle, library)).toEqual([
			{
				title: 'villancico',
				content: '{title: villancico}\n{title:   }\n[C]Hola',
				collections: []
			}
		]);
		expect(await prepareChordProFile(metaOnly, library)).toEqual([
			{
				title: 'filename',
				content: '{title: filename}\n{meta: title Different}\n[C]Hola',
				collections: []
			}
		]);
		expect(await untitled.text()).toBe('[C]Hola');
	});

	it('continues after invalid files and reports a batch API failure', async () => {
		const files = [
			new File(['{t: Primero}\n[C]Uno'], 'one.cho'),
			new File(['{title'], 'broken.crd'),
			new File(['[C]Wrong extension'], 'wrong.pdf'),
			new File(['[D]Dos'], 'second.chopro'),
			new File(['[E]Tres'], 'server-fails.pro')
		];
		const saveSongs = vi.fn(async (songs: { title: string; content: string }[]) => {
			return songs.map((song) => ({ id: song.title, title: song.title }));
		});
		const results = await importChordProFiles(files, saveSongs, async () => library);

		expect(results.map((result) => result.status)).toEqual([
			'imported',
			'failed',
			'failed',
			'imported',
			'imported'
		]);
		expect(results[0]).toEqual({
			status: 'imported',
			fileName: 'one.cho',
			titles: ['Primero'],
			songIds: ['Primero']
		});
		expect(results[1]).toMatchObject({ status: 'failed', fileName: 'broken.crd' });
		expect(results[2]).toEqual({
			status: 'failed',
			fileName: 'wrong.pdf',
			error: 'Unsupported ChordPro file extension'
		});
		expect(results[4]).toEqual({
			status: 'imported',
			fileName: 'server-fails.pro',
			titles: ['server-fails'],
			songIds: ['server-fails']
		});
		expect(saveSongs).toHaveBeenCalledTimes(1);
		expect(saveSongs).toHaveBeenCalledWith([
			{ title: 'Primero', content: '{t: Primero}\n[C]Uno', collections: [] },
			{ title: 'second', content: '{title: second}\n[D]Dos', collections: [] },
			{
				title: 'server-fails',
				content: '{title: server-fails}\n[E]Tres',
				collections: []
			}
		]);
		expect(await files[0].text()).toBe('{t: Primero}\n[C]Uno');
		const failedBatch = await importChordProFiles(
			files,
			async () => {
				throw new Error('Database unavailable');
			},
			async () => library
		);
		expect(failedBatch.map((result) => result.status)).toEqual(Array(5).fill('failed'));
		expect(failedBatch[0]).toMatchObject({ error: 'Database unavailable' });
	});

	it('reports empty files and a library load failure', async () => {
		const empty = new File([''], 'empty.cho');
		const saveSongs = vi.fn(async () => [{ id: 'unused', title: 'unused' }]);
		const [emptyResult] = await importChordProFiles([empty], saveSongs, async () => library);
		expect(emptyResult).toEqual({
			status: 'failed',
			fileName: 'empty.cho',
			error: 'The file is empty'
		});
		expect(saveSongs).not.toHaveBeenCalled();

		const [loadFailure] = await importChordProFiles([empty], saveSongs, async () => {
			throw new Error('Parser unavailable');
		});
		expect(loadFailure).toMatchObject({ status: 'failed', error: 'Parser unavailable' });
	});

	it('imports multiple songs from one file and strips collection directives', async () => {
		const source =
			'{title: Primero}\n' +
			'{x_chordrrific_collection name="Prueba" order="8"}\n[C]Uno\n\n' +
			'{new_song}\n\n' +
			'{x_chordrrific_collection name="Prueba" order="1"}\n[D]Dos';
		const file = new File([source], 'canciones.cho');
		const prepared = await prepareChordProFile(file, library);
		expect(prepared).toEqual([
			{
				title: 'Primero',
				content: '{title: Primero}\n[C]Uno',
				collections: [{ name: 'Prueba', order: 8 }]
			},
			{
				title: 'canciones (2)',
				content: '{title: canciones (2)}\n[D]Dos',
				collections: [{ name: 'Prueba', order: 1 }]
			}
		]);
		const saveSongs = vi.fn(async (songs: typeof prepared) =>
			songs.map((song, index) => ({ id: String(index), title: song.title }))
		);
		expect(await importChordProFiles([file], saveSongs, async () => library)).toEqual([
			{
				status: 'imported',
				fileName: 'canciones.cho',
				titles: ['Primero', 'canciones (2)'],
				songIds: ['0', '1']
			}
		]);
		expect(await file.text()).toBe(source);
	});

	it('tries the next provider after a conversion or ChordPro validation failure', async () => {
		const pdf = new File(['PDF data'], 'sample.PDF', { type: 'application/pdf' });
		const providers = ['one', 'two', 'three'].map((id) => ({
			id,
			name: id,
			outputFormat: 'chordpro' as const,
			formats: [{ id: 'pdf', extensions: ['.pdf'], mediaTypes: ['application/pdf'] }]
		}));
		const convert = vi.fn(async (id: string) => {
			if (id === 'one') throw new Error('Unavailable');
			if (id === 'two') return '{title';
			return '[C]Converted';
		});
		expect(await prepareSongFile(pdf, library, providers, convert)).toEqual([
			{ title: 'sample', content: '{title: sample}\n[C]Converted', collections: [] }
		]);
		expect(convert.mock.calls.map(([id]) => id)).toEqual(['one', 'two', 'three']);
		expect(await pdf.text()).toBe('PDF data');
	});

	it('imports several songs from one provider conversion', async () => {
		const pdf = new File(['PDF data'], 'songbook.PDF', { type: 'application/pdf' });
		const providers = ['pdf'].map((id) => ({
			id,
			name: id,
			outputFormat: 'chordpro' as const,
			formats: [{ id: 'pdf', extensions: ['.pdf'], mediaTypes: ['application/pdf'] }]
		}));
		const convert = vi.fn(
			async () =>
				'{title: Primera}\n' +
				'{x_chordrrific_collection name="Prueba" order="8"}\n[C]Uno\n\n' +
				'{new_song: Coro}\n\n' +
				'{title: Segunda}\n[D]Dos'
		);
		expect(await prepareSongFile(pdf, library, providers, convert)).toEqual([
			{
				title: 'Primera',
				content: '{title: Primera}\n[C]Uno',
				collections: [{ name: 'Prueba', order: 8 }]
			},
			{ title: 'Segunda', content: '{title: Segunda}\n[D]Dos', collections: [] }
		]);
		expect(convert).toHaveBeenCalledTimes(1);
		expect(convert).toHaveBeenCalledWith('pdf', pdf);
		expect(await pdf.text()).toBe('PDF data');
	});

	it('numbers untitled songs from a provider conversion', async () => {
		const pdf = new File(['PDF data'], 'songbook.pdf', { type: 'application/pdf' });
		const providers = ['pdf'].map((id) => ({
			id,
			name: id,
			outputFormat: 'chordpro' as const,
			formats: [{ id: 'pdf', extensions: ['.pdf'], mediaTypes: ['application/pdf'] }]
		}));
		const convert = vi.fn(async () => '[C]One\n\n{new_song}\n\n[G]Two');
		expect(await prepareSongFile(pdf, library, providers, convert)).toEqual([
			{ title: 'songbook (1)', content: '{title: songbook (1)}\n[C]One', collections: [] },
			{ title: 'songbook (2)', content: '{title: songbook (2)}\n[G]Two', collections: [] }
		]);
	});

	it('discards a conversion with an invalid part and imports the next provider', async () => {
		const pdf = new File(['PDF data'], 'songbook.pdf', { type: 'application/pdf' });
		const providers = ['one', 'two'].map((id) => ({
			id,
			name: id,
			outputFormat: 'chordpro' as const,
			formats: [{ id: 'pdf', extensions: ['.pdf'], mediaTypes: ['application/pdf'] }]
		}));
		const convert = vi.fn(async (id: string) =>
			id === 'one' ? '{title: A}\n{new_song}\n{title' : '{title: B}\n{new_song}\n{title: C}'
		);
		expect(await prepareSongFile(pdf, library, providers, convert)).toEqual([
			{ title: 'B', content: '{title: B}', collections: [] },
			{ title: 'C', content: '{title: C}', collections: [] }
		]);
		expect(convert.mock.calls.map(([id]) => id)).toEqual(['one', 'two']);
	});

	it('imports one hundred songs from a single conversion', async () => {
		const pdf = new File(['PDF data'], 'songbook.pdf', { type: 'application/pdf' });
		const providers = ['pdf'].map((id) => ({
			id,
			name: id,
			outputFormat: 'chordpro' as const,
			formats: [{ id: 'pdf', extensions: ['.pdf'], mediaTypes: ['application/pdf'] }]
		}));
		const convert = vi.fn(async () =>
			Array.from(
				{ length: 100 },
				(_, index) => `{title: Song ${index + 1}}\n${'[C]line\n'.repeat(250)}`
			).join('\n{new_song}\n')
		);
		const songs = await prepareSongFile(pdf, library, providers, convert);
		expect(songs).toHaveLength(100);
		expect(songs[0].title).toBe('Song 1');
		expect(songs[99].title).toBe('Song 100');
		expect(songs.every((song) => song.content.length > 2_000)).toBe(true);
		expect(songs.every((song) => song.content.length < 40_000)).toBe(true);
	});
});
