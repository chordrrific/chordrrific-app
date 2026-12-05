const sortableDirective = /^[ \t]*\{(sorttitle|sortartist)(?:\s*:\s*|\s+)([^}\r\n]*)\}[ \t]*$/i;
const metaDirective = /^[ \t]*\{meta(?:\s*:\s*|\s+)(sorttitle|sortartist)\s+([^}\r\n]*)\}[ \t]*$/i;

export function songSortValues(content: string): {
	sorttitle: string | null;
	sortartist: string[];
} {
	const result: { sorttitle: string | null; sortartist: string[] } = {
		sorttitle: null,
		sortartist: []
	};
	for (const line of content.split(/\r?\n/)) {
		const match = sortableDirective.exec(line) ?? metaDirective.exec(line);
		if (!match) continue;
		const value = match[2].trim();
		if (!value) continue;
		if (match[1].toLowerCase() === 'sorttitle') result.sorttitle ??= value;
		else result.sortartist.push(value);
	}
	return result;
}
