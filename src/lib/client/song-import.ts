import { cleanSongContent, cleanText } from '#lib/core/validation.js';
import { hasTitleDirective, titleFromChordPro } from '#lib/core/song-title.js';
import { splitImportedChordPro, type SharedCollection } from '#lib/core/song-sharing.js';
import { matchingProviders, type FileImporterRegistration } from '#lib/core/provider.js';

type ChordSheetLibrary = typeof import('chordsheetjs');

const extensions = ['.cho', '.crd', '.chopro', '.chord', '.pro', '.chordpro', '.txt'];
export const chordProFileAccept = extensions.join(',');
export function isChordProFile(fileName: string): boolean {
	return extensions.some((extension) => fileName.toLowerCase().endsWith(extension));
}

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
	return prepareChordProContent(await file.text(), file.name.slice(0, -extension.length), library);
}

export function prepareChordProContent(
	originalContent: string,
	fileNameWithoutExtension: string,
	library: ChordSheetLibrary,
	singleSong = false
): NewSong[] {
	if (!originalContent.trim()) throw new Error('The file is empty');
	const parts = splitImportedChordPro(originalContent);
	if (!parts.length) throw new Error('The file contains no songs');
	if (singleSong && parts.length !== 1) throw new Error('Provider returned more than one song');
	const fallbackTitle = fileNameWithoutExtension.replace(/[{}\r\n]/g, ' ');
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

export async function prepareSongFile(
	file: File,
	library: ChordSheetLibrary,
	providers: readonly FileImporterRegistration[],
	convert: (providerId: string, file: File) => Promise<string>
): Promise<NewSong[]> {
	if (isChordProFile(file.name)) return prepareChordProFile(file, library);
	const candidates = matchingProviders(file.name, providers);
	if (!candidates.length) throw new Error('No enabled provider supports this file');
	const failures: string[] = [];
	for (const candidate of candidates) {
		try {
			const content = await convert(candidate.id, file);
			return prepareChordProContent(content, file.name.replace(/\.[^.]+$/, ''), library, true);
		} catch (cause) {
			failures.push(`${candidate.name}: ${cause instanceof Error ? cause.message : String(cause)}`);
		}
	}
	throw new Error(failures.join('; '));
}

export async function importChordProFiles(
	files: readonly File[],
	saveSongs: (songs: NewSong[]) => Promise<{ id: string; title: string }[]>,
	loadLibrary: () => Promise<ChordSheetLibrary> = () => import('chordsheetjs'),
	prepareFile: (file: File, library: ChordSheetLibrary) => Promise<NewSong[]> = prepareChordProFile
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
			prepared.push({ index, songs: await prepareFile(file, library) });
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
