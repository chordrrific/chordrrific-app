export interface ChordProInlineToken {
	kind: 'text' | 'chord' | 'annotation';
	value: string;
}

const commentDirectives = new Set([
	'comment',
	'c',
	'highlight',
	'comment_italic',
	'ci',
	'comment_box',
	'cb'
]);

export function isCommentDirective(name: string): boolean {
	return commentDirectives.has(name);
}

export function chordProInlineTokens(value: string): ChordProInlineToken[] {
	const tokens: ChordProInlineToken[] = [];
	const brackets = /(?<!\\)\[([^\]\n]*)\]/g;
	let position = 0;
	for (const match of value.matchAll(brackets)) {
		const start = match.index;
		if (start > position) tokens.push({ kind: 'text', value: value.slice(position, start) });
		const content = match[1];
		tokens.push(
			content.startsWith('*')
				? { kind: 'annotation', value: content.slice(1) }
				: { kind: 'chord', value: content }
		);
		position = start + match[0].length;
	}
	if (position < value.length || tokens.length === 0)
		tokens.push({ kind: 'text', value: value.slice(position) });
	return tokens;
}
