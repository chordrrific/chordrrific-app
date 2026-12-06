import { ValidationError } from './validation.js';

type Part =
	| { kind: 'text'; value: string }
	| {
			kind: 'metadata';
			name: string | null;
			equals: string | null;
			whenTrue: Part[] | null;
			whenFalse: Part[] | null;
	  };

export type MetadataValues = Readonly<Record<string, string | number | null | undefined>>;

const metadataName = /^[A-Za-z][A-Za-z0-9._-]*$/;
const escapedCharacter = new Set(['\\', '{', '}', '|']);

export function parseMetadataTemplate(
	template: string,
	allowedNames?: ReadonlySet<string>
): Part[] {
	if (template.length > 2_000) throw new ValidationError('Metadata format is too long');
	let index = 0;

	function literalUntil(stop: ReadonlySet<string>): string {
		let value = '';
		while (index < template.length) {
			const char = template[index];
			if (stop.has(char)) break;
			if (char === '\\' && escapedCharacter.has(template[index + 1])) {
				value += template[index + 1];
				index += 2;
			} else {
				value += char;
				index += 1;
			}
		}
		return value;
	}

	function parseParts(stop: ReadonlySet<string>, depth: number): Part[] {
		if (depth > 12) throw new ValidationError('Metadata format is nested too deeply');
		const parts: Part[] = [];
		let text = '';
		while (index < template.length && !stop.has(template[index])) {
			if (template.startsWith('%{', index)) {
				if (text) parts.push({ kind: 'text', value: text });
				text = '';
				index += 2;
				const name = literalUntil(new Set(['=', '|', '}']));
				if (name && !metadataName.test(name))
					throw new ValidationError(`Invalid metadata name: ${name}`);
				if (name && allowedNames && !allowedNames.has(name))
					throw new ValidationError(`Unsupported metadata: ${name}`);
				let equals: string | null = null;
				if (template[index] === '=') {
					if (!name) throw new ValidationError('Metadata comparison needs a name');
					index += 1;
					equals = literalUntil(new Set(['|', '}']));
				}
				let whenTrue: Part[] | null = null;
				let whenFalse: Part[] | null = null;
				if (template[index] === '|') {
					if (!name) throw new ValidationError('Metadata condition needs a name');
					index += 1;
					whenTrue = parseParts(new Set(['|', '}']), depth + 1);
					if (template[index] === '|') {
						index += 1;
						whenFalse = parseParts(new Set(['}']), depth + 1);
					}
				}
				if (template[index] !== '}') throw new ValidationError('Unclosed metadata substitution');
				index += 1;
				parts.push({ kind: 'metadata', name: name || null, equals, whenTrue, whenFalse });
			} else if (template[index] === '\\' && escapedCharacter.has(template[index + 1])) {
				text += template[index + 1];
				index += 2;
			} else {
				text += template[index];
				index += 1;
			}
		}
		if (text) parts.push({ kind: 'text', value: text });
		return parts;
	}

	return parseParts(new Set(), 0);
}

export function expandMetadataTemplate(
	template: string,
	metadata: MetadataValues,
	allowedNames?: ReadonlySet<string>,
	defaultValue = ''
): string {
	const parts = parseMetadataTemplate(template, allowedNames);
	function expand(nodes: readonly Part[], controllingValue = ''): string {
		let result = '';
		for (const part of nodes) {
			const value =
				part.kind === 'text'
					? part.value
					: part.name === null
						? controllingValue
						: expandMetadataPart(part);
			result += value.slice(0, 2_000 - result.length);
			if (result.length >= 2_000) break;
		}
		return result;
	}
	function expandMetadataPart(part: Extract<Part, { kind: 'metadata' }>): string {
		const value = String(metadata[part.name ?? ''] ?? '');
		if (part.whenTrue === null) return value;
		const matches = part.equals === null ? value.length > 0 : value === part.equals;
		return expand(matches ? part.whenTrue : (part.whenFalse ?? []), value);
	}
	return expand(parts, defaultValue);
}
