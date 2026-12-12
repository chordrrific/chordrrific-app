import { matchingEnvironments, scanDirectives } from './chordpro-language.js';

export interface LineSelectionResult {
	text: string;
	selected: number[];
}

function indexes(count: number, selected: readonly number[]): Set<number> {
	return new Set(
		selected.filter((index) => Number.isInteger(index) && index >= 0 && index < count)
	);
}

export function moveSelectedTextLines(
	text: string,
	selected: readonly number[],
	direction: -1 | 1
): LineSelectionResult {
	const lines = text.split('\n');
	const marked = indexes(lines.length, selected);
	if (direction < 0) {
		for (let index = 1; index < lines.length; index++) {
			if (!marked.has(index) || marked.has(index - 1)) continue;
			[lines[index - 1], lines[index]] = [lines[index], lines[index - 1]];
			marked.delete(index);
			marked.add(index - 1);
		}
	} else {
		for (let index = lines.length - 2; index >= 0; index--) {
			if (!marked.has(index) || marked.has(index + 1)) continue;
			[lines[index], lines[index + 1]] = [lines[index + 1], lines[index]];
			marked.delete(index);
			marked.add(index + 1);
		}
	}
	return { text: lines.join('\n'), selected: [...marked].sort((a, b) => a - b) };
}

export function placeSelectedTextLines(
	text: string,
	selected: readonly number[],
	beforeLine: number
): LineSelectionResult {
	const lines = text.split('\n');
	const marked = indexes(lines.length, selected);
	const target = Math.max(0, Math.min(lines.length, beforeLine));
	const moving = lines.filter((_, index) => marked.has(index));
	if (!moving.length) return { text, selected: [] };
	const remaining = lines.filter((_, index) => !marked.has(index));
	const at = target - [...marked].filter((index) => index < target).length;
	remaining.splice(at, 0, ...moving);
	return {
		text: remaining.join('\n'),
		selected: moving.map((_, offset) => at + offset)
	};
}

export function pairedEnvironmentLines(text: string, selected: readonly number[]): number[] {
	const lines = text.split('\n');
	const marked = indexes(lines.length, selected);
	const starts: number[] = [];
	let position = 0;
	for (const line of lines) {
		starts.push(position);
		position += line.length + 1;
	}
	const lineAt = (offset: number) => starts.findLastIndex((start) => start <= offset);
	const tokens = scanDirectives(text);
	const pairs = matchingEnvironments(tokens);
	for (const token of tokens) {
		if (!marked.has(lineAt(token.from))) continue;
		const partner = pairs.get(token.from);
		if (partner !== undefined) marked.add(lineAt(partner));
	}
	return [...marked].sort((a, b) => a - b);
}

export function deleteSelectedTextLines(
	text: string,
	selected: readonly number[],
	pairEnvironments = true
): string {
	const lines = text.split('\n');
	const marked = indexes(
		lines.length,
		pairEnvironments ? pairedEnvironmentLines(text, selected) : selected
	);
	return lines.filter((_, index) => !marked.has(index)).join('\n');
}

export function removeSelectedTextToken(
	text: string,
	from: number,
	to: number,
	pairEnvironments = true
): string {
	const tokens = scanDirectives(text);
	const directive = tokens.find((token) => token.from === from && token.to === to);
	const partner =
		directive && pairEnvironments ? matchingEnvironments(tokens).get(directive.from) : undefined;
	const removals = [
		{ from, to },
		...(partner === undefined
			? []
			: tokens
					.filter((token) => token.from === partner)
					.map((token) => ({ from: token.from, to: token.to })))
	].sort((a, b) => b.from - a.from);
	let result = text;
	for (const item of removals) {
		const lineStart = result.lastIndexOf('\n', item.from - 1) + 1;
		const lineEndIndex = result.indexOf('\n', item.to);
		const lineEnd = lineEndIndex < 0 ? result.length : lineEndIndex;
		if (directive && result.slice(lineStart, lineEnd).trim() === result.slice(item.from, item.to)) {
			const start = lineEndIndex < 0 && lineStart > 0 ? lineStart - 1 : lineStart;
			const end = lineEndIndex < 0 ? lineEnd : lineEnd + 1;
			result = result.slice(0, start) + result.slice(end);
		} else result = result.slice(0, item.from) + result.slice(item.to);
	}
	return result;
}

export function moveDirectiveToLine(
	text: string,
	from: number,
	to: number,
	beforeLine: number
): { text: string; from: number; to: number } {
	const lines = text.split('\n');
	let offset = 0;
	const source = lines.findIndex((line) => {
		const match = from >= offset && from <= offset + line.length;
		if (!match) offset += line.length + 1;
		return match;
	});
	if (source < 0) return { text, from, to };
	const directive = text.slice(from, to);
	const localFrom = from - offset;
	const original = lines[source];
	const remaining = original.slice(0, localFrom) + original.slice(localFrom + directive.length);
	const removeSource = !remaining.trim();
	if (removeSource) lines.splice(source, 1);
	else lines[source] = remaining;
	const at = Math.max(
		0,
		Math.min(lines.length, beforeLine - (removeSource && beforeLine > source ? 1 : 0))
	);
	lines.splice(at, 0, directive);
	const nextFrom = lines.slice(0, at).reduce((sum, line) => sum + line.length + 1, 0);
	return { text: lines.join('\n'), from: nextFrom, to: nextFrom + directive.length };
}
