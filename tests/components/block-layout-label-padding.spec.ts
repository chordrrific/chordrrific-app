import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as blockLayout from '../../src/lib/client/block-layout.js';
import { locale } from '../../src/lib/client/i18n.js';
import type { Song } from '../../src/lib/client/types.js';
import SongViewer from '../../src/lib/components/SongViewer.svelte';
import { defaultUserPreferences } from '../../src/lib/core/user-preferences.js';
import {
	blockStyleKeys,
	cloneViewerStyles,
	type BlockBorderStyle,
	type ViewerStyles
} from '../../src/lib/core/viewer-styles.js';

// Texto exacto destinado a tests/components/block-layout-label-padding.spec.ts.
const css = readFileSync(resolve(process.cwd(), 'src/routes/layout.css'), 'utf8');
const song: Song = {
	id: 'block-label-padding-song',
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
	styles: ViewerStyles,
	presentationOnly = false,
	expanded = false
): Promise<void> {
	flushSync(() => {
		mounted = mount(SongViewer, {
			target: host,
			props: {
				song: { ...song, content, pinnedChorusMode: expanded ? 'expanded' : null },
				preferences: { ...defaultUserPreferences, viewerStyles: styles },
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

function rem(value: string): number {
	const parsed = Number.parseFloat(value);
	if (!Number.isFinite(parsed)) throw new Error(`No es una medida: ${value}`);
	return parsed;
}

beforeEach(() => {
	host = document.createElement('div');
	document.body.append(host);
	stylesheet = document.createElement('style');
	stylesheet.textContent = css.replace("@import 'tailwindcss';", '');
	document.head.append(stylesheet);
	document.documentElement.dataset.theme = 'light';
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
	localStorage.clear();
	vi.unstubAllGlobals();
});

describe('CH-072: relleno de bordes y rótulos', () => {
	it('C09: el hueco mínimo crece con el grosor y llega a los seis estilos', async () => {
		const adapter = blockLayout as unknown as {
			borderPaddingRem?: (base: number, border: BlockBorderStyle) => number;
		};
		expect(adapter.borderPaddingRem).toBeTypeOf('function');
		const levels: { border: BlockBorderStyle; minimum: number }[] = [
			{ border: 'thin', minimum: 0.35 },
			{ border: 'medium', minimum: 0.5 },
			{ border: 'thick', minimum: 0.65 },
			{ border: 'double', minimum: 0.8 }
		];
		for (const base of [0, 0.7]) {
			let previous: number | null = null;
			expect(adapter.borderPaddingRem?.(base, 'off')).toBe(base);
			for (const { border, minimum } of levels) {
				const gap = adapter.borderPaddingRem?.(base, border);
				expect(gap).toBeGreaterThanOrEqual(minimum);
				if (previous !== null) expect(gap).toBeGreaterThan(previous);
				previous = gap ?? previous;
			}
		}

		const styles = cloneViewerStyles(defaultUserPreferences.viewerStyles);
		const borders = { top: 'thin', right: 'medium', bottom: 'thick', left: 'double' } as const;
		for (const key of blockStyleKeys) styles.light[key].borders = { ...borders };
		const content =
			'{title: Estilos}\n{start_of_verse}\n[C]Verso\n{comment: Dentro}\n{end_of_verse}\n' +
			'{start_of_chorus}\n[C]Estribillo\n{end_of_chorus}\n' +
			'{start_of_bridge}\n[C]Puente\n{end_of_bridge}\n' +
			'{comment: Normal}\n{comment_italic: Cursiva}\n{comment_box: Recuadro}';
		await show(content, styles);
		for (const selector of [
			'.paragraph:not(.chorus):not(.bridge)',
			'.paragraph.chorus',
			'.paragraph.bridge',
			'.row.comment:not(.italic):not(.box)',
			'.song-comment:not(.italic):not(.box)',
			'.song-comment.italic',
			'.song-comment.box'
		]) {
			const node = element(selector);
			for (const [side, minimum] of [
				['top', 0.35],
				['right', 0.5],
				['bottom', 0.65],
				['left', 0.8]
			] as const)
				expect(
					rem(node.style.getPropertyValue(`--block-pad-${side}`)),
					selector
				).toBeGreaterThanOrEqual(minimum);
		}
		for (const side of ['top', 'right', 'bottom', 'left'])
			expect(css).toContain(`padding-${side}: var(--block-pad-${side})`);
		expect(css).toContain('padding-left: calc(var(--block-pad-left) + 1.25em)');
	});

	it('C10: los rótulos de los tres bloques y de la copia expandida no reciben el margen interior', async () => {
		const styles = cloneViewerStyles(defaultUserPreferences.viewerStyles);
		for (const key of ['verse', 'chorus', 'bridge'] as const)
			styles.light[key].spacing = 'extra-large';
		const content =
			'{title: Estilos}\n{start_of_verse: V1}\n[C]Verso\n{end_of_verse}\n' +
			'{start_of_chorus: C1}\n[C]Estribillo\n{end_of_chorus}\n' +
			'{start_of_bridge: P1}\n[C]Puente\n{end_of_bridge}\n{chorus}';
		for (const presentationOnly of [false, true]) {
			await show(content, styles, presentationOnly, true);
			for (const selector of [
				'.section-label.label-verse',
				'.section-label.label-chorus',
				'.section-label.label-bridge',
				'.chorus-reference.expanded'
			]) {
				const label = element(selector);
				const block = label.nextElementSibling;
				if (!(block instanceof HTMLElement) || !block.classList.contains('paragraph'))
					throw new Error(`El rótulo ${selector} no precede a su bloque`);
				expect(rem(getComputedStyle(label).marginTop), selector).toBeGreaterThanOrEqual(32);
				expect(rem(getComputedStyle(block).marginTop), selector).toBe(0);
				expect(rem(getComputedStyle(block).marginBottom), selector).toBeGreaterThanOrEqual(48);
			}
			close();
		}
	});
});
