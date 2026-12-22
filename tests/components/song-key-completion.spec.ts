// @vitest-environment jsdom

import {
	acceptCompletion,
	currentCompletions,
	setSelectedCompletion
} from '@codemirror/autocomplete';
import { EditorView } from '@codemirror/view';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
	createChordProEditor,
	type ChordProEditorController
} from '../../src/lib/client/chordpro-codemirror.js';

let host: HTMLDivElement;
let controller: ChordProEditorController;

beforeEach(() => {
	vi.stubGlobal(
		'ResizeObserver',
		class {
			observe(): void {}
			unobserve(): void {}
			disconnect(): void {}
		}
	);
	Range.prototype.getClientRects = () => document.createElement('span').getClientRects();
	Range.prototype.getBoundingClientRect = () => new DOMRect();
});

afterEach(() => {
	controller?.destroy();
	host?.remove();
	vi.unstubAllGlobals();
});

describe('KEY-002-C07: completar la tonalidad en ChordPro', () => {
	it('sugiere solo tonalidades al escribir {key: G e inserta Gm en letras', async () => {
		host = document.createElement('div');
		document.body.append(host);
		const content = '{title: Cambio}\n{key: G';
		controller = createChordProEditor(host, content, vi.fn(), 'ChordPro');
		controller.setCursor(content.length);
		controller.showChordCompletion();
		const view = EditorView.findFromDOM(host.querySelector<HTMLElement>('.cm-editor')!);
		expect(view).not.toBeNull();
		await vi.waitFor(() => expect(currentCompletions(view!.state).length).toBeGreaterThan(0));
		const options = currentCompletions(view!.state);
		const values = options.map((option) => option.label);
		expect(values).toEqual(expect.arrayContaining(['G', 'Gm', 'G#', 'G#m']));
		for (const chord of ['G7', 'G/B', 'Gdim']) expect(values).not.toContain(chord);
		const minor = options.findIndex((option) => option.label === 'Gm');
		expect(minor).toBeGreaterThanOrEqual(0);
		view!.dispatch({ effects: setSelectedCompletion(minor) });
		await new Promise((resolve) => setTimeout(resolve, 80));
		expect(acceptCompletion(view!)).toBe(true);
		expect(view!.state.doc.toString()).toContain('{key: Gm}');
	});
});
