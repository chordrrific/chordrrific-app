import { cleanSongContent, cleanText, ValidationError } from './validation.js';
import { scanChordProLine } from './chordpro-format.js';

const rawStarts = /^\s*\{(?:start_of_(tab|abc|ly|svg|textblock)|sot)\b/i;

function titleValues(content: string): string[] {
	const values: string[] = [];
	let raw: string | null = null;
	for (const line of content.split(/\r?\n/)) {
		if (raw) {
			if (
				new RegExp(`^\\s*\\{end_of_${raw}\\}`).test(line) ||
				(raw === 'tab' && /^\s*\{eot\}/i.test(line))
			)
				raw = null;
			continue;
		}
		const first = scanChordProLine(line).find((token) => !line.slice(0, token.start).trim());
		if (first && /^(title|t)$/i.test(first.name) && first.closed)
			values.push(first.value.replace(/^\s*:\s*|^\s+/, '').trim());
		const start = rawStarts.exec(line);
		if (start) raw = start[1] ?? 'tab';
	}
	return values;
}

export function titleFromChordPro(content: unknown, separator = ' / '): string {
	const source = cleanSongContent(content);
	const titles = titleValues(source).map((value) => cleanText(value, 'Title', 160));
	if (!titles.length) throw new ValidationError('Add a {title: ...} directive before saving');
	return titles.join(separator);
}

export function hasTitleDirective(content: string): boolean {
	return titleValues(content).some((value) => Boolean(value.trim()));
}

export function displaySongTitle(
	song: { content: string; title: string },
	separator: string
): string {
	try {
		return titleFromChordPro(song.content, separator);
	} catch {
		return song.title;
	}
}
