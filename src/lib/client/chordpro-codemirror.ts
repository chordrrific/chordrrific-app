import {
	autocompletion,
	closeCompletion,
	startCompletion,
	type Completion,
	type CompletionContext
} from '@codemirror/autocomplete';
import { redo, redoDepth, undo, undoDepth } from '@codemirror/commands';
import { Compartment, EditorState, StateEffect, Prec } from '@codemirror/state';
import {
	Decoration,
	EditorView,
	GutterMarker,
	ViewPlugin,
	gutter,
	keymap,
	type Command,
	type DecorationSet,
	type ViewUpdate
} from '@codemirror/view';
import { minimalSetup } from 'codemirror';
import * as chordSheetLibrary from 'chordsheetjs';
import type { Notation } from '#lib/core/viewer-preferences.js';
import type { MinorChordDisplaySuffix } from '#lib/core/user-preferences.js';
import { assistantChordPreviews } from './assistant-chord-preview.js';
import {
	editorDragScrollSpeed,
	editorTouchGestureMode,
	isEditorDoubleTap,
	type EditorTap,
	type EditorTouchGestureMode
} from './editor-drag-scroll.js';
import { chordProWrapIndicators } from './chordpro-wrap-indicators.js';
import {
	chordCompletionContext,
	chordReplacement,
	chordSuggestions,
	defaultChordCompletionConfig,
	type ChordCompletionConfig
} from './chord-completion.js';
import {
	availableParameters,
	directiveDefinition,
	directiveNames,
	environmentIdentity,
	insertDirective,
	matchingEnvironments,
	scanDirectives,
	suggestedClosingDirective,
	tabDestination,
	wrapEnvironment,
	type DirectiveToken
} from './chordpro-language.js';
import {
	assistantCursorTarget,
	assistantInlineTokens,
	assistantInsertionPoint,
	assistantSelectableTokens,
	moveAssistantInlineToken,
	moveSelectedAssistantInlineToken,
	type AssistantInlineToken
} from './assistant-inline-tokens.js';
import {
	deleteSelectedTextLines,
	moveDirectiveToLine,
	moveSelectedTextLines,
	placeSelectedTextLines,
	removeSelectedTextToken
} from './text-line-selection.js';

export type AssistantTextInteractionMode = 'text' | 'select';
export interface AssistantTokenDragState {
	text: string;
	x: number;
	y: number;
	edge: 'bottom' | null;
}

export interface ChordProEditorController {
	undo(): void;
	redo(): void;
	setValue(value: string): void;
	setLabel(label: string): void;
	setChordCompletionConfig(config: ChordCompletionConfig): void;
	setChordPreview(
		notation: Notation,
		songKey: string,
		minorChordDisplaySuffix?: MinorChordDisplaySuffix
	): void;
	insert(text: string, cursorOffset?: number): void;
	moveCursor(direction: -1 | 1, unit: 'character' | 'word'): void;
	setInteractionMode(mode: AssistantTextInteractionMode): void;
	getCursor(): number;
	setCursor(position: number): void;
	insertAt(text: string, position: number, cursorOffset?: number): void;
	showChordCompletion(): void;
	previewInsertionAt(x: number, y: number): number | null;
	clearInsertionPreview(): void;
	focus(): void;
	destroy(): void;
}

export interface ChordProEditorOptions {
	onHistoryChange?: (state: { canUndo: boolean; canRedo: boolean }) => void;
	initialCursor?: number;
	autoFocus?: boolean;
	fragment?: boolean;
	interactionMode?: AssistantTextInteractionMode;
	onInteractionModeChange?: (mode: AssistantTextInteractionMode) => void;
	onTokenDrag?: (state: AssistantTokenDragState | null) => void;
	getTrashZone?: () => HTMLElement | undefined;
	chordPreview?: {
		notation: Notation;
		songKey: string;
		minorChordDisplaySuffix?: MinorChordDisplaySuffix;
	};
}

const hoveredDirective = StateEffect.define<number | null>();

function findToken(
	tokens: readonly DirectiveToken[],
	position: number | null
): DirectiveToken | null {
	if (position === null) return null;
	return tokens.find((token) => position >= token.from && position <= token.to) ?? null;
}

function mark(from: number, to: number, className: string) {
	return Decoration.mark({ class: className }).range(from, to);
}

function editorDecorations(
	content: string,
	tokens: readonly DirectiveToken[],
	cursor: number,
	hovered: number | null
): DecorationSet {
	const pairs = matchingEnvironments(tokens);
	const selected = tokens.find((token) => token.from === hovered) ?? findToken(tokens, cursor);
	const matching = selected ? pairs.get(selected.from) : undefined;
	const marks = [];

	for (const token of tokens) {
		marks.push(mark(token.from, token.to, 'cm-chordpro-directive'));
		if (token.from === selected?.from || token.from === matching) {
			marks.push(mark(token.from, token.to, 'cm-chordpro-environment-match'));
		}
		const body = content.slice(token.bodyFrom, token.to - (token.closed ? 1 : 0));
		const colon = body.indexOf(':');
		if (colon >= 0 && token.bodyFrom + colon + 1 < token.to - (token.closed ? 1 : 0)) {
			marks.push(
				mark(token.bodyFrom + colon + 1, token.to - (token.closed ? 1 : 0), 'cm-chordpro-value')
			);
		}
		for (const attribute of body.matchAll(
			/(?:^|\s)([A-Za-z][\w-]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s}]*))/g
		)) {
			const nameFrom = token.bodyFrom + attribute.index + attribute[0].indexOf(attribute[1]);
			marks.push(mark(nameFrom, nameFrom + attribute[1].length, 'cm-chordpro-parameter'));
			const equals = attribute[0].indexOf('=');
			const valueFrom = token.bodyFrom + attribute.index + equals + 1;
			const valueTo = token.bodyFrom + attribute.index + attribute[0].length;
			if (valueFrom < valueTo) marks.push(mark(valueFrom, valueTo, 'cm-chordpro-value'));
		}
		const definition = directiveDefinition(token.name);
		if (definition?.name === 'define' || definition?.name === 'chord') {
			for (const parameter of body.matchAll(/(?:^|\s)([A-Za-z][\w-]*)(?=\s)/g)) {
				if (!definition.parameters?.includes(parameter[1])) continue;
				const from = token.bodyFrom + parameter.index + parameter[0].indexOf(parameter[1]);
				marks.push(mark(from, from + parameter[1].length, 'cm-chordpro-parameter'));
			}
		} else if (definition?.name === 'meta') {
			const name = /^:\s*([A-Za-z][\w-]*)/.exec(body);
			if (name) {
				const from = token.bodyFrom + name[0].indexOf(name[1]);
				marks.push(mark(from, from + name[1].length, 'cm-chordpro-parameter'));
			}
		}
	}

	for (const chord of content.matchAll(/\[[^\]\r\n]*\]/g)) {
		const from = chord.index;
		if (tokens.some((token) => from >= token.from && from < token.to)) continue;
		marks.push(mark(from, from + chord[0].length, 'cm-chordpro-chord'));
	}
	return Decoration.set(marks, true);
}

const highlighting = ViewPlugin.fromClass(
	class {
		decorations: DecorationSet;
		tokens: DirectiveToken[];
		hovered: number | null = null;
		constructor(view: EditorView) {
			this.tokens = scanDirectives(view.state.doc.toString());
			this.decorations = editorDecorations(
				view.state.doc.toString(),
				this.tokens,
				view.state.selection.main.head,
				null
			);
		}
		update(update: ViewUpdate) {
			if (update.docChanged) this.tokens = scanDirectives(update.state.doc.toString());
			for (const effect of update.transactions.flatMap((transaction) => transaction.effects)) {
				if (effect.is(hoveredDirective)) this.hovered = effect.value;
			}
			if (
				update.docChanged ||
				update.selectionSet ||
				update.viewportChanged ||
				update.transactions.some((transaction) =>
					transaction.effects.some((effect) => effect.is(hoveredDirective))
				)
			) {
				this.decorations = editorDecorations(
					update.state.doc.toString(),
					this.tokens,
					update.state.selection.main.head,
					this.hovered
				);
			}
		}
	},
	{
		decorations: (plugin) => plugin.decorations,
		eventHandlers: {
			mousemove(event, view) {
				const position = view.posAtCoords({ x: event.clientX, y: event.clientY });
				const hovered = findToken(this.tokens, position)?.from ?? null;
				if (hovered !== this.hovered) view.dispatch({ effects: hoveredDirective.of(hovered) });
			},
			mouseleave(_event, view) {
				if (this.hovered !== null) view.dispatch({ effects: hoveredDirective.of(null) });
			}
		}
	}
);

export function createChordProEditor(
	host: HTMLElement,
	initialValue: string,
	onChange: (value: string) => void,
	label: string,
	chordConfig: ChordCompletionConfig = defaultChordCompletionConfig,
	options: ChordProEditorOptions = {}
): ChordProEditorController {
	let wrapSelection: { from: number; to: number } | null = null;
	let pendingTab: { openingFrom: number; target: number } | null = null;
	let currentChordConfig = chordConfig;
	let previewNotation = options.chordPreview?.notation ?? 'hidden';
	let previewSongKey = options.chordPreview?.songKey ?? '';
	let previewMinorChordDisplaySuffix = options.chordPreview?.minorChordDisplaySuffix ?? 'm';
	let interactionMode = options.interactionMode ?? 'text';
	const interactionCompartment = new Compartment();
	let selectedLines = new Set<number>();
	const selectedLinesChanged = StateEffect.define<void>();
	class LineDot extends GutterMarker {
		constructor(readonly active: boolean) {
			super();
		}
		toDOM() {
			const dot = document.createElement('span');
			dot.className = this.active ? 'cm-line-select-dot active' : 'cm-line-select-dot';
			dot.textContent = '●';
			return dot;
		}
	}
	const unselectedDot = new LineDot(false);
	const selectedDot = new LineDot(true);
	const lineHighlights = ViewPlugin.fromClass(
		class {
			decorations: DecorationSet;
			constructor(view: EditorView) {
				this.decorations = this.scan(view);
			}
			scan(view: EditorView): DecorationSet {
				if (interactionMode !== 'select') return Decoration.none;
				return Decoration.set(
					[...selectedLines]
						.sort((a, b) => a - b)
						.filter((index) => index < view.state.doc.lines)
						.map((index) =>
							Decoration.line({ class: 'cm-selected-text-line' }).range(
								view.state.doc.line(index + 1).from
							)
						)
				);
			}
			update(update: ViewUpdate) {
				if (
					update.docChanged ||
					update.transactions.some((transaction) =>
						transaction.effects.some((effect) => effect.is(selectedLinesChanged))
					)
				)
					this.decorations = this.scan(update.view);
			}
		},
		{ decorations: (plugin) => plugin.decorations }
	);
	const previewChanged = StateEffect.define<void>();
	const assistantTokenHighlight = ViewPlugin.fromClass(
		class {
			decorations: DecorationSet;
			constructor(view: EditorView) {
				this.decorations = this.scan(view);
			}
			scan(view: EditorView): DecorationSet {
				const content = view.state.doc.toString();
				const previews = new Map(
					assistantChordPreviews(
						content,
						previewNotation,
						previewSongKey,
						chordSheetLibrary,
						previewMinorChordDisplaySuffix
					).map((preview) => [preview.from, preview.label])
				);
				return Decoration.set(
					assistantInlineTokens(content).map((token) => {
						const label = previews.get(token.from);
						return Decoration.mark({
							class: label ? 'cm-assistant-token cm-assistant-chord-preview' : 'cm-assistant-token',
							...(label ? { attributes: { 'data-chord-preview': label } } : {})
						}).range(token.from, token.to);
					}),
					true
				);
			}
			update(update: ViewUpdate) {
				if (
					update.docChanged ||
					update.transactions.some((transaction) =>
						transaction.effects.some((effect) => effect.is(previewChanged))
					)
				)
					this.decorations = this.scan(update.view);
			}
		},
		{ decorations: (plugin) => plugin.decorations }
	);
	let activePointer: {
		id: number;
		token: AssistantInlineToken | null;
		startX: number;
		startY: number;
		dragging: boolean;
	} | null = null;
	let lastSelectionTap: EditorTap | null = null;

	function makeDirectiveCompletion(
		name: string,
		braceFrom: number | null,
		context: CompletionContext,
		selection: { from: number; to: number } | null = null
	): Completion {
		return {
			label: name,
			type: environmentIdentity(name) ? 'keyword' : 'function',
			apply(view) {
				if (selection) {
					const wrapped = wrapEnvironment(
						view.state.doc.toString(),
						selection.from,
						selection.to,
						name
					);
					view.dispatch({
						changes: { from: wrapped.from, to: wrapped.to, insert: wrapped.text },
						selection: { anchor: wrapped.from + wrapped.text.length }
					});
					return;
				}
				const line = view.state.doc.lineAt(context.pos);
				const remaining = view.state.sliceDoc(context.pos, line.to);
				const suffix = braceFrom === null ? 0 : (/^[\w-]*/.exec(remaining)?.[0].length ?? 0);
				const hasBrace = remaining[suffix] === '}';
				const from = braceFrom ?? context.pos;
				const to = context.pos + suffix + (hasBrace ? 1 : 0);
				const inserted = insertDirective(name);
				view.dispatch({
					changes: { from, to, insert: inserted.text },
					selection: { anchor: from + inserted.cursor }
				});
				pendingTab =
					inserted.tabTarget === null
						? null
						: {
								openingFrom: from,
								target: from + inserted.tabTarget
							};
			}
		};
	}

	function completionSource(context: CompletionContext) {
		if (options.fragment) {
			const chordContext = chordCompletionContext(context.state.doc.toString(), context.pos);
			if (!chordContext) return null;
			const choices: Completion[] = chordSuggestions(chordContext.query, currentChordConfig).map(
				(chord) => ({
					label: chord.label,
					type: 'variable',
					apply(view) {
						const edit = chordReplacement(
							view.state.doc.toString(),
							context.pos,
							chordContext,
							chord.value
						);
						view.dispatch({
							changes: { from: edit.from, to: edit.to, insert: edit.text },
							selection: { anchor: edit.cursor }
						});
					}
				})
			);
			return choices.length
				? { from: chordContext.from + 1, options: choices, filter: false }
				: null;
		}
		const line = context.state.doc.lineAt(context.pos);
		if (line.text.startsWith('#')) return null;
		const before = line.text.slice(0, context.pos - line.from);
		const braceIndex = before.lastIndexOf('{');
		const inside = braceIndex >= 0 && !before.slice(braceIndex).includes('}');
		const braceFrom = inside ? line.from + braceIndex : null;
		const fragment = inside ? before.slice(braceIndex + 1) : '';
		const selection = wrapSelection;
		wrapSelection = null;

		if (selection) {
			const options = directiveNames('', null, true).map((name) =>
				makeDirectiveCompletion(name, null, context, selection)
			);
			return { from: context.pos, options, filter: false };
		}
		const chordContext = chordCompletionContext(context.state.doc.toString(), context.pos);
		if (chordContext) {
			const options: Completion[] = chordSuggestions(chordContext.query, currentChordConfig).map(
				(chord) => ({
					label: chord.label,
					type: 'variable',
					apply(view) {
						const edit = chordReplacement(
							view.state.doc.toString(),
							context.pos,
							chordContext,
							chord.value
						);
						view.dispatch({
							changes: { from: edit.from, to: edit.to, insert: edit.text },
							selection: { anchor: edit.cursor }
						});
					}
				})
			);
			return options.length ? { from: chordContext.from + 1, options, filter: false } : null;
		}

		const named = /^([A-Za-z_][\w-]*)(.*)$/.exec(fragment);
		if (inside && named) {
			const exact = directiveDefinition(named[1])?.name === named[1];
			const inBody = /^[:\s]/.test(named[2]) || (exact && context.explicit && named[2] === '');
			if (inBody) {
				const prefix = /([A-Za-z][\w-]*)?$/.exec(named[2])?.[1] ?? '';
				const body = named[2].slice(0, named[2].length - prefix.length);
				const options: Completion[] = availableParameters(named[1], body, prefix).map(
					(parameter) => ({
						label: parameter,
						type: 'property',
						apply(view) {
							const from = context.pos - prefix.length;
							const positional = named[1] === 'define' || named[1] === 'chord';
							const needsSeparator =
								named[2] === '' ? (named[1].startsWith('x_') ? ' ' : ': ') : '';
							const inserted = positional
								? `${needsSeparator}${parameter} `
								: `${needsSeparator}${parameter}=""`;
							view.dispatch({
								changes: { from, to: context.pos, insert: inserted },
								selection: { anchor: from + inserted.length - (positional ? 0 : 1) }
							});
						}
					})
				);
				return options.length
					? { from: context.pos - prefix.length, options, filter: false }
					: null;
			}
		}

		if (!inside && !context.explicit) return null;
		const query = inside ? fragment : '';
		if (inside && !/^[\w-]*$/.test(query)) return null;
		const closing = suggestedClosingDirective(
			scanDirectives(context.state.doc.toString()),
			context.pos
		);
		const directiveOptions = directiveNames(query, closing).map((name) =>
			makeDirectiveCompletion(name, braceFrom, context)
		);
		return directiveOptions.length
			? { from: inside ? braceFrom! + 1 : context.pos, options: directiveOptions, filter: false }
			: null;
	}
	function applySelectedLines(view: EditorView, next: { text: string; selected: number[] }) {
		const current = view.state.doc.toString();
		selectedLines = new Set(next.selected);
		view.dispatch({
			...(next.text !== current
				? { changes: { from: 0, to: current.length, insert: next.text } }
				: {}),
			effects: selectedLinesChanged.of(undefined)
		});
	}
	function moveLineSelection(view: EditorView, direction: -1 | 1): boolean {
		if (interactionMode !== 'select' || !selectedLines.size) return false;
		applySelectedLines(
			view,
			moveSelectedTextLines(view.state.doc.toString(), [...selectedLines], direction)
		);
		return true;
	}
	function deleteLineSelection(view: EditorView): boolean {
		if (interactionMode !== 'select' || !selectedLines.size) return false;
		const content = view.state.doc.toString();
		applySelectedLines(view, {
			text: deleteSelectedTextLines(content, [...selectedLines], !options.fragment),
			selected: []
		});
		return true;
	}
	function selectedToken(view: EditorView): AssistantInlineToken | null {
		const selection = view.state.selection.main;
		const tokens = assistantSelectableTokens(view.state.doc.toString());
		return (
			tokens.find((token) => token.from === selection.from && token.to === selection.to) ?? null
		);
	}
	function deleteTokenSelection(view: EditorView): boolean {
		if (interactionMode !== 'select') return false;
		const token = selectedToken(view);
		if (!token) return false;
		const content = view.state.doc.toString();
		const next = removeSelectedTextToken(content, token.from, token.to, !options.fragment);
		view.dispatch({
			changes: { from: 0, to: content.length, insert: next },
			selection: { anchor: Math.min(token.from, next.length) }
		});
		return true;
	}
	function moveTokenSelection(
		view: EditorView,
		direction: -1 | 1,
		unit: 'character' | 'word' | 'line'
	): boolean {
		if (interactionMode !== 'select') return false;
		const token = selectedToken(view);
		if (!token) return false;
		const content = view.state.doc.toString();
		const directive = token.text.startsWith('{');
		const line = view.state.doc.lineAt(token.from).number - 1;
		const moved = directive
			? moveDirectiveToLine(
					content,
					token.from,
					token.to,
					Math.max(0, Math.min(view.state.doc.lines, line + (direction < 0 ? -1 : 2)))
				)
			: unit === 'line'
				? moveAssistantInlineToken(
						content,
						token,
						view.state.doc.line(Math.max(1, Math.min(view.state.doc.lines, line + 1 + direction)))
							.from
					)
				: moveSelectedAssistantInlineToken(
						content,
						{ from: token.from, to: token.to },
						direction,
						unit
					);
		if (!moved) return false;
		view.dispatch({
			changes: { from: 0, to: content.length, insert: moved.text },
			selection: { anchor: moved.from, head: moved.to }
		});
		return true;
	}

	function runHistory(view: EditorView, action: Command): boolean {
		const inSelectionMode = interactionMode === 'select';
		if (inSelectionMode)
			view.dispatch({
				effects: interactionCompartment.reconfigure([
					EditorView.editable.of(false),
					EditorState.readOnly.of(false)
				])
			});
		let changed: boolean;
		try {
			changed = action(view);
		} finally {
			if (inSelectionMode)
				view.dispatch({
					effects: interactionCompartment.reconfigure([
						EditorView.editable.of(false),
						EditorState.readOnly.of(true)
					])
				});
		}
		if (changed) {
			selectedLines.clear();
			view.dispatch({ effects: selectedLinesChanged.of(undefined) });
			drawAssistantCaret();
			view.focus();
		}
		return true;
	}

	const view = new EditorView({
		state: EditorState.create({
			doc: initialValue,
			selection: { anchor: Math.max(0, Math.min(options.initialCursor ?? 0, initialValue.length)) },
			extensions: [
				minimalSetup,
				EditorView.lineWrapping,
				gutter({
					class: 'cm-line-selector',
					lineMarkerChange(update) {
						return (
							update.docChanged ||
							update.transactions.some((transaction) =>
								transaction.effects.some((effect) => effect.is(selectedLinesChanged))
							)
						);
					},
					lineMarker(view, line) {
						if (interactionMode !== 'select') return null;
						return selectedLines.has(view.state.doc.lineAt(line.from).number - 1)
							? selectedDot
							: unselectedDot;
					}
				}),
				lineHighlights,
				EditorView.contentAttributes.of({ 'aria-label': label }),
				interactionCompartment.of([
					EditorView.editable.of(interactionMode === 'text'),
					EditorState.readOnly.of(interactionMode !== 'text')
				]),
				Prec.highest(
					keymap.of([
						{ key: 'Mod-z', run: (view) => runHistory(view, undo) },
						{ key: 'Mod-Shift-z', run: (view) => runHistory(view, redo) },
						{ key: 'Mod-y', run: (view) => runHistory(view, redo) },
						{
							key: 'ArrowUp',
							run: (view) => moveLineSelection(view, -1) || moveTokenSelection(view, -1, 'line')
						},
						{
							key: 'ArrowDown',
							run: (view) => moveLineSelection(view, 1) || moveTokenSelection(view, 1, 'line')
						},
						{ key: 'ArrowLeft', run: (view) => moveTokenSelection(view, -1, 'character') },
						{ key: 'ArrowRight', run: (view) => moveTokenSelection(view, 1, 'character') },
						{
							key: 'Delete',
							run: (view) => deleteLineSelection(view) || deleteTokenSelection(view)
						},
						{
							key: 'Backspace',
							run: (view) => deleteLineSelection(view) || deleteTokenSelection(view)
						},
						{
							key: 'Tab',
							run(view) {
								if (!view.state.selection.main.empty) return false;
								const cursor = view.state.selection.main.head;
								if (pendingTab) {
									const openingLine = view.state.doc.lineAt(pendingTab.openingFrom);
									const closingBrace = view.state
										.sliceDoc(pendingTab.openingFrom, openingLine.to)
										.indexOf('}');
									if (
										closingBrace >= 0 &&
										cursor >= pendingTab.openingFrom &&
										cursor <= pendingTab.openingFrom + closingBrace
									) {
										view.dispatch({ selection: { anchor: pendingTab.target } });
										pendingTab = null;
										return true;
									}
									pendingTab = null;
								}
								const next = tabDestination(view.state.doc.toString(), cursor);
								if (next === null) return false;
								view.dispatch({ selection: { anchor: next } });
								return true;
							}
						}
					])
				),
				autocompletion({ override: [completionSource], activateOnTyping: true }),
				highlighting,
				assistantTokenHighlight,
				chordProWrapIndicators,
				EditorView.updateListener.of((update) => {
					options.onHistoryChange?.({
						canUndo: undoDepth(update.state) > 0,
						canRedo: redoDepth(update.state) > 0
					});
					if (update.docChanged) {
						if (pendingTab)
							pendingTab = {
								openingFrom: update.changes.mapPos(pendingTab.openingFrom, -1),
								target: update.changes.mapPos(pendingTab.target, 1)
							};
						onChange(update.state.doc.toString());
					}
				})
			]
		}),
		parent: host
	});
	view.contentDOM.setAttribute('inputmode', interactionMode === 'text' ? 'text' : 'none');
	view.contentDOM.setAttribute('tabindex', '0');
	view.dom.classList.toggle('cm-assistant-select', interactionMode === 'select');

	const assistantCaret = document.createElement('span');
	let dropPreview = false;
	if (assistantCaret) {
		assistantCaret.className = 'cm-assistant-caret';
		view.dom.style.position = 'relative';
		view.dom.append(assistantCaret);
	}
	let dragTarget: number | null = null;
	let dragPointer: { x: number; y: number } | null = null;
	let scrollFrame: number | null = null;
	let textTouchPointer: {
		id: number;
		anchor: number;
		startX: number;
		startY: number;
		lastY: number;
		startTime: number;
		startsOnDirective: boolean;
		mode: EditorTouchGestureMode;
	} | null = null;
	function touchSelectionPosition(x: number, y: number): number | null {
		const bounds = view.scrollDOM.getBoundingClientRect();
		return view.posAtCoords({
			x: Math.max(bounds.left + 1, Math.min(x, bounds.right - 1)),
			y: Math.max(bounds.top + 1, Math.min(y, bounds.bottom - 1))
		});
	}
	function stopDragScroll() {
		if (scrollFrame !== null) cancelAnimationFrame(scrollFrame);
		scrollFrame = null;
		dragPointer = null;
	}
	function trackDragScroll(x: number, y: number) {
		const bounds = view.scrollDOM.getBoundingClientRect();
		if (
			x < bounds.left ||
			x > bounds.right ||
			edgeAt(x, y) ||
			!editorDragScrollSpeed(y, bounds.top, bounds.bottom)
		) {
			stopDragScroll();
			return;
		}
		dragPointer = { x, y };
		if (scrollFrame === null) scrollFrame = requestAnimationFrame(scrollDraggedEditor);
	}
	function scrollDraggedEditor() {
		scrollFrame = null;
		if (!dragPointer) return;
		const { x, y } = dragPointer;
		const bounds = view.scrollDOM.getBoundingClientRect();
		const speed = editorDragScrollSpeed(y, bounds.top, bounds.bottom);
		if (!speed || x < bounds.left || x > bounds.right || edgeAt(x, y)) return;
		const before = view.scrollDOM.scrollTop;
		view.scrollDOM.scrollTop += speed;
		if (view.scrollDOM.scrollTop === before) return;
		if (linePointer?.dragging) {
			const line = beforeLineAtPointer(y);
			dragTarget =
				line < view.state.doc.lines ? view.state.doc.line(line + 1).from : view.state.doc.length;
		} else if (textTouchPointer?.mode === 'select') {
			const position = touchSelectionPosition(x, y);
			if (position !== null)
				view.dispatch({ selection: { anchor: textTouchPointer.anchor, head: position } });
		} else if (activePointer?.dragging && activePointer.token) {
			const position = view.posAtCoords({ x, y });
			if (position !== null)
				dragTarget = activePointer.token.text.startsWith('{')
					? beforeLineAtPointer(y) < view.state.doc.lines
						? view.state.doc.line(beforeLineAtPointer(y) + 1).from
						: view.state.doc.length
					: assistantInsertionPoint(view.state.doc.toString(), position);
		} else if (dropPreview) {
			const position = view.posAtCoords({ x, y });
			if (position !== null)
				dragTarget = assistantInsertionPoint(view.state.doc.toString(), position);
		}
		drawAssistantCaret();
		scrollFrame = requestAnimationFrame(scrollDraggedEditor);
	}
	let linePointer: {
		id: number;
		index: number;
		startY: number;
		selected: boolean;
		dragging: boolean;
	} | null = null;
	function registerSelectionTap(event: PointerEvent) {
		const tap: EditorTap = {
			x: event.clientX,
			y: event.clientY,
			time: performance.now(),
			pointerType: event.pointerType
		};
		if (lastSelectionTap && isEditorDoubleTap(lastSelectionTap, tap)) {
			lastSelectionTap = null;
			changeInteractionMode('text');
			options.onInteractionModeChange?.('text');
		} else lastSelectionTap = tap;
	}
	function lineAtPointer(y: number): number {
		const x = view.contentDOM.getBoundingClientRect().left + 8;
		const position = view.posAtCoords({ x, y });
		if (position === null)
			return y < view.dom.getBoundingClientRect().top ? 0 : view.state.doc.lines - 1;
		return view.state.doc.lineAt(position).number - 1;
	}
	function beforeLineAtPointer(y: number): number {
		const index = lineAtPointer(y);
		const line = view.state.doc.line(index + 1);
		const coords = view.coordsAtPos(line.from);
		return coords && y > (coords.top + coords.bottom) / 2 ? index + 1 : index;
	}
	function linePointerDown(event: PointerEvent) {
		if (
			interactionMode !== 'select' ||
			event.button !== 0 ||
			!(event.target instanceof Element && event.target.closest('.cm-line-selector'))
		)
			return;
		event.preventDefault();
		event.stopImmediatePropagation();
		const index = lineAtPointer(event.clientY);
		linePointer = {
			id: event.pointerId,
			index,
			startY: event.clientY,
			selected: selectedLines.has(index),
			dragging: false
		};
		view.dispatch({ selection: { anchor: view.state.doc.line(index + 1).from } });
		view.dom.setPointerCapture(event.pointerId);
		view.focus();
	}
	function linePointerMove(event: PointerEvent) {
		if (!linePointer || linePointer.id !== event.pointerId) return;
		event.preventDefault();
		event.stopImmediatePropagation();
		if (!linePointer.dragging && Math.abs(event.clientY - linePointer.startY) > 6) {
			linePointer.dragging = true;
			lastSelectionTap = null;
			if (!linePointer.selected) selectedLines.add(linePointer.index);
			view.dispatch({ effects: selectedLinesChanged.of(undefined) });
		}
		if (linePointer.dragging) {
			trackDragScroll(event.clientX, event.clientY);
			const before = beforeLineAtPointer(event.clientY);
			dragTarget =
				before < view.state.doc.lines
					? view.state.doc.line(before + 1).from
					: view.state.doc.length;
			drawAssistantCaret();
			const lines = view.state.doc.toString().split('\n');
			options.onTokenDrag?.({
				text: [...selectedLines]
					.sort((a, b) => a - b)
					.map((index) => lines[index])
					.join('\n'),
				x: event.clientX,
				y: event.clientY,
				edge: edgeAt(event.clientX, event.clientY)
			});
		}
	}
	function linePointerUp(event: PointerEvent) {
		if (!linePointer || linePointer.id !== event.pointerId) return;
		event.preventDefault();
		event.stopImmediatePropagation();
		const active = linePointer;
		linePointer = null;
		stopDragScroll();
		dragTarget = null;
		options.onTokenDrag?.(null);
		if (active.dragging) {
			const content = view.state.doc.toString();
			applySelectedLines(
				view,
				edgeAt(event.clientX, event.clientY)
					? {
							text: deleteSelectedTextLines(content, [...selectedLines], !options.fragment),
							selected: []
						}
					: placeSelectedTextLines(content, [...selectedLines], beforeLineAtPointer(event.clientY))
			);
		} else {
			if (active.selected) selectedLines.delete(active.index);
			else selectedLines.add(active.index);
			view.dispatch({ effects: selectedLinesChanged.of(undefined) });
			registerSelectionTap(event);
		}
		drawAssistantCaret();
	}
	function linePointerCancel(event: PointerEvent) {
		if (linePointer?.id !== event.pointerId) return;
		linePointer = null;
		lastSelectionTap = null;
		stopDragScroll();
		dragTarget = null;
		options.onTokenDrag?.(null);
		drawAssistantCaret();
	}
	function drawAssistantCaret(position = dragTarget ?? view.state.selection.main.head) {
		if (!assistantCaret) return;
		if (interactionMode === 'text' && !dropPreview) {
			assistantCaret.style.display = 'none';
			return;
		}
		const coords = view.coordsAtPos(position);
		const scroller = view.scrollDOM.getBoundingClientRect();
		if (!coords || coords.bottom < scroller.top || coords.top > scroller.bottom) {
			assistantCaret.style.display = 'none';
			return;
		}
		const editor = view.dom.getBoundingClientRect();
		assistantCaret.style.display = 'block';
		assistantCaret.style.left = `${coords.left - editor.left}px`;
		assistantCaret.style.top = `${coords.top - editor.top}px`;
		assistantCaret.style.height = `${Math.max(14, coords.bottom - coords.top)}px`;
	}
	function refreshAssistantCaret() {
		drawAssistantCaret();
	}
	view.scrollDOM.addEventListener('scroll', refreshAssistantCaret);
	window.addEventListener('resize', refreshAssistantCaret);
	drawAssistantCaret();
	function edgeAt(x: number, y: number): 'bottom' | null {
		const bounds = options.getTrashZone?.()?.getBoundingClientRect();
		return bounds && x >= bounds.left && x <= bounds.right && y >= bounds.top && y <= bounds.bottom
			? 'bottom'
			: null;
	}
	function clearPointer() {
		stopDragScroll();
		activePointer = null;
		dragTarget = null;
		view.dom.classList.remove('cm-assistant-dragging');
		options.onTokenDrag?.(null);
		drawAssistantCaret();
	}
	function assistantPointerDown(event: PointerEvent) {
		if (interactionMode === 'text' || event.button !== 0) return;
		const position = view.posAtCoords({ x: event.clientX, y: event.clientY });
		if (position === null) return;
		event.preventDefault();
		event.stopPropagation();
		const content = view.state.doc.toString();
		const token = assistantSelectableTokens(content).find(
			(candidate) => position >= candidate.from && position <= candidate.to
		);
		if (token) {
			selectedLines.clear();
			view.dispatch({
				selection: { anchor: token.from, head: token.to },
				effects: selectedLinesChanged.of(undefined)
			});
			activePointer = {
				id: event.pointerId,
				token,
				startX: event.clientX,
				startY: event.clientY,
				dragging: false
			};
		} else {
			view.dispatch({ selection: { anchor: assistantInsertionPoint(content, position) } });
			activePointer = {
				id: event.pointerId,
				token: null,
				startX: event.clientX,
				startY: event.clientY,
				dragging: false
			};
		}
		view.dom.setPointerCapture(event.pointerId);
		view.focus();
		drawAssistantCaret();
	}
	function assistantPointerMove(event: PointerEvent) {
		const active = activePointer;
		if (!active || active.id !== event.pointerId) return;
		event.preventDefault();
		event.stopPropagation();
		if (!active.token) {
			if (Math.hypot(event.clientX - active.startX, event.clientY - active.startY) > 6) {
				active.dragging = true;
				lastSelectionTap = null;
			}
			return;
		}
		if (
			!active.dragging &&
			Math.hypot(event.clientX - active.startX, event.clientY - active.startY) > 6
		) {
			active.dragging = true;
			lastSelectionTap = null;
			view.dom.classList.add('cm-assistant-dragging');
		}
		if (active.dragging) {
			trackDragScroll(event.clientX, event.clientY);
			const position = view.posAtCoords({ x: event.clientX, y: event.clientY });
			if (position !== null && !edgeAt(event.clientX, event.clientY)) {
				dragTarget = active.token.text.startsWith('{')
					? beforeLineAtPointer(event.clientY) < view.state.doc.lines
						? view.state.doc.line(beforeLineAtPointer(event.clientY) + 1).from
						: view.state.doc.length
					: assistantInsertionPoint(view.state.doc.toString(), position);
				drawAssistantCaret();
			}
			options.onTokenDrag?.({
				text: active.token.text,
				x: event.clientX,
				y: event.clientY,
				edge: edgeAt(event.clientX, event.clientY)
			});
		}
	}
	function assistantPointerUp(event: PointerEvent) {
		const active = activePointer;
		if (!active || active.id !== event.pointerId) return;
		event.preventDefault();
		event.stopPropagation();
		clearPointer();
		if (!active.dragging) {
			registerSelectionTap(event);
			return;
		}
		if (!active.token) return;
		const content = view.state.doc.toString();
		if (edgeAt(event.clientX, event.clientY)) {
			const next = removeSelectedTextToken(
				content,
				active.token.from,
				active.token.to,
				!options.fragment
			);
			view.dispatch({
				changes: { from: 0, to: content.length, insert: next },
				selection: { anchor: Math.min(active.token.from, next.length) }
			});
			drawAssistantCaret();
			return;
		}
		const position = view.posAtCoords({ x: event.clientX, y: event.clientY });
		if (position === null) return;
		const moved = active.token.text.startsWith('{')
			? moveDirectiveToLine(
					content,
					active.token.from,
					active.token.to,
					beforeLineAtPointer(event.clientY)
				)
			: moveAssistantInlineToken(content, active.token, position);
		if (moved.text !== content)
			view.dispatch({
				changes: { from: 0, to: content.length, insert: moved.text },
				selection: { anchor: moved.from, head: moved.to }
			});
		drawAssistantCaret();
	}
	function assistantPointerCancel(event: PointerEvent) {
		if (activePointer?.id === event.pointerId) {
			lastSelectionTap = null;
			clearPointer();
		}
	}
	function textTouchDown(event: PointerEvent) {
		if (
			interactionMode !== 'text' ||
			event.pointerType !== 'touch' ||
			!event.isPrimary ||
			event.button !== 0 ||
			!(event.target instanceof Element && event.target.closest('.cm-content'))
		)
			return;
		const anchor = view.posAtCoords({ x: event.clientX, y: event.clientY });
		if (anchor === null) return;
		textTouchPointer = {
			id: event.pointerId,
			anchor,
			startX: event.clientX,
			startY: event.clientY,
			lastY: event.clientY,
			startTime: performance.now(),
			startsOnDirective: findToken(scanDirectives(view.state.doc.toString()), anchor) !== null,
			mode: 'pending'
		};
		view.dom.setPointerCapture(event.pointerId);
	}
	function textTouchMove(event: PointerEvent) {
		const active = textTouchPointer;
		if (!active || active.id !== event.pointerId) return;
		const dx = event.clientX - active.startX;
		const dy = event.clientY - active.startY;
		if (active.mode === 'pending')
			active.mode = editorTouchGestureMode(
				dx,
				dy,
				performance.now() - active.startTime,
				active.startsOnDirective
			);
		if (active.mode === 'pending') return;
		event.preventDefault();
		event.stopPropagation();
		if (active.mode === 'scroll') view.scrollDOM.scrollTop -= event.clientY - active.lastY;
		else {
			const position = touchSelectionPosition(event.clientX, event.clientY);
			if (position !== null)
				view.dispatch({ selection: { anchor: active.anchor, head: position } });
			trackDragScroll(event.clientX, event.clientY);
		}
		active.lastY = event.clientY;
	}
	function textTouchEnd(event: PointerEvent) {
		if (event.type === 'lostpointercapture' && event.target !== view.dom) return;
		if (textTouchPointer?.id !== event.pointerId) return;
		if (textTouchPointer.mode !== 'pending') {
			event.preventDefault();
			event.stopPropagation();
		}
		textTouchPointer = null;
		stopDragScroll();
	}
	view.dom.addEventListener('pointerdown', linePointerDown, true);
	view.dom.addEventListener('pointermove', linePointerMove, true);
	view.dom.addEventListener('pointerup', linePointerUp, true);
	view.dom.addEventListener('pointercancel', linePointerCancel, true);
	view.dom.addEventListener('lostpointercapture', linePointerCancel, true);
	view.dom.addEventListener('pointerdown', assistantPointerDown, true);
	view.dom.addEventListener('pointermove', assistantPointerMove, true);
	view.dom.addEventListener('pointerup', assistantPointerUp, true);
	view.dom.addEventListener('pointercancel', assistantPointerCancel, true);
	view.dom.addEventListener('lostpointercapture', assistantPointerCancel, true);
	view.dom.addEventListener('pointerdown', textTouchDown, true);
	view.dom.addEventListener('pointermove', textTouchMove, true);
	view.dom.addEventListener('pointerup', textTouchEnd, true);
	view.dom.addEventListener('pointercancel', textTouchEnd, true);
	view.dom.addEventListener('lostpointercapture', textTouchEnd, true);

	let lastTouchStart = -Infinity;
	function rememberTouchStart(event: PointerEvent) {
		if (event.pointerType === 'touch') lastTouchStart = performance.now();
	}
	view.dom.addEventListener('pointerdown', rememberTouchStart, true);

	function contextMenu(event: MouseEvent) {
		if (interactionMode !== 'text') return;
		if (performance.now() - lastTouchStart < 1500) return;
		const selection = view.state.selection.main;
		if (selection.empty) return;
		event.preventDefault();
		wrapSelection = { from: selection.from, to: selection.to };
		view.focus();
		closeCompletion(view);
		startCompletion(view);
	}
	view.dom.addEventListener('contextmenu', contextMenu);
	if (options.autoFocus) view.focus();
	function changeInteractionMode(mode: AssistantTextInteractionMode) {
		if (mode === interactionMode) return;
		clearPointer();
		textTouchPointer = null;
		lastSelectionTap = null;
		if (mode !== 'select') selectedLines.clear();
		interactionMode = mode;
		view.dispatch({
			effects: [
				selectedLinesChanged.of(undefined),
				interactionCompartment.reconfigure([
					EditorView.editable.of(mode === 'text'),
					EditorState.readOnly.of(mode !== 'text')
				])
			]
		});
		view.contentDOM.setAttribute('inputmode', mode === 'text' ? 'text' : 'none');
		view.dom.classList.toggle('cm-assistant-select', mode === 'select');
		drawAssistantCaret();
	}

	return {
		undo() {
			runHistory(view, undo);
		},
		redo() {
			runHistory(view, redo);
		},
		setValue(value) {
			if (view.state.doc.toString() !== value) {
				view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: value } });
				drawAssistantCaret();
			}
		},
		setLabel(value) {
			view.contentDOM.setAttribute('aria-label', value);
		},
		setChordCompletionConfig(config) {
			currentChordConfig = config;
		},
		setChordPreview(notation, songKey, minorChordDisplaySuffix = 'm') {
			if (
				previewNotation === notation &&
				previewSongKey === songKey &&
				previewMinorChordDisplaySuffix === minorChordDisplaySuffix
			)
				return;
			previewNotation = notation;
			previewSongKey = songKey;
			previewMinorChordDisplaySuffix = minorChordDisplaySuffix;
			view.dispatch({ effects: previewChanged.of(undefined) });
		},
		insert(text, cursorOffset = text.length) {
			const selection = view.state.selection.main;
			view.dispatch({
				changes: { from: selection.from, to: selection.to, insert: text },
				selection: { anchor: selection.from + cursorOffset }
			});
			view.focus();
			drawAssistantCaret();
		},
		insertAt(text, position, cursorOffset = text.length) {
			const content = view.state.doc.toString();
			const at =
				interactionMode === 'text'
					? Math.max(0, Math.min(content.length, position))
					: assistantInsertionPoint(content, position);
			view.dispatch({
				changes: { from: at, to: at, insert: text },
				selection: { anchor: at + cursorOffset }
			});
			view.focus();
			drawAssistantCaret();
		},
		showChordCompletion() {
			view.focus();
			closeCompletion(view);
			startCompletion(view);
		},
		previewInsertionAt(x, y) {
			trackDragScroll(x, y);
			const bounds = view.dom.getBoundingClientRect();
			if (x < bounds.left || x > bounds.right || y < bounds.top || y > bounds.bottom) {
				dropPreview = false;
				dragTarget = null;
				drawAssistantCaret();
				return null;
			}
			const position = view.posAtCoords({ x, y });
			if (position === null) return null;
			dropPreview = true;
			dragTarget = assistantInsertionPoint(view.state.doc.toString(), position);
			drawAssistantCaret();
			return dragTarget;
		},
		clearInsertionPreview() {
			stopDragScroll();
			dropPreview = false;
			dragTarget = null;
			drawAssistantCaret();
		},
		getCursor() {
			return view.state.selection.main.head;
		},
		setCursor(position) {
			const content = view.state.doc.toString();
			const at =
				interactionMode === 'text'
					? Math.max(0, Math.min(content.length, position))
					: assistantInsertionPoint(content, position);
			view.dispatch({ selection: { anchor: at } });
			drawAssistantCaret();
		},
		setInteractionMode: changeInteractionMode,
		moveCursor(direction, unit) {
			const selection = view.state.selection.main;
			const doc = view.state.doc.toString();
			if (moveLineSelection(view, direction) || moveTokenSelection(view, direction, unit)) {
				view.focus();
				return;
			}
			const moved =
				interactionMode === 'select' && !selection.empty
					? moveSelectedAssistantInlineToken(doc, selection, direction, unit)
					: null;
			if (moved) {
				if (moved.text !== doc)
					view.dispatch({
						changes: { from: 0, to: doc.length, insert: moved.text },
						selection: { anchor: moved.from, head: moved.to }
					});
			} else {
				const next = assistantCursorTarget(doc, selection.head, direction, unit, true);
				view.dispatch({ selection: { anchor: next } });
			}
			view.focus();
			drawAssistantCaret();
		},
		focus() {
			view.focus();
		},
		destroy() {
			stopDragScroll();
			clearPointer();
			view.dom.removeEventListener('pointerdown', linePointerDown, true);
			view.dom.removeEventListener('pointermove', linePointerMove, true);
			view.dom.removeEventListener('pointerup', linePointerUp, true);
			view.dom.removeEventListener('pointercancel', linePointerCancel, true);
			view.dom.removeEventListener('lostpointercapture', linePointerCancel, true);
			view.scrollDOM.removeEventListener('scroll', refreshAssistantCaret);
			window.removeEventListener('resize', refreshAssistantCaret);
			assistantCaret?.remove();
			view.dom.removeEventListener('pointerdown', assistantPointerDown, true);
			view.dom.removeEventListener('pointermove', assistantPointerMove, true);
			view.dom.removeEventListener('pointerup', assistantPointerUp, true);
			view.dom.removeEventListener('pointercancel', assistantPointerCancel, true);
			view.dom.removeEventListener('lostpointercapture', assistantPointerCancel, true);
			view.dom.removeEventListener('pointerdown', textTouchDown, true);
			view.dom.removeEventListener('pointermove', textTouchMove, true);
			view.dom.removeEventListener('pointerup', textTouchEnd, true);
			view.dom.removeEventListener('pointercancel', textTouchEnd, true);
			view.dom.removeEventListener('lostpointercapture', textTouchEnd, true);
			view.dom.removeEventListener('pointerdown', rememberTouchStart, true);
			view.dom.removeEventListener('contextmenu', contextMenu);
			view.destroy();
		}
	};
}
