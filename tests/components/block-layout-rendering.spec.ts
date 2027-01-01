import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { locale } from '../../src/lib/client/i18n.js';
import type { Song } from '../../src/lib/client/types.js';
import SongViewer from '../../src/lib/components/SongViewer.svelte';
import { defaultUserPreferences } from '../../src/lib/core/user-preferences.js';
import { cloneViewerStyles } from '../../src/lib/core/viewer-styles.js';

// Texto exacto destinado a tests/components/block-layout-rendering.spec.ts.
const css = readFileSync(resolve(process.cwd(), 'src/routes/layout.css'), 'utf8');
const song: Song = {
	id: 'block-layout-song',
	title: 'Estilos',
	content: '',
	createdAt: '2026-12-31T00:00:00.000Z',
	updatedAt: '2026-12-31T00:00:00.000Z',
	importedAt: null,
	tags: [],
	collections: [],
	pinnedTone: null,
	pinnedNotation: null,
	pinnedInstrument: null,
	pinnedChorusMode: null,
	pinnedChordsMode: null,
	pinnedChordsSize: null,
	pinnedChordsRows: null,
	pinnedChordsScrollGlow: null
};

let host: HTMLDivElement;
let stylesheet: HTMLStyleElement;
let mounted: ReturnType<typeof mount> | null = null;

function close(): void {
	if (mounted) flushSync(() => unmount(mounted!));
	mounted = null;
	host.replaceChildren();
}

async function show(
	content: string,
	viewerStyles = cloneViewerStyles(defaultUserPreferences.viewerStyles),
	presentationOnly = false
): Promise<void> {
	flushSync(() => {
		mounted = mount(SongViewer, {
			target: host,
			props: {
				song: { ...song, content },
				preferences: { ...defaultUserPreferences, viewerStyles },
				presentationOnly,
				onPinChange: async () => true
			}
		});
	});
	await vi.waitFor(() => expect(host.querySelector('.chord-sheet')).not.toBeNull(), {
		timeout: 5000
	});
}

function element(selector: string): HTMLElement {
	const found = host.querySelector<HTMLElement>(selector);
	if (!found) throw new Error(`No se encontró ${selector}`);
	return found;
}

function px(value: string): number {
	const result = Number.parseFloat(value);
	if (!Number.isFinite(result)) throw new Error(`No es una medida: ${value}`);
	return result;
}

beforeEach(() => {
	host = document.createElement('div');
	document.body.append(host);
	stylesheet = document.createElement('style');
	stylesheet.textContent = css.replace("@import 'tailwindcss';", '');
	document.head.append(stylesheet);
	document.documentElement.dataset.theme = 'light';
	document.documentElement.style.setProperty('--theme-light-accent', '#123456');
	document.documentElement.style.setProperty('--theme-dark-accent', '#abcdef');
	locale.set('es');
	localStorage.clear();
	vi.stubGlobal(
		'ResizeObserver',
		class {
			observe(): void {}
			unobserve(): void {}
			disconnect(): void {}
		}
	);
	Object.defineProperty(document, 'fonts', {
		configurable: true,
		value: { ready: Promise.resolve() }
	});
	Range.prototype.getClientRects = () => document.createElement('span').getClientRects();
	Range.prototype.getBoundingClientRect = () => new DOMRect();
});

afterEach(() => {
	close();
	host.remove();
	stylesheet.remove();
	document.documentElement.dataset.theme = 'light';
	document.documentElement.style.removeProperty('--theme-light-accent');
	document.documentElement.style.removeProperty('--theme-dark-accent');
	localStorage.clear();
	vi.unstubAllGlobals();
});

describe('CH-064: espaciado y bordes en Visor y presentación', () => {
	it('C01, C04 y C07: conserva el aspecto inicial y aumenta los dos márgenes del verso', async () => {
		const content =
			'{title: Estilos}\n{start_of_verse}\n[C]Verso\n{end_of_verse}\n' +
			'{start_of_chorus}\n[C]Estribillo\n{end_of_chorus}\n' +
			'{start_of_bridge}\n[C]Puente\n{end_of_bridge}\n{comment_box: Recuadro}';
		await show(content);
		const normalVerse = getComputedStyle(element('.paragraph:not(.chorus):not(.bridge)'));
		const normalVerseLabel = getComputedStyle(element('.section-label.label-verse'));
		const normalTop = px(normalVerseLabel.marginTop);
		const normalBottom = px(normalVerse.marginBottom);
		expect(getComputedStyle(element('.paragraph.chorus')).borderLeftWidth).toBe('3px');
		expect(getComputedStyle(element('.paragraph.bridge')).borderLeftWidth).toBe('2px');
		expect(getComputedStyle(element('.song-comment.box')).borderTopWidth).toBe('1px');
		close();
		const styles = cloneViewerStyles(defaultUserPreferences.viewerStyles);
		Object.assign(styles.light.verse, { spacing: 'very-large' });
		const bridgeBorders = { top: 'off', right: 'off', bottom: 'double', left: 'thick' };
		Object.assign(styles.light.bridge, { borders: bridgeBorders });
		Object.assign(styles.dark.bridge, { borders: bridgeBorders });
		await show(content, styles);
		const verse = getComputedStyle(element('.paragraph:not(.chorus):not(.bridge)'));
		const verseLabel = getComputedStyle(element('.section-label.label-verse'));
		expect(px(verseLabel.marginTop)).toBe(normalTop + 16);
		expect(px(verse.marginBottom)).toBe(normalBottom + 16);
		expect(getComputedStyle(element('.paragraph.chorus')).borderLeftColor).toBe('rgb(18, 52, 86)');
		expect(getComputedStyle(element('.paragraph.bridge')).borderLeftColor).toBe('rgb(18, 52, 86)');
		expect(getComputedStyle(element('.paragraph.bridge')).borderLeftWidth).toBe('3px');
		expect(getComputedStyle(element('.paragraph.bridge')).borderBottomStyle).toBe('double');
		close();
		await show(content, styles, true);
		expect(getComputedStyle(element('.paragraph.chorus')).borderLeftColor).toBe('rgb(18, 52, 86)');
		document.documentElement.dataset.theme = 'dark';
		expect(getComputedStyle(element('.paragraph.chorus')).borderLeftColor).toBe(
			'rgb(171, 205, 239)'
		);
		expect(getComputedStyle(element('.paragraph.bridge')).borderLeftWidth).toBe('3px');
		expect(getComputedStyle(element('.paragraph.bridge')).borderBottomStyle).toBe('double');
	});

	it('C05: comentarios interiores e independientes usan los bordes de su estilo', async () => {
		const styles = cloneViewerStyles(defaultUserPreferences.viewerStyles);
		Object.assign(styles.light.commentStandard, {
			borders: { top: 'medium', right: 'off', bottom: 'off', left: 'off' }
		});
		Object.assign(styles.light.commentItalic, {
			borders: { top: 'off', right: 'thin', bottom: 'off', left: 'off' }
		});
		const content =
			'{title: Estilos}\n{start_of_verse}\n[C]Verso\n' +
			'{comment: Dentro normal}\n{comment_italic: Dentro cursiva}\n{end_of_verse}\n' +
			'{comment: Fuera normal}\n{comment_italic: Fuera cursiva}';
		await show(content, styles);
		for (const selector of [
			'.row.comment:not(.italic):not(.box)',
			'.song-comment:not(.italic):not(.box)'
		]) {
			const style = getComputedStyle(element(selector));
			expect(style.borderTopWidth).toBe('2px');
			expect(style.borderTopColor).toBe('rgb(18, 52, 86)');
		}
		for (const selector of ['.row.comment.italic', '.song-comment.italic']) {
			const style = getComputedStyle(element(selector));
			expect(style.borderRightWidth).toBe('1px');
			expect(style.borderRightColor).toBe('rgb(18, 52, 86)');
		}
	});

	it('C06: solo el estribillo expandido lleva bordes discontinuos, no el rótulo', async () => {
		const styles = cloneViewerStyles(defaultUserPreferences.viewerStyles);
		Object.assign(styles.light.chorus, {
			borders: { top: 'off', right: 'off', bottom: 'double', left: 'thick' }
		});
		const content = '{title: Estilos}\n{start_of_chorus}\n[C]Estribillo\n{end_of_chorus}\n{chorus}';
		await show(content, styles);
		const label = element('.chorus-reference');
		const labelBorder = getComputedStyle(label).borderLeftWidth;
		expect(labelBorder).not.toBe('3px');
		const original = element('.paragraph.chorus:not(.recalled)');
		expect(getComputedStyle(original).borderLeftStyle).toBe('solid');
		expect(getComputedStyle(original).borderBottomStyle).toBe('double');
		const toggle = label.querySelector<HTMLButtonElement>('.chorus-toggle');
		if (!toggle) throw new Error('No se encontró Expandir estribillo');
		flushSync(() => toggle.click());
		await tick();
		await vi.waitFor(() => expect(host.querySelector('.paragraph.chorus.recalled')).not.toBeNull());
		const expanded = element('.paragraph.chorus.recalled');
		expect(getComputedStyle(expanded).borderLeftStyle).toBe('dashed');
		expect(getComputedStyle(expanded).borderBottomStyle).toBe('dashed');
		expect(getComputedStyle(element('.chorus-reference')).borderLeftWidth).toBe(labelBorder);
		expect(getComputedStyle(original).borderLeftStyle).toBe('solid');
	});
});
