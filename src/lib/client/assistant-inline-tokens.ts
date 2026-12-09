export interface AssistantInlineToken {
	from: number;
	to: number;
	text: string;
}

export function assistantInlineTokens(text: string): AssistantInlineToken[] {
	const tokens: AssistantInlineToken[] = [];
	for (const match of text.matchAll(/(?<!\\)\[[^\]\r\n]*\]/g)) {
		tokens.push({ from: match.index, to: match.index + match[0].length, text: match[0] });
	}
	return tokens;
}

export function assistantTokenAt(text: string, position: number): AssistantInlineToken | null {
	return (
		assistantInlineTokens(text).find((token) => position >= token.from && position <= token.to) ??
		null
	);
}

export function assistantInsertionPoint(text: string, position: number): number {
	const at = Math.max(0, Math.min(text.length, position));
	const inside = assistantInlineTokens(text).find((token) => at > token.from && at < token.to);
	return inside ? (at - inside.from <= inside.to - at ? inside.from : inside.to) : at;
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
