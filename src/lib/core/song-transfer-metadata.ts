export interface TransferDates {
	creationDate?: string;
	modificationDate?: string;
	importationDate?: string;
}

export interface TransferMetadata {
	content: string;
	tags: string[];
	dates: TransferDates;
}

const tagDirective = /^[ \t]*\{tag(?:\s*:\s*|\s+)([^}\r\n]*)\}[ \t]*$/i;
const dateDirective =
	/^[ \t]*\{meta(?:\s*:\s*|\s+)(creation_date|modification_date|importation_date)\s+([^}\r\n]*)\}[ \t]*$/i;
const dateKeys = {
	creation_date: 'creationDate',
	modification_date: 'modificationDate',
	importation_date: 'importationDate'
} as const;

export function utcSeconds(value: Date | string): string {
	const date = value instanceof Date ? value : new Date(value);
	if (Number.isNaN(date.getTime())) throw new Error('Invalid date');
	return date.toISOString().replace(/\.\d{3}Z$/, 'Z');
}

export function stripTransferMetadata(source: string): TransferMetadata {
	const tags: string[] = [];
	const dates: TransferDates = {};
	const lines: string[] = [];
	for (const line of source.replaceAll('\r\n', '\n').split('\n')) {
		const tag = tagDirective.exec(line);
		if (tag) {
			const name = tag[1].trim();
			if (name && !tags.some((current) => current.toLocaleLowerCase() === name.toLocaleLowerCase()))
				tags.push(name);
			continue;
		}
		const date = dateDirective.exec(line);
		if (date) {
			const key = dateKeys[date[1].toLowerCase() as keyof typeof dateKeys];
			const value = date[2].trim();
			if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/.test(value)) {
				try {
					const normalized = utcSeconds(value);
					if (normalized === `${value.slice(0, 19)}Z`) dates[key] = normalized;
				} catch {
					// An invalid transfer date has no effect on the stored date.
				}
			}
			continue;
		}
		lines.push(line);
	}
	return { content: lines.join('\n'), tags, dates };
}

export function withTransferMetadata(
	content: string,
	tags: readonly string[],
	dates: { createdAt: string; updatedAt: string; importedAt?: string | null }
): string {
	const clean = stripTransferMetadata(content).content;
	const lines = [
		`{meta creation_date ${utcSeconds(dates.createdAt)}}`,
		`{meta modification_date ${utcSeconds(dates.updatedAt)}}`,
		...(dates.importedAt ? [`{meta importation_date ${utcSeconds(dates.importedAt)}}`] : []),
		...tags.map((tag) => `{tag: ${tag}}`)
	];
	const contentLines = clean.split('\n');
	const titleIndex = contentLines.findIndex((line) =>
		/^[ \t]*\{(?:title|t)(?:\s*:\s*|\s+)/i.test(line)
	);
	contentLines.splice(titleIndex < 0 ? 0 : titleIndex + 1, 0, ...lines);
	return contentLines.join('\n');
}
