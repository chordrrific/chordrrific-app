import { cleanSongContent, cleanText } from '#lib/core/validation.js';
import { hasTitleDirective, titleFromChordPro } from '#lib/core/song-title.js';
import { splitImportedChordPro, type SharedCollection } from '#lib/core/song-sharing.js';

type ChordSheetLibrary = typeof import('chordsheetjs');

const extensions = ['.cho', '.crd', '.chopro', '.chord', '.pro', '.chordpro', '.txt'];
export const chordProFileAccept = extensions.join(',');

export interface NewSong {
	title: string;
	content: string;
	collections: SharedCollection[];
}

export type SongImportResult =
	| { status: 'imported'; fileName: string; titles: string[]; songIds: string[] }
	| { status: 'failed'; fileName: string; error: string };

function errorMessage(cause: unknown): string {
	return cause instanceof Error ? cause.message : String(cause);
}

export async function prepareChordProFile(
	file: File,
	library: ChordSheetLibrary
): Promise<NewSong[]> {
	const extension = extensions.find((value) => file.name.toLowerCase().endsWith(value));
	if (!extension) throw new Error('Unsupported ChordPro file extension');

	const originalContent = await file.text();
	if (!originalContent.trim()) throw new Error('The file is empty');
	const parts = splitImportedChordPro(originalContent);
	if (!parts.length) throw new Error('The file contains no songs');
	const fallbackTitle = file.name.slice(0, -extension.length).replace(/[{}\r\n]/g, ' ');
	return parts.map((part, index) => {
		new library.ChordProParser().parse(part.content);
		const existingTitle = hasTitleDirective(part.content);
		const fallback = parts.length === 1 ? fallbackTitle : `${fallbackTitle} (${index + 1})`;
		const title = existingTitle
			? titleFromChordPro(part.content)
			: cleanText(fallback, 'Title', 160);
		const content = existingTitle ? part.content : `{title: ${title}}\n${part.content}`;
		cleanSongContent(content);
		return { title, content, collections: [...part.collections] };
	});
}

export async function importChordProFiles(
	files: readonly File[],
	saveSongs: (songs: NewSong[]) => Promise<{ id: string; title: string }[]>,
	loadLibrary: () => Promise<ChordSheetLibrary> = () => import('chordsheetjs')
): Promise<SongImportResult[]> {
	if (files.length === 0) return [];

	let library: ChordSheetLibrary;
	try {
		library = await loadLibrary();
	} catch (cause) {
		return files.map((file) => ({
			status: 'failed',
			fileName: file.name,
			error: errorMessage(cause)
		}));
	}

	const results: (SongImportResult | null)[] = files.map(() => null);
	const prepared: { index: number; songs: NewSong[] }[] = [];
	for (const [index, file] of files.entries()) {
		try {
			prepared.push({ index, songs: await prepareChordProFile(file, library) });
		} catch (cause) {
			results[index] = { status: 'failed', fileName: file.name, error: errorMessage(cause) };
		}
	}
	if (prepared.length) {
		try {
			const saved = await saveSongs(prepared.flatMap((entry) => entry.songs));
			if (saved.length !== prepared.reduce((total, entry) => total + entry.songs.length, 0)) {
				throw new Error('The server returned an incomplete import result');
			}
			let offset = 0;
			for (const entry of prepared) {
				const songs = saved.slice(offset, offset + entry.songs.length);
				offset += entry.songs.length;
				results[entry.index] = {
					status: 'imported',
					fileName: files[entry.index].name,
					titles: songs.map((song) => song.title),
					songIds: songs.map((song) => song.id)
				};
			}
		} catch (cause) {
			for (const entry of prepared) {
				results[entry.index] = {
					status: 'failed',
					fileName: files[entry.index].name,
					error: errorMessage(cause)
				};
			}
		}
	}
	return results.filter((result): result is SongImportResult => result !== null);
}
