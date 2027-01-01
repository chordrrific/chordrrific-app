import { cleanSongContent, ValidationError } from './validation.js';
import {
	canonicalChord,
	canonicalSongKey,
	inferredSongKey,
	isRelativeChord
} from './chord-notation.js';

const aliases: Record<string, string> = {
	ns: 'new_song',
	t: 'title',
	st: 'subtitle',
	c: 'comment',
	ci: 'comment_italic',
	cb: 'comment_box',
	soc: 'start_of_chorus',
	eoc: 'end_of_chorus',
	sov: 'start_of_verse',
	eov: 'end_of_verse',
	sob: 'start_of_bridge',
	eob: 'end_of_bridge',
	sot: 'start_of_tab',
	eot: 'end_of_tab',
	sog: 'start_of_grid',
	eog: 'end_of_grid',
	cf: 'chordfont',
	cs: 'chordsize',
	tf: 'textfont',
	ts: 'textsize',
	np: 'new_page',
	npp: 'new_physical_page',
	colb: 'column_break',
	g: 'grid',
	ng: 'no_grid',
	col: 'columns',
	highlight: 'comment'
};
const metadata = new Set([
	'title',
	'sorttitle',
	'subtitle',
	'artist',
	'sortartist',
	'composer',
	'lyricist',
	'arranger',
	'copyright',
	'album',
	'year',
	'time',
	'tempo',
	'duration',
	'tag',
	'meta'
]);
const valueDirectives = new Set([
	...metadata,
	'key',
	'capo',
	'chordfont',
	'chordsize',
	'textfont',
	'textsize',
	'image',
	'pagetype',
	'diagrams',
	'titles',
	'columns'
]);
const rawEnvironments = new Set(['tab', 'abc', 'ly', 'svg', 'textblock']);
const sectionEnvironments = new Set(['chorus', 'verse', 'bridge']);
const labelDirectives = new Set([
	'start_of_chorus',
	'start_of_verse',
	'start_of_bridge',
	'chorus',
	'x_chordrrific_start_of_bis'
]);
const labelAttribute = /(^|\s)label\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s]+))/;
export interface DirectiveSpan {
	start: number;
	end: number;
	name: string;
	value: string;
	closed: boolean;
}

export function scanChordProLine(line: string): DirectiveSpan[] {
	const spans: DirectiveSpan[] = [];
	for (let start = 0; start < line.length; start++) {
		if (line[start] !== '{' || (start > 0 && /[\\%]/.test(line[start - 1]))) continue;
		const name = /^([A-Za-z_][\w-]*)/.exec(line.slice(start + 1));
		if (!name) continue;
		const canonical = aliases[name[0].toLowerCase()] ?? name[0].toLowerCase();
		const comment = ['comment', 'comment_italic', 'comment_box'].includes(canonical);
		const firstClose = line.indexOf('}', start + name[0].length + 1);
		const lastClose = line.trimEnd().lastIndexOf('}');
		if (comment && lastClose >= 0 && !/\{[A-Za-z_]/.test(line.slice(firstClose + 1))) {
			spans.push({
				start,
				end: lastClose + 1,
				name: name[0],
				value: line.slice(start + name[0].length + 1, lastClose),
				closed: true
			});
			start = lastClose;
			continue;
		}
		let depth = 1;
		let end = start + name[0].length + 1;
		for (; end < line.length; end++) {
			if (line[end] === '{' && (line[end - 1] !== '\\' || comment)) depth++;
			else if (line[end] === '}' && line[end - 1] !== '\\' && --depth === 0) break;
		}
		const closed = depth === 0;
		spans.push({
			start,
			end: closed ? end + 1 : line.length,
			name: name[0],
			value: line.slice(start + name[0].length + 1, closed ? end : line.length),
			closed
		});
		start = closed ? end : line.length;
	}
	return spans;
}

function nameOf(name: string): string {
	return aliases[name.toLowerCase()] ?? name.toLowerCase();
}

function identity(name: string): { kind: 'start' | 'end'; name: string } | null {
	if (name === 'x_chordrrific_start_of_bis') return { kind: 'start', name: 'bis' };
	if (name === 'x_chordrrific_end_of_bis') return { kind: 'end', name: 'bis' };
	const match = /^(start|end)_of_([\w]+)(?:-[\w!]+)?$/.exec(name);
	return match ? { kind: match[1] as 'start' | 'end', name: match[2] } : null;
}

function directive(line: string): { name: string; value: string } | null {
	const trimmed = line.trim();
	const spans = scanChordProLine(trimmed);
	const match =
		spans.length === 1 && spans[0].start === 0 && spans[0].end === trimmed.length ? spans[0] : null;
	return match?.closed
		? { name: nameOf(match.name), value: match.value.replace(/^\s*:\s*|^\s+/, '').trim() }
		: null;
}

function fail(line: number, message: string): never {
	throw new ValidationError(`Line ${line}: ${message}`);
}

/** Validate before changing a single character. Raw ChordPro environments are opaque. */
export function validateChordPro(content: string): void {
	cleanSongContent(content);
	const lines = content.replace(/\r\n?/g, '\n').split('\n');
	const stack: { name: string; line: number; hasContent: boolean; hasText: boolean }[] = [];
	function markLiteral(text: string): void {
		if (!text.trim()) return;
		for (const item of stack) item.hasContent = true;
		if (stack.at(-1)?.name === 'bis') stack.at(-1)!.hasText = true;
	}
	let raw: string | null = null;
	let title = false;
	for (let index = 0; index < lines.length; index++) {
		const line = lines[index];
		const number = index + 1;
		if (line.startsWith('#')) continue;
		const tokens = scanChordProLine(line);
		if (raw) {
			const end = directive(line);
			if (end?.name === `end_of_${raw}`) {
				stack.pop();
				raw = null;
			} else markLiteral(line);
			continue;
		}
		let cursor = 0;
		for (const token of tokens) {
			markLiteral(line.slice(cursor, token.start));
			cursor = token.end;
			if (!token.closed) fail(number, `Incomplete directive {${token.name}}`);
			const name = nameOf(token.name);
			const value = token.value.replace(/^\s*:\s*|^\s+/, '').trim();
			if (valueDirectives.has(name) && !value) fail(number, `Missing value for {${name}}`);
			if (name === 'title' && value) {
				if (value.length > 160) fail(number, 'Title must contain at most 160 characters');
				title = true;
			}
			const env = identity(name);
			if (!env) {
				if (!metadata.has(name)) for (const item of stack) item.hasContent = true;
				continue;
			}
			if (
				stack.some((entry) => entry.name === 'bis') &&
				name !== 'x_chordrrific_start_of_bis' &&
				name !== 'x_chordrrific_end_of_bis'
			)
				fail(number, `{${name}} is not allowed inside Bis`);
			if (env.kind === 'end') {
				if (stack.at(-1)?.name !== env.name) fail(number, `Unmatched {${name}}`);
				const closed = stack.pop()!;
				if (sectionEnvironments.has(closed.name) && !closed.hasContent)
					fail(closed.line, `Empty {start_of_${closed.name}}`);
				if (closed.name === 'bis' && !closed.hasText)
					fail(closed.line, 'Bis needs text outside nested Bis blocks');
				continue;
			}
			if (env.name === 'chorus' && stack.some((entry) => entry.name === 'chorus'))
				fail(number, 'A chorus cannot contain another chorus');
			if (env.name === 'bis' && stack.filter((entry) => entry.name === 'bis').length >= 2)
				fail(number, 'Bis nesting cannot exceed two levels');
			if (
				sectionEnvironments.has(env.name) &&
				stack.some((entry) => sectionEnvironments.has(entry.name))
			)
				fail(number, `Nested {${name}}`);
			for (const item of stack) item.hasContent = true;
			stack.push({ name: env.name, line: number, hasContent: false, hasText: false });
			if (rawEnvironments.has(env.name)) raw = env.name;
		}
		markLiteral(line.slice(cursor));
	}
	if (stack.length) fail(stack.at(-1)!.line, `Unclosed {start_of_${stack.at(-1)!.name}}`);
	if (!title) fail(1, 'Add a {title: ...} directive');
}

function canonicalize(line: string): string {
	let result = '';
	let cursor = 0;
	for (const token of scanChordProLine(line)) {
		result += line.slice(cursor, token.start);
		const name = nameOf(token.name);
		if (name !== 'new_song') {
			let value = token.value.replace(/^\s*:\s*|^\s+/, '').trim();
			if (['comment', 'comment_italic', 'comment_box'].includes(name))
				value = value.replaceAll('\\{', '{');
			if (labelDirectives.has(name)) {
				const labelled = labelAttribute.exec(value);
				if (labelled) {
					const label = labelled[2] ?? labelled[3] ?? labelled[4];
					value = value
						.replace(labelAttribute, (_attribute, prefix: string) =>
							label ? `${prefix}label="${label.replaceAll('"', '&quot;')}"` : ''
						)
						.trim();
				} else if (value && !/^[\w-]+\s*=/.test(value)) {
					value = `label="${value.replaceAll('"', '&quot;')}"`;
				}
				result += value ? `{${name} ${value}}` : `{${name}}`;
			} else {
				result +=
					value && !identity(name)
						? `{${name}: ${value}}`
						: value
							? `{${name} ${value}}`
							: `{${name}}`;
			}
		}
		cursor = token.end;
	}
	return result + line.slice(cursor);
}

function unescapedBracket(line: string, start: number): boolean {
	let backslashes = 0;
	for (let index = start - 1; index >= 0 && line[index] === '\\'; index--) backslashes++;
	return backslashes % 2 === 0;
}

function normalizeChordTokens(
	line: string,
	key: { current: string | null },
	lineNumber: number
): string {
	return line.replace(/\[([^\]\n]*)\]/g, (original, value: string, start: number) => {
		if (!unescapedBracket(line, start)) return original;
		const chord = canonicalChord(value, key.current);
		if (chord === null)
			fail(
				lineNumber,
				isRelativeChord(value) && !key.current
					? `A song key is required to convert [${value}] to letter notation`
					: `Invalid chord [${value}]`
			);
		key.current ??= inferredSongKey(chord);
		return `[${chord}]`;
	});
}

function normalizeChordNotation(lines: string[]): string[] {
	let raw: string | null = null;
	const key: { current: string | null } = { current: null };
	const result: string[] = [];
	for (let index = 0; index < lines.length; index++) {
		const line = lines[index];
		const info = directive(line);
		if (raw) {
			result.push(line);
			if (info?.name === `end_of_${raw}`) raw = null;
			continue;
		}
		const env = identity(info?.name ?? '');
		if (env?.kind === 'start' && rawEnvironments.has(env.name)) {
			result.push(line);
			raw = env.name;
			continue;
		}
		if (line.startsWith('#')) {
			result.push(line);
			continue;
		}
		if (info?.name === 'key') {
			const normalized = canonicalSongKey(info.value);
			if (!normalized) fail(index + 1, `Invalid song key ${info.value}`);
			key.current = normalized;
			result.push(`{key: ${normalized}}`);
			continue;
		}
		if (info?.name === 'define' || info?.name === 'chord') {
			const parts = /^(\S+)(.*)$/.exec(info.value);
			const name = parts ? canonicalChord(parts[1], key.current) : null;
			if (!name) fail(index + 1, `Invalid chord definition ${info.value}`);
			result.push(`{${info.name}: ${name}${parts![2]}}`);
			continue;
		}
		if (info && !['comment', 'comment_italic', 'comment_box'].includes(info.name)) {
			result.push(line);
			continue;
		}
		result.push(normalizeChordTokens(line, key, index + 1));
	}
	return result;
}

/** Prepare lowercase solfege chords for the viewer without rearranging or saving the source. */
export function normalizePreviewSolfege(content: string): string {
	const lowercaseSolfege = /^(?:sol|do|re|mi|fa|la|si)(?=$|[#b♯♭mM0-9+()/-])/;
	let raw: string | null = null;
	let key: string | null = null;
	return content
		.split('\n')
		.map((line) => {
			const info = directive(line);
			if (raw) {
				if (info?.name === `end_of_${raw}`) raw = null;
				return line;
			}
			const environment = identity(info?.name ?? '');
			if (environment?.kind === 'start' && rawEnvironments.has(environment.name)) {
				raw = environment.name;
				return line;
			}
			if (line.startsWith('#')) return line;
			if (info?.name === 'key') {
				key = canonicalSongKey(info.value) ?? key;
				return line;
			}
			if (info && !['comment', 'comment_italic', 'comment_box'].includes(info.name)) return line;
			return line.replace(/\[([^\]\n]*)\]/g, (original, value: string, start: number) => {
				if (!unescapedBracket(line, start) || !lowercaseSolfege.test(value)) return original;
				const canonical = canonicalChord(value, key);
				if (!canonical) return original;
				key ??= inferredSongKey(canonical);
				return `[${canonical}]`;
			});
		})
		.join('\n');
}

function foldSongKeys(lines: string[]): string[] {
	const result: string[] = [];
	let pendingKey: number | null = null;
	let raw: string | null = null;
	for (const line of lines) {
		const info = directive(line);
		if (raw) {
			result.push(line);
			if (info?.name === `end_of_${raw}`) raw = null;
			continue;
		}
		const env = identity(info?.name ?? '');
		if (info?.name === 'key') {
			if (pendingKey !== null) result.splice(pendingKey, 1);
			pendingKey = result.length;
			result.push(line);
			continue;
		}
		const separator =
			(line.trim() !== '' && !line.startsWith('#') && !info) ||
			Boolean(env) ||
			info?.name === 'transpose' ||
			info?.name === 'capo';
		if (separator) pendingKey = null;
		result.push(line);
		if (env?.kind === 'start' && rawEnvironments.has(env.name)) raw = env.name;
	}
	return result;
}

function foldControls(lines: string[]): string[] {
	const result: string[] = [];
	let raw: string | null = null;
	for (let index = 0; index < lines.length;) {
		if (raw) {
			result.push(lines[index]);
			if (directive(lines[index])?.name === `end_of_${raw}`) raw = null;
			index++;
			continue;
		}
		const first = directive(lines[index]);
		const env = identity(first?.name ?? '');
		if (env?.kind === 'start' && rawEnvironments.has(env.name)) raw = env.name;
		if (first?.name !== 'capo' && first?.name !== 'transpose') {
			result.push(lines[index++]);
			continue;
		}
		let end = index + 1;
		while (end < lines.length) {
			let next = end;
			while (lines[next] === '' || lines[next]?.startsWith('#')) next++;
			if (directive(lines[next] ?? '')?.name !== first.name) break;
			end = next + 1;
		}
		const group = lines.slice(index, end).filter((line) => directive(line)?.name === first.name);
		const comments = lines.slice(index, end).filter((line) => line.startsWith('#'));
		if (group.length === 1) {
			result.push(lines[index]);
			index++;
			continue;
		}
		if (first.name === 'capo') {
			result.push(group.at(-1)!);
		} else {
			const active: { offset: number; suffix: string }[] = [];
			let unmatchedResets = 0;
			let combinable = true;
			for (const line of group) {
				const value = directive(line)!.value;
				if (!value) {
					if (active.length) active.pop();
					else unmatchedResets++;
					continue;
				}
				const match = /^([+-]?\d+)([fs])?$/i.exec(value);
				if (!match) {
					combinable = false;
					break;
				}
				active.push({ offset: Number(match[1]), suffix: match[2]?.toLowerCase() ?? '' });
			}
			if (!combinable) {
				result.push(...lines.slice(index, end));
				index = end;
				continue;
			}
			for (let reset = 0; reset < unmatchedResets; reset++) result.push('{transpose}');
			if (active.length) {
				const total = active.reduce((sum, item) => sum + item.offset, 0);
				result.push(`{transpose: ${total}${active.at(-1)!.suffix}}`);
			}
		}
		result.push(...comments);
		index = end;
	}
	return result;
}

/** One canonical representation for the editor and every save path. */
export function formatChordPro(content: string): string {
	validateChordPro(content);
	const source = content.replace(/\r\n?/g, '\n');
	const isolated: string[] = [];
	let raw: string | null = null;
	for (const original of source.split('\n')) {
		if (original.startsWith('#')) {
			isolated.push(original);
			continue;
		}
		if (raw) {
			isolated.push(original);
			if (directive(original)?.name === `end_of_${raw}`) raw = null;
			continue;
		}
		const line = canonicalize(original);
		const pieces: string[] = [];
		let cursor = 0;
		for (const token of scanChordProLine(line)) {
			const before = line.slice(cursor, token.start).trimEnd();
			if (before) pieces.push(before);
			pieces.push(line.slice(token.start, token.end));
			cursor = token.end;
		}
		const after = line.slice(cursor).trimEnd();
		if (after || !pieces.length) pieces.push(after);
		for (const piece of pieces) {
			isolated.push(piece);
			const env = identity(directive(piece)?.name ?? '');
			if (env?.kind === 'start' && rawEnvironments.has(env.name)) raw = env.name;
		}
	}
	const header: string[] = [];
	const body: string[] = [];
	let rawBody: string | null = null;
	for (const line of foldSongKeys(normalizeChordNotation(isolated))) {
		if (rawBody) {
			body.push(line);
			if (directive(line)?.name === `end_of_${rawBody}`) rawBody = null;
			continue;
		}
		const info = directive(line);
		const env = identity(info?.name ?? '');
		if (info && metadata.has(info.name)) header.push(line.trim());
		else body.push(line);
		if (env?.kind === 'start' && rawEnvironments.has(env.name)) rawBody = env.name;
	}
	// Controls preceding the first lyric or section belong after all metadata.
	const leading: string[] = [];
	while (body.length) {
		const info = directive(body[0]);
		if (body[0] === '' || info?.name === 'capo' || info?.name === 'transpose')
			leading.push(body.shift()!);
		else break;
	}
	const combined = foldControls([...header, ...leading, ...body]);
	const result: string[] = [];
	let rawLayout: string | null = null;
	for (let index = 0; index < combined.length; index++) {
		const line = combined[index];
		if (rawLayout) {
			result.push(line);
			if (directive(line)?.name === `end_of_${rawLayout}`) {
				rawLayout = null;
				if (combined.slice(index + 1).some((next) => next.trim())) result.push('');
			}
			continue;
		}
		const env = identity(directive(line)?.name ?? '');
		const custom = line.startsWith('{x_');
		if (env?.kind === 'start' && !custom && result.length && result.at(-1) !== '') result.push('');
		if (line === '' && result.at(-1) === '') continue;
		result.push(line);
		if (env?.kind === 'start' && rawEnvironments.has(env.name)) rawLayout = env.name;
		if (env?.kind === 'end' && !custom && combined.slice(index + 1).some((next) => next.trim()))
			result.push('');
	}
	while (result[0] === '') result.shift();
	while (result.at(-1) === '') result.pop();
	return result.join('\n');
}
