import { cleanSongContent, cleanText } from './validation.js';
import { hasTitleDirective, titleFromChordPro } from './song-title.js';
import { splitImportedChordPro, type SharedCollection } from './song-sharing.js';

export interface PreparedImportSong {
	title: string;
	content: string;
	collections: SharedCollection[];
}

export function prepareImportedChordPro(
	originalContent: string,
	fileNameWithoutExtension: string,
	singleSong = false
): PreparedImportSong[] {
	if (!originalContent.trim()) throw new Error('The file is empty');
	const parts = splitImportedChordPro(originalContent);
	if (!parts.length) throw new Error('The file contains no songs');
	if (singleSong && parts.length !== 1) throw new Error('Provider returned more than one song');
	const fallbackTitle = fileNameWithoutExtension.replace(/[{}\r\n]/g, ' ');
	return parts.map((part, index) => {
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
