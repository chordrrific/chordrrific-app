import { formatChordPro } from '#lib/core/chordpro-format.js';
import { canonicalSongKey } from '#lib/core/chord-notation.js';

export const metadataFields = [
	'title',
	'sorttitle',
	'subtitle',
	'artist',
	'sortartist',
	'composer',
	'lyricist',
	'album',
	'year',
	'key',
	'copyright',
	'capo'
] as const;
export type MetadataField = (typeof metadataFields)[number];
export type AssistantKind =
	| 'text'
	| 'chorus'
	| 'chorus-reference'
	| 'verse'
	| 'bridge'
	| 'comment'
	| 'transpose'
	| 'bis'
	| 'key'
	| 'capo'
	| 'manual';
export interface AssistantNode {
	id: string;
	kind: AssistantKind;
	breakBefore?: boolean;
	text?: string;
	label?: string;
	value?: string;
	style?: 'normal' | 'italic' | 'box';
	repeat?: string;
	children?: AssistantNode[];
	raw?: string;
	name?: string;
}
export function isAssistantCodeComment(node: AssistantNode): boolean {
	return node.kind === 'manual' && Boolean(node.raw?.startsWith('#'));
}
export interface AssistantSong {
	metadata: Record<MetadataField, string>;
	meta: { id: string; name: string; value: string }[];
	metadataOrder: (
		| { kind: 'field'; name: MetadataField }
		| { kind: 'meta'; id: string }
		| { kind: 'manual'; id: string }
	)[];
	body: AssistantNode[];
}

export type AssistantValidationCode =
	'emptyText' | 'emptyBis' | 'emptySection' | 'bisEnvironment' | 'emptyKey';
export interface AssistantValidationIssue {
	id: string;
	code: AssistantValidationCode;
}
export function validateAssistantSong(song: AssistantSong): AssistantValidationIssue[] {
	const issues: AssistantValidationIssue[] = [];
	function visit(nodes: AssistantNode[], parent: AssistantKind | null = null) {
		for (const node of nodes) {
			if (
				parent === 'bis' &&
				((node.kind === 'manual' &&
					/^(start|end)_of_[\w]+(?:-[\w!]+)?$/.test(canonicalDirective(node.name ?? ''))) ||
					node.kind === 'chorus' ||
					node.kind === 'verse' ||
					node.kind === 'bridge')
			)
				issues.push({ id: node.id, code: 'bisEnvironment' });
			if (node.kind === 'text' && !node.text?.trim())
				issues.push({ id: node.id, code: 'emptyText' });
			if (node.kind === 'key' && !node.value?.trim())
				issues.push({ id: node.id, code: 'emptyKey' });
			if (
				node.kind === 'bis' &&
				!node.children?.some((child) => child.kind === 'text' && child.text?.trim())
			)
				issues.push({ id: node.id, code: 'emptyBis' });
			if (['chorus', 'verse', 'bridge'].includes(node.kind) && !node.children?.length)
				issues.push({ id: node.id, code: 'emptySection' });
			if (node.children) visit(node.children, node.kind);
		}
	}
	visit(song.body);
	return issues;
}

export function assistantLabelKind(kind: AssistantKind): boolean {
	return (
		kind === 'chorus' ||
		kind === 'chorus-reference' ||
		kind === 'verse' ||
		kind === 'bridge' ||
		kind === 'bis'
	);
}
export function assistantSongLabels(song: AssistantSong): string[] {
	const labels = new Map<string, string>();
	function visit(nodes: AssistantNode[]) {
		for (const node of nodes) {
			const label = node.label?.trim();
			if (label && assistantLabelKind(node.kind))
				labels.set(label.toLocaleLowerCase(), labels.get(label.toLocaleLowerCase()) ?? label);
			if (node.children) visit(node.children);
		}
	}
	visit(song.body);
	return [...labels.values()].sort((a, b) => a.localeCompare(b));
}
export function canInsertAssistantNode(
	kind: AssistantKind,
	parent: AssistantKind | null,
	bisDepth: number
): boolean {
	if (kind === 'manual') return parent === null;
	if (parent === null) return true;
	if (parent === 'comment') return kind === 'text';
	if (parent === 'bis')
		return kind === 'text' || kind === 'comment' || (kind === 'bis' && bisDepth < 2);
	if (parent === 'verse' || parent === 'chorus' || parent === 'bridge')
		return kind === 'text' || kind === 'key' || (kind === 'bis' && bisDepth < 2);
	return false;
}

export function assistantSongKeyBeforeNode(song: AssistantSong, id: string): string {
	let key = song.metadata.key;
	function visit(nodes: AssistantNode[]): boolean {
		for (const node of nodes) {
			if (node.id === id) return true;
			if (node.kind === 'key' && node.value) key = node.value;
			if (node.children && visit(node.children)) return true;
		}
		return false;
	}
	visit(song.body);
	return key;
}
export const assistantTextWrapperKinds = ['chorus', 'verse', 'bridge', 'comment', 'bis'] as const;
export function canWrapAssistantText(
	node: AssistantNode,
	kind: AssistantKind,
	parent: AssistantKind | null,
	bisDepth: number
): boolean {
	if (
		node.kind !== 'text' ||
		!(assistantTextWrapperKinds as readonly AssistantKind[]).includes(kind)
	)
		return false;
	if (kind === 'comment' && node.text?.includes('\n')) return false;
	if (parent === null) return true;
	return (
		kind === 'bis' &&
		(parent === 'chorus' || parent === 'verse' || parent === 'bridge' || parent === 'bis') &&
		bisDepth < 2
	);
}
export function wrapAssistantText(
	node: AssistantNode,
	kind: (typeof assistantTextWrapperKinds)[number]
): AssistantNode {
	const wrapper = newAssistantNode(kind);
	wrapper.children = [node];
	return wrapper;
}
function maxBisDepth(nodes: AssistantNode[]): number {
	return Math.max(
		0,
		...nodes.map((node) => (node.kind === 'bis' ? 1 : 0) + maxBisDepth(node.children ?? []))
	);
}
interface AssistantNodeLocation {
	list: AssistantNode[];
	index: number;
	parent: AssistantKind | null;
	bisDepth: number;
}
function assistantNodeLocation(
	list: AssistantNode[],
	id: string,
	parent: AssistantKind | null = null,
	bisDepth = 0
): AssistantNodeLocation | null {
	for (let index = 0; index < list.length; index++) {
		const node = list[index];
		if (node.id === id) return { list, index, parent, bisDepth };
		if (node.children) {
			const found = assistantNodeLocation(
				node.children,
				id,
				node.kind,
				bisDepth + (node.kind === 'bis' ? 1 : 0)
			);
			if (found) return found;
		}
	}
	return null;
}
function containsAssistantNode(node: AssistantNode, id: string): boolean {
	return (
		node.children?.some((child) => child.id === id || containsAssistantNode(child, id)) ?? false
	);
}
function canPlaceAssistantNode(
	node: AssistantNode,
	source: AssistantNodeLocation,
	destination: AssistantNodeLocation
): boolean {
	if (node.kind === 'manual')
		return destination.parent === null || source.list === destination.list;
	if (destination.bisDepth + maxBisDepth([node]) > 2) return false;
	return canInsertAssistantNode(node.kind, destination.parent, destination.bisDepth);
}
function movableLocations(
	song: AssistantSong,
	id: string,
	parentId: string | null,
	index: number
): { source: AssistantNodeLocation; destination: AssistantNodeLocation } | null {
	const source = assistantNodeLocation(song.body, id);
	if (!source) return null;
	const node = source.list[source.index];
	if (isAssistantCodeComment(node)) return null;
	let destination: AssistantNodeLocation;
	if (parentId === null) destination = { list: song.body, index, parent: null, bisDepth: 0 };
	else {
		const location = assistantNodeLocation(song.body, parentId);
		if (!location || id === parentId || containsAssistantNode(node, parentId)) return null;
		const parent = location.list[location.index];
		if (!parent.children) return null;
		destination = {
			list: parent.children,
			index,
			parent: parent.kind,
			bisDepth: location.bisDepth + (parent.kind === 'bis' ? 1 : 0)
		};
	}
	if (
		!Number.isInteger(index) ||
		index < 0 ||
		index > destination.list.length ||
		!canPlaceAssistantNode(node, source, destination)
	)
		return null;
	return { source, destination };
}
export function canMoveAssistantNodeToSlot(
	song: AssistantSong,
	id: string,
	parentId: string | null,
	index: number
): boolean {
	return movableLocations(song, id, parentId, index) !== null;
}
export function moveAssistantNodeToSlot(
	song: AssistantSong,
	id: string,
	parentId: string | null,
	index: number
): boolean {
	const locations = movableLocations(song, id, parentId, index);
	if (!locations) return false;
	const { source, destination } = locations;
	const [node] = source.list.splice(source.index, 1);
	destination.list.splice(
		source.list === destination.list && source.index < index ? index - 1 : index,
		0,
		node
	);
	return true;
}
function swappableLocations(
	song: AssistantSong,
	sourceId: string,
	targetId: string
): { source: AssistantNodeLocation; target: AssistantNodeLocation } | null {
	if (sourceId === targetId) return null;
	if (
		song.metadataOrder.some(
			(item) => item.kind === 'manual' && (item.id === sourceId || item.id === targetId)
		)
	)
		return null;
	const source = assistantNodeLocation(song.body, sourceId);
	const target = assistantNodeLocation(song.body, targetId);
	if (!source || !target) return null;
	const sourceNode = source.list[source.index];
	const targetNode = target.list[target.index];
	if (
		containsAssistantNode(sourceNode, targetId) ||
		containsAssistantNode(targetNode, sourceId) ||
		!canPlaceAssistantNode(sourceNode, source, target) ||
		!canPlaceAssistantNode(targetNode, target, source)
	)
		return null;
	return { source, target };
}
export function canSwapAssistantNodes(
	song: AssistantSong,
	sourceId: string,
	targetId: string
): boolean {
	return swappableLocations(song, sourceId, targetId) !== null;
}
export function swapAssistantNodes(
	song: AssistantSong,
	sourceId: string,
	targetId: string
): boolean {
	const locations = swappableLocations(song, sourceId, targetId);
	if (!locations) return false;
	const { source, target } = locations;
	const sourceNode = source.list[source.index];
	source.list[source.index] = target.list[target.index];
	target.list[target.index] = sourceNode;
	return true;
}
export function canReplaceAssistantNode(
	node: AssistantNode,
	kind: AssistantKind,
	parent: AssistantKind | null,
	bisDepth: number,
	siblings: AssistantNode[]
): boolean {
	if (kind === 'manual') return false;
	if (node.label?.trim() && !assistantLabelKind(kind)) return false;
	if (
		node.kind === 'text' &&
		node.text &&
		kind !== 'text' &&
		!['comment', 'bis', 'chorus', 'verse', 'bridge'].includes(kind)
	)
		return false;
	if (parent === 'comment' && kind !== 'text') return false;
	if (!canInsertAssistantNode(kind, parent, bisDepth)) return false;
	if (
		parent === 'bis' &&
		node.kind === 'text' &&
		kind !== 'text' &&
		siblings.filter((sibling) => sibling.kind === 'text').length <= 1
	)
		return false;
	const children = node.children ?? [];
	if (!children.length) return true;
	if (kind === 'comment')
		return children.length <= 1 && children.every((child) => child.kind === 'text');
	if (kind === 'chorus' || kind === 'verse' || kind === 'bridge')
		return bisDepth + maxBisDepth(children) <= 2;
	if (
		kind !== 'bis' ||
		!children.every(
			(child) => child.kind === 'text' || child.kind === 'bis' || child.kind === 'comment'
		)
	)
		return false;
	if (kind === 'bis' && !children.some((child) => child.kind === 'text')) return false;
	return bisDepth + (kind === 'bis' ? 1 : 0) + maxBisDepth(children) <= 2;
}
export function replaceAssistantNode(node: AssistantNode, kind: AssistantKind): AssistantNode {
	const replacement = newAssistantNode(kind);
	replacement.id = node.id;
	if (assistantLabelKind(kind)) replacement.label = node.label ?? '';
	if (node.children?.length && replacement.children) replacement.children = node.children;
	else if (node.kind === 'text' && node.text && replacement.children)
		replacement.children = [{ ...node, id: assistantId() }];
	return replacement;
}

let nextId = 0;
export function assistantId(): string {
	return `assistant-${++nextId}`;
}
function copyAssistantNode(node: AssistantNode): AssistantNode {
	return {
		...node,
		id: assistantId(),
		...(node.children ? { children: node.children.map(copyAssistantNode) } : {})
	};
}
export function duplicateAssistantNode(
	song: AssistantSong,
	siblings: AssistantNode[],
	index: number
): AssistantNode | null {
	const original = siblings[index];
	if (!original) return null;
	const copy = copyAssistantNode(original);
	if (copy.kind === 'text') copy.breakBefore = true;
	siblings.splice(index + 1, 0, copy);
	const headerIndex = song.metadataOrder.findIndex(
		(item) => item.kind === 'manual' && item.id === original.id
	);
	if (headerIndex >= 0)
		song.metadataOrder.splice(headerIndex + 1, 0, { kind: 'manual', id: copy.id });
	return copy;
}
export function emptyAssistantSong(): AssistantSong {
	return {
		metadata: Object.fromEntries(metadataFields.map((name) => [name, ''])) as Record<
			MetadataField,
			string
		>,
		meta: [],
		metadataOrder: [],
		body: []
	};
}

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
export function canonicalDirective(name: string): string {
	return aliases[name.toLowerCase()] ?? name.toLowerCase();
}
const opening: Record<string, AssistantKind> = {
	start_of_chorus: 'chorus',
	start_of_verse: 'verse',
	start_of_bridge: 'bridge',
	x_chordrrific_start_of_bis: 'bis'
};
const closing: Record<string, AssistantKind> = {
	end_of_chorus: 'chorus',
	end_of_verse: 'verse',
	end_of_bridge: 'bridge',
	x_chordrrific_end_of_bis: 'bis'
};
type ParsedLine = { name: string; value: string; rawName: string };
function directiveLine(line: string): ParsedLine | null {
	const match = /^\s*\{([A-Za-z_][\w-]*)(?:\s*:\s*|\s+)?(.*)\}\s*$/.exec(line);
	return match ? { name: canonicalDirective(match[1]), rawName: match[1], value: match[2] } : null;
}
function unescapeText(text: string): string {
	return text.replaceAll('\\{', '{');
}
function unescapeLyricLine(line: string): string {
	return unescapeText(line.replace(/^\\#/, '#'));
}
function escapeText(text: string): string {
	return text.replace(/(?<!\\)\{(?=[A-Za-z_][\w-]*(?:\s|:|\}))/g, '\\{').replace(/^#/gm, '\\#');
}
export function formatAssistantTextFragment(text: string, songKey = ''): string {
	const title = '{title: __fragment__}';
	const key = canonicalSongKey(songKey);
	const header = `${title}${key ? `\n{key: ${key}}` : ''}`;
	const formatted = formatChordPro(`${header}\n${escapeText(text)}`);
	if (!formatted.startsWith(title)) throw new Error('Fragment formatting lost its title');
	const lines = formatted.split('\n');
	while (lines[0] === title || (key && lines[0] === `{key: ${key}}`)) lines.shift();
	if (lines[0] === '') lines.shift();
	return lines.map(unescapeLyricLine).join('\n');
}
function attribute(value: string, name: string): string {
	const match = new RegExp(`(?:^|\\s)${name}=(?:"([^"]*)"|'([^']*)'|([^\\s]+))`).exec(value);
	return match?.[1] ?? match?.[2] ?? match?.[3] ?? '';
}
function labelOf(value: string): string {
	const explicit = attribute(value, 'label');
	return explicit || (!/(?:^|\s)[\w-]+\s*=/.test(value) ? value.trim() : '');
}
function plainNode(kind: AssistantKind, extras: Partial<AssistantNode> = {}): AssistantNode {
	return { id: assistantId(), kind, ...extras };
}
export function newAssistantNode(kind: AssistantKind): AssistantNode {
	if (kind === 'text') return plainNode(kind, { text: '' });
	if (kind === 'comment')
		return plainNode(kind, { style: 'normal', children: [newAssistantNode('text')] });
	if (kind === 'bis')
		return plainNode(kind, { label: '', repeat: '', children: [newAssistantNode('text')] });
	if (kind === 'chorus' || kind === 'verse' || kind === 'bridge')
		return plainNode(kind, { label: '', children: [newAssistantNode('text')] });
	if (kind === 'transpose' || kind === 'key' || kind === 'capo')
		return plainNode(kind, { value: kind === 'capo' ? '0' : '' });
	return plainNode(kind, { label: '' });
}

export function parseAssistantSong(content: string): AssistantSong {
	const song = emptyAssistantSong();
	const lines = content.replace(/\r\n?/g, '\n').split('\n');
	let section: AssistantNode | null = null;
	const bisStack: AssistantNode[] = [];
	const textBreaks = new WeakSet<AssistantNode[]>();
	let inHeader = true;
	const target = () => bisStack.at(-1)?.children ?? section?.children ?? song.body;
	function addText(line: string) {
		const list = target();
		if (!line.trim()) {
			if (list.at(-1)?.kind === 'text') textBreaks.add(list);
			return;
		}
		const last = list.at(-1);
		if (last?.kind === 'text' && !textBreaks.has(list))
			last.text = `${last.text ?? ''}\n${unescapeLyricLine(line)}`;
		else
			list.push(
				plainNode('text', { text: unescapeLyricLine(line), breakBefore: textBreaks.has(list) })
			);
		textBreaks.delete(list);
	}
	for (let lineIndex = 0; lineIndex < lines.length; lineIndex++) {
		const line = lines[lineIndex];
		if (line.startsWith('#')) {
			const node = plainNode('manual', { name: '#', raw: line });
			if (inHeader) {
				song.body.push(node);
				song.metadataOrder.push({ kind: 'manual', id: node.id });
			} else target().push(node);
			continue;
		}
		const directive = directiveLine(line);
		if (inHeader && directive && (metadataFields as readonly string[]).includes(directive.name)) {
			const key = directive.name as MetadataField;
			if (!song.metadataOrder.some((item) => item.kind === 'field' && item.name === key)) {
				song.metadata[key] = directive.value;
				song.metadataOrder.push({ kind: 'field', name: key });
			} else {
				const node = plainNode('manual', { name: directive.rawName, raw: line });
				song.body.push(node);
				song.metadataOrder.push({ kind: 'manual', id: node.id });
			}
			continue;
		}
		if (inHeader && directive?.name === 'meta') {
			const match = /^([\p{L}\p{N}_.-]+)(?:\s+|:\s*)(.*)$/u.exec(directive.value);
			if (match) {
				const id = assistantId();
				song.meta.push({ id, name: match[1], value: match[2] });
				song.metadataOrder.push({ kind: 'meta', id });
			} else song.body.push(plainNode('manual', { name: 'meta', raw: line }));
			continue;
		}
		if (inHeader && !line.trim()) continue;
		if (
			inHeader &&
			directive &&
			!opening[directive.name] &&
			!closing[directive.name] &&
			!['chorus', 'comment', 'comment_italic', 'comment_box', 'transpose'].includes(directive.name)
		) {
			song.body.push(plainNode('manual', { name: directive.rawName, raw: line }));
			continue;
		}
		inHeader = false;
		if (!directive) {
			if (
				!line.trim() &&
				target() === song.body &&
				directiveLine(lines.slice(lineIndex + 1).find((next) => next.trim()) ?? '')
			)
				continue;
			addText(line);
			continue;
		}
		if (opening[directive.name]) {
			const kind = opening[directive.name];
			if (kind === 'bis') {
				if (bisStack.length >= 2) {
					target().push(plainNode('manual', { name: directive.rawName, raw: line }));
					continue;
				}
				const node = plainNode('bis', {
					label: labelOf(directive.value),
					repeat: attribute(directive.value, 'repeat'),
					children: []
				});
				target().push(node);
				bisStack.push(node);
			} else if (!bisStack.length) {
				const node = plainNode(kind, { label: labelOf(directive.value), children: [] });
				song.body.push(node);
				section = node;
			} else target().push(plainNode('manual', { name: directive.rawName, raw: line }));
			continue;
		}
		if (closing[directive.name]) {
			if (directive.name === 'x_chordrrific_end_of_bis' && bisStack.length) {
				bisStack.pop();
			} else if (section?.kind === closing[directive.name] && !bisStack.length) section = null;
			else target().push(plainNode('manual', { name: directive.rawName, raw: line }));
			continue;
		}
		if (directive.name === 'chorus' && !bisStack.length) {
			section = null;
			song.body.push(plainNode('chorus-reference', { label: labelOf(directive.value) }));
			continue;
		}
		if (['comment', 'comment_italic', 'comment_box'].includes(directive.name)) {
			const style =
				directive.name === 'comment_box'
					? 'box'
					: directive.name === 'comment_italic'
						? 'italic'
						: 'normal';
			const node = plainNode('comment', {
				style,
				children: directive.value
					? [plainNode('text', { text: unescapeText(directive.value) })]
					: []
			});
			target().push(node);
			continue;
		}
		if (['transpose', 'key', 'capo'].includes(directive.name) && !bisStack.length) {
			const node = plainNode(directive.name as AssistantKind, { value: directive.value });
			if (section) section.children!.push(node);
			else song.body.push(node);
			continue;
		}
		target().push(plainNode('manual', { name: directive.rawName, raw: line }));
	}
	while (song.body.at(-1)?.kind === 'text' && !song.body.at(-1)?.text?.trim()) song.body.pop();
	return song;
}

function safeAttribute(value: string): string {
	return value.replaceAll('"', '&quot;');
}
function serializeNodes(nodes: AssistantNode[], depth = 0, separateBlocks = false): string[] {
	const result: string[] = [];
	for (let index = 0; index < nodes.length; index++) {
		const node = nodes[index];
		if (node.kind === 'capo' && (!node.value || node.value === '0')) continue;
		if (separateBlocks && result.length && result.at(-1) !== '') result.push('');
		if (node.kind === 'manual') {
			result.push(node.raw ?? '');
			continue;
		}
		if (node.kind === 'text') {
			if (node.breakBefore && result.length && result.at(-1) !== '') result.push('');
			result.push(escapeText(node.text ?? ''));
			continue;
		}
		if (node.kind === 'transpose') {
			const value = node.value?.trim() ?? '';
			result.push(value ? `{transpose: ${value}}` : '{transpose}');
			continue;
		}
		if (node.kind === 'key' || node.kind === 'capo') {
			result.push(`{${node.kind}: ${node.value ?? ''}}`);
			continue;
		}
		if (node.kind === 'chorus-reference') {
			result.push(`{chorus${node.label ? ` label="${safeAttribute(node.label)}"` : ''}}`);
			continue;
		}
		if (node.kind === 'comment') {
			const name =
				node.style === 'box'
					? 'comment_box'
					: node.style === 'italic'
						? 'comment_italic'
						: 'comment';
			result.push(`{${name}: ${node.children?.[0]?.text ?? ''}}`);
			continue;
		}
		if (node.kind === 'bis') {
			if (depth >= 2) continue;
			const attributes = [
				node.repeat ? `repeat="${safeAttribute(node.repeat)}"` : '',
				node.label ? `label="${safeAttribute(node.label)}"` : ''
			]
				.filter(Boolean)
				.join(' ');
			result.push(`{x_chordrrific_start_of_bis${attributes ? ` ${attributes}` : ''}}`);
			result.push(...serializeNodes(node.children ?? [], depth + 1));
			result.push('{x_chordrrific_end_of_bis}');
			continue;
		}
		const name = node.kind === 'chorus' ? 'chorus' : node.kind;
		result.push(`{start_of_${name}${node.label ? ` label="${safeAttribute(node.label)}"` : ''}}`);
		result.push(...serializeNodes(node.children ?? [], depth));
		result.push(`{end_of_${name}}`);
	}
	return result;
}
export function serializeAssistantSong(song: AssistantSong): string {
	const lines: string[] = [];
	const fields = new Set<MetadataField>();
	const metas = new Set<string>();
	const manuals = new Set<string>();
	for (const item of song.metadataOrder) {
		if (item.kind === 'field') {
			fields.add(item.name);
			const value = song.metadata[item.name].trim();
			if (value) lines.push(`{${item.name}: ${value}}`);
		} else if (item.kind === 'meta') {
			metas.add(item.id);
			const value = song.meta.find((meta) => meta.id === item.id);
			if (value?.name.trim()) lines.push(`{meta: ${value.name.trim()} ${value.value}}`);
		} else {
			const value = song.body.find((node) => node.id === item.id);
			if (value) {
				manuals.add(item.id);
				lines.push(value.raw ?? '');
			}
		}
	}
	for (const field of metadataFields)
		if (!fields.has(field) && song.metadata[field].trim())
			lines.push(`{${field}: ${song.metadata[field].trim()}}`);
	for (const item of song.meta)
		if (!metas.has(item.id) && item.name.trim())
			lines.push(`{meta: ${item.name.trim()} ${item.value}}`);
	const body = serializeNodes(
		song.body.filter((node) => !manuals.has(node.id)),
		0,
		true
	);
	if (lines.length && body.length) lines.push('');
	lines.push(...body);
	return lines
		.join('\n')
		.replace(/\n{3,}/g, '\n\n')
		.trimEnd();
}

export function normalizeSongForSave(content: string): string {
	return formatChordPro(content);
}
