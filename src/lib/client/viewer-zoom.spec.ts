import { get } from 'svelte/store';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { editorZoom, initEditorZoom, setEditorZoom } from './editor-zoom.js';
import { initViewerZoom, setViewerZoom, viewerZoom, zoomRange } from './viewer-zoom.js';

const storageKey = 'chordrrific-viewer-zoom';
let saved: Map<string, string>;

beforeEach(() => {
	saved = new Map();
	vi.stubGlobal('localStorage', {
		getItem: (key: string) => saved.get(key) ?? null,
		setItem: (key: string, value: string) => saved.set(key, value)
	});
});

afterEach(() => vi.unstubAllGlobals());

describe('viewer zoom', () => {
	it('supports 50–250% and restores previously saved zoom values', () => {
		expect(zoomRange).toEqual({ min: 50, max: 250, step: 5 });
		for (const value of [50, 85, 175, 250]) {
			saved.set(storageKey, String(value));
			initViewerZoom();
			expect(get(viewerZoom)).toBe(value);
		}
	});

	it('uses 100% for missing or invalid stored values', () => {
		for (const value of [null, '0', '251', 'not a number']) {
			if (value === null) saved.delete(storageKey);
			else saved.set(storageKey, value);
			initViewerZoom();
			expect(get(viewerZoom)).toBe(100);
		}
	});

	it('persists adjusted values and resets to 100%', () => {
		setViewerZoom(73);
		expect(get(viewerZoom)).toBe(75);
		expect(saved.get(storageKey)).toBe('75');
		setViewerZoom(100);
		expect(get(viewerZoom)).toBe(100);
		expect(saved.get(storageKey)).toBe('100');
	});
});

describe('editor zoom', () => {
	it('persists independently of the viewer across song changes', () => {
		initEditorZoom();
		initViewerZoom();
		setEditorZoom(150);
		setViewerZoom(75);
		expect(saved.get('chordrrific-editor-zoom')).toBe('150');
		expect(saved.get(storageKey)).toBe('75');
		initEditorZoom();
		expect(get(editorZoom)).toBe(150);
		expect(get(viewerZoom)).toBe(75);
		setEditorZoom(100);
		expect(get(editorZoom)).toBe(100);
		expect(get(viewerZoom)).toBe(75);
	});
});
