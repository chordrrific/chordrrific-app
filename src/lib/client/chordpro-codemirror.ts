import {
	autocompletion,
	closeCompletion,
	startCompletion,
	type Completion,
	type CompletionContext
} from '@codemirror/autocomplete';
import { Compartment, EditorState, StateEffect, Prec } from '@codemirror/state';
import {
	Decoration,
	EditorView,
	ViewPlugin,
	keymap,
	type DecorationSet,
	type ViewUpdate
} from '@codemirror/view';
import { minimalSetup } from 'codemirror';
import * as chordSheetLibrary from 'chordsheetjs';
import type { Notation } from '#lib/core/viewer-preferences.js';
import type { MinorChordDisplaySuffix } from '#lib/core/user-preferences.js';
import { assistantChordPreviews } from './assistant-chord-preview.js';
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
	assistantTokenAt,
	moveAssistantInlineToken,
	moveSelectedAssistantInlineToken,
	type AssistantInlineToken
} from './assistant-inline-tokens.js';

export type AssistantTextInteractionMode = 'text' | 'select' | 'chord';
export interface AssistantTokenDragState {
	text: string;
	x: number;
	y: number;
	edge: 'bottom' | null;
}

export interface ChordProEditorController {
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
	focus(): void;
	destroy(): void;
}

export interface ChordProEditorOptions {
	initialCursor?: number;
	autoFocus?: boolean;
	chordOnly?: boolean;
	interactionMode?: AssistantTextInteractionMode;
	onChordTap?: (position: number) => void;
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
	let forceDirectives = false;
	let pendingTab: { openingFrom: number; target: number } | null = null;
	let currentChordConfig = chordConfig;
	let previewNotation = options.chordPreview?.notation ?? 'hidden';
	let previewSongKey = options.chordPreview?.songKey ?? '';
	let previewMinorChordDisplaySuffix = options.chordPreview?.minorChordDisplaySuffix ?? 'm';
	let interactionMode = options.interactionMode ?? 'text';
	const interactionCompartment = new Compartment();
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
	let activePointer:
		| { id: number; mode: 'chord'; position: number }
		| {
				id: number;
				mode: 'select';
				token: AssistantInlineToken;
				startX: number;
				startY: number;
				dragging: boolean;
		  }
		| null = null;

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
		if (options.chordOnly) {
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
		const before = line.text.slice(0, context.pos - line.from);
		const braceIndex = before.lastIndexOf('{');
		const inside = braceIndex >= 0 && !before.slice(braceIndex).includes('}');
		const braceFrom = inside ? line.from + braceIndex : null;
		const fragment = inside ? before.slice(braceIndex + 1) : '';
		const selection = wrapSelection;
		wrapSelection = null;
		const forced = forceDirectives;
		forceDirectives = false;

		if (selection) {
			const options = directiveNames('', null, true).map((name) =>
				makeDirectiveCompletion(name, null, context, selection)
			);
			return { from: context.pos, options, filter: false };
		}
		if (!forced) {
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

		if (!inside && !context.explicit && !forced) return null;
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

	const view = new EditorView({
		state: EditorState.create({
			doc: initialValue,
			selection: { anchor: Math.max(0, Math.min(options.initialCursor ?? 0, initialValue.length)) },
			extensions: [
				minimalSetup,
				EditorView.lineWrapping,
				EditorView.contentAttributes.of({ 'aria-label': label }),
				interactionCompartment.of([
					EditorView.editable.of(interactionMode === 'text'),
					EditorState.readOnly.of(interactionMode !== 'text')
				]),
				Prec.highest(
					keymap.of([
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
				...(options.chordOnly ? [assistantTokenHighlight] : [highlighting]),
				chordProWrapIndicators,
				EditorView.updateListener.of((update) => {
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
	view.dom.classList.toggle('cm-assistant-select', interactionMode === 'select');
	view.dom.classList.toggle('cm-assistant-chord', interactionMode === 'chord');

	const assistantCaret = options.chordOnly ? document.createElement('span') : null;
	if (assistantCaret) {
		assistantCaret.className = 'cm-assistant-caret';
		view.dom.style.position = 'relative';
		view.dom.append(assistantCaret);
	}
	let dragTarget: number | null = null;
	function drawAssistantCaret(position = dragTarget ?? view.state.selection.main.head) {
		if (!assistantCaret) return;
		if (interactionMode === 'text') {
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
		activePointer = null;
		dragTarget = null;
		view.dom.classList.remove('cm-assistant-dragging');
		options.onTokenDrag?.(null);
		drawAssistantCaret();
	}
	function assistantPointerDown(event: PointerEvent) {
		if (!options.chordOnly || interactionMode === 'text' || event.button !== 0) return;
		const position = view.posAtCoords({ x: event.clientX, y: event.clientY });
		if (position === null) return;
		event.preventDefault();
		event.stopPropagation();
		const content = view.state.doc.toString();
		if (interactionMode === 'chord') {
			const insertion = assistantInsertionPoint(content, position);
			view.dispatch({ selection: { anchor: insertion } });
			activePointer = { id: event.pointerId, mode: 'chord', position: insertion };
		} else {
			const token = assistantTokenAt(content, position);
			if (token) {
				view.dispatch({ selection: { anchor: token.from, head: token.to } });
				activePointer = {
					id: event.pointerId,
					mode: 'select',
					token,
					startX: event.clientX,
					startY: event.clientY,
					dragging: false
				};
			} else view.dispatch({ selection: { anchor: assistantInsertionPoint(content, position) } });
		}
		view.dom.setPointerCapture(event.pointerId);
		view.focus();
		drawAssistantCaret();
	}
	function assistantPointerMove(event: PointerEvent) {
		const active = activePointer;
		if (!active || active.id !== event.pointerId || active.mode !== 'select') return;
		event.preventDefault();
		event.stopPropagation();
		if (
			!active.dragging &&
			Math.hypot(event.clientX - active.startX, event.clientY - active.startY) > 6
		) {
			active.dragging = true;
			view.dom.classList.add('cm-assistant-dragging');
		}
		if (active.dragging) {
			const position = view.posAtCoords({ x: event.clientX, y: event.clientY });
			if (position !== null && !edgeAt(event.clientX, event.clientY)) {
				dragTarget = assistantInsertionPoint(view.state.doc.toString(), position);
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
		if (active.mode === 'chord') {
			options.onChordTap?.(active.position);
			return;
		}
		if (!active.dragging) return;
		const content = view.state.doc.toString();
		if (edgeAt(event.clientX, event.clientY)) {
			view.dispatch({
				changes: { from: active.token.from, to: active.token.to, insert: '' },
				selection: { anchor: active.token.from }
			});
			drawAssistantCaret();
			return;
		}
		const position = view.posAtCoords({ x: event.clientX, y: event.clientY });
		if (position === null) return;
		const moved = moveAssistantInlineToken(content, active.token, position);
		if (moved.text !== content)
			view.dispatch({
				changes: { from: 0, to: content.length, insert: moved.text },
				selection: { anchor: moved.from, head: moved.to }
			});
		drawAssistantCaret();
	}
	function assistantPointerCancel(event: PointerEvent) {
		if (activePointer?.id === event.pointerId) clearPointer();
	}
	view.dom.addEventListener('pointerdown', assistantPointerDown, true);
	view.dom.addEventListener('pointermove', assistantPointerMove, true);
	view.dom.addEventListener('pointerup', assistantPointerUp, true);
	view.dom.addEventListener('pointercancel', assistantPointerCancel, true);
	view.dom.addEventListener('lostpointercapture', assistantPointerCancel, true);

	function contextMenu(event: MouseEvent) {
		if (options.chordOnly) {
			if (interactionMode !== 'text') event.preventDefault();
			return;
		}
		event.preventDefault();
		const selection = view.state.selection.main;
		if (!selection.empty) wrapSelection = { from: selection.from, to: selection.to };
		else {
			const position = view.posAtCoords({ x: event.clientX, y: event.clientY });
			if (position !== null) view.dispatch({ selection: { anchor: position } });
			forceDirectives = true;
		}
		view.focus();
		closeCompletion(view);
		startCompletion(view);
	}
	view.dom.addEventListener('contextmenu', contextMenu);
	if (options.autoFocus) view.focus();

	return {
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
			if (options.chordOnly) view.dispatch({ effects: previewChanged.of(undefined) });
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
		setInteractionMode(mode) {
			if (mode === interactionMode) return;
			clearPointer();
			interactionMode = mode;
			view.dispatch({
				effects: interactionCompartment.reconfigure([
					EditorView.editable.of(mode === 'text'),
					EditorState.readOnly.of(mode !== 'text')
				])
			});
			view.contentDOM.setAttribute('inputmode', mode === 'text' ? 'text' : 'none');
			view.dom.classList.toggle('cm-assistant-select', mode === 'select');
			view.dom.classList.toggle('cm-assistant-chord', mode === 'chord');
			drawAssistantCaret();
		},
		moveCursor(direction, unit) {
			const selection = view.state.selection.main;
			const doc = view.state.doc.toString();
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
				const next = assistantCursorTarget(
					doc,
					selection.head,
					direction,
					unit,
					interactionMode !== 'text'
				);
				view.dispatch({ selection: { anchor: next } });
			}
			view.focus();
			drawAssistantCaret();
		},
		focus() {
			view.focus();
		},
		destroy() {
			clearPointer();
			view.scrollDOM.removeEventListener('scroll', refreshAssistantCaret);
			window.removeEventListener('resize', refreshAssistantCaret);
			assistantCaret?.remove();
			view.dom.removeEventListener('pointerdown', assistantPointerDown, true);
			view.dom.removeEventListener('pointermove', assistantPointerMove, true);
			view.dom.removeEventListener('pointerup', assistantPointerUp, true);
			view.dom.removeEventListener('pointercancel', assistantPointerCancel, true);
			view.dom.removeEventListener('lostpointercapture', assistantPointerCancel, true);
			view.dom.removeEventListener('contextmenu', contextMenu);
			view.destroy();
		}
	};
}
