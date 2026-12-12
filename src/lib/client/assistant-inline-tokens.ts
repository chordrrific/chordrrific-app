import { scanDirectives } from './chordpro-language.js';

export interface AssistantInlineToken {
	from: number;
	to: number;
	text: string;
}

export function assistantInlineTokens(text: string): AssistantInlineToken[] {
	const tokens: AssistantInlineToken[] = [];
	const directives = scanDirectives(text);
	for (const match of text.matchAll(/(?<!\\)\[[^\]\r\n]*\]/g)) {
		const lineStart = text.lastIndexOf('\n', match.index - 1) + 1;
		if (
			text[lineStart] === '#' ||
			directives.some((directive) => match.index >= directive.from && match.index < directive.to)
		)
			continue;
		tokens.push({ from: match.index, to: match.index + match[0].length, text: match[0] });
	}
	return tokens;
}

export function assistantSelectableTokens(text: string): AssistantInlineToken[] {
	return [
		...assistantInlineTokens(text),
		...scanDirectives(text).map((token) => ({
			from: token.from,
			to: token.to,
			text: text.slice(token.from, token.to)
		}))
	].sort((a, b) => a.from - b.from);
}

export function assistantTokenAt(text: string, position: number): AssistantInlineToken | null {
	return (
		assistantInlineTokens(text).find((token) => position >= token.from && position <= token.to) ??
		null
	);
}

export function assistantInsertionPoint(text: string, position: number): number {
	const at = Math.max(0, Math.min(text.length, position));
	const inside = assistantSelectableTokens(text).find((token) => at > token.from && at < token.to);
	return inside ? (at - inside.from <= inside.to - at ? inside.from : inside.to) : at;
}

export function assistantCursorTarget(
	text: string,
	position: number,
	direction: -1 | 1,
	unit: 'character' | 'word',
	protectTokens: boolean
): number {
	const head = Math.max(0, Math.min(text.length, position));
	const tokens = assistantSelectableTokens(text);
	if (unit === 'word') {
		const inside = tokens.find((token) => head > token.from && head < token.to);
		if (inside) return direction < 0 ? inside.from : inside.to;
		const adjacent = tokens.find((token) =>
			direction < 0 ? token.to === head : token.from === head
		);
		if (adjacent) return direction < 0 ? adjacent.from : adjacent.to;
	}
	let next = head + direction;
	if (unit === 'word') {
		const open = text.lastIndexOf('[', head);
		const close = open < 0 ? -1 : text.indexOf(']', open);
		const insideToken = open >= 0 && close >= head && !text.slice(open, close).includes('\n');
		if (insideToken && (direction > 0 || head > open)) next = direction < 0 ? open : close + 1;
		else if (direction < 0) {
			let cursor = head;
			while (cursor > 0 && /\s/.test(text[cursor - 1])) cursor--;
			if (text[cursor - 1] === ']') {
				const start = text.lastIndexOf('[', cursor - 1);
				next = start >= 0 && !text.slice(start, cursor).includes('\n') ? start : cursor - 1;
			} else if (cursor > 0 && /\w/.test(text[cursor - 1])) {
				while (cursor > 0 && /\w/.test(text[cursor - 1])) cursor--;
				next = cursor;
			} else next = cursor - 1;
		} else {
			let cursor = head;
			while (cursor < text.length && /\s/.test(text[cursor])) cursor++;
			if (text[cursor] === '[') {
				const end = text.indexOf(']', cursor + 1);
				next = end >= 0 && !text.slice(cursor, end).includes('\n') ? end + 1 : cursor + 1;
			} else if (cursor < text.length && /\w/.test(text[cursor])) {
				while (cursor < text.length && /\w/.test(text[cursor])) cursor++;
				next = cursor;
			} else next = cursor + 1;
		}
	}
	if (protectTokens) {
		const token = tokens.find((item) => next > item.from && next < item.to);
		if (token && next > token.from && next < token.to) next = direction < 0 ? token.from : token.to;
	}
	return Math.max(0, Math.min(text.length, next));
}

export function moveSelectedAssistantInlineToken(
	text: string,
	selection: { from: number; to: number },
	direction: -1 | 1,
	unit: 'character' | 'word'
): { text: string; from: number; to: number } | null {
	const token = assistantInlineTokens(text).find(
		(candidate) => candidate.from === selection.from && candidate.to === selection.to
	);
	if (!token) return null;
	const edge = direction < 0 ? token.from : token.to;
	return moveAssistantInlineToken(
		text,
		token,
		assistantCursorTarget(text, edge, direction, unit, true)
	);
}

export function moveAssistantInlineToken(
	text: string,
	token: AssistantInlineToken,
	position: number
): { text: string; from: number; to: number } {
	const target = assistantInsertionPoint(text, position);
	if (target >= token.from && target <= token.to) return { text, from: token.from, to: token.to };
	const before = text.slice(0, token.from) + text.slice(token.to);
	const insertAt = target > token.to ? target - (token.to - token.from) : target;
	return {
		text: before.slice(0, insertAt) + token.text + before.slice(insertAt),
		from: insertAt,
		to: insertAt + token.text.length
	};
}

export function removeAssistantInlineToken(text: string, token: AssistantInlineToken): string {
	return text.slice(0, token.from) + text.slice(token.to);
}
