import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import SongViewer from '../../src/lib/components/SongViewer.svelte';
import { locale } from '../../src/lib/client/i18n.js';
import type { Song } from '../../src/lib/client/types.js';
import { defaultUserPreferences } from '../../src/lib/core/user-preferences.js';
import { cloneViewerStyles, themePaletteVariables } from '../../src/lib/core/viewer-styles.js';

// Texto exacto destinado a tests/components/transpose-marker-theme.spec.ts.
const css = readFileSync(resolve(process.cwd(), 'src/routes/layout.css'), 'utf8');

function rule(selector: string): string {
	const start = css.lastIndexOf(`${selector} {`);
	expect(start, `Falta la regla ${selector}`).toBeGreaterThanOrEqual(0);
	const end = css.indexOf('}', start);
	return css.slice(start, end + 1);
}

const song: Song = {
	id: 'transpose-theme-song',
	title: 'Tema',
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
let mounted: ReturnType<typeof mount> | null = null;

function close(): void {
	if (mounted) flushSync(() => unmount(mounted!));
	mounted = null;
	host.replaceChildren();
}

async function show(
	content: string,
	presentationOnly = false,
	showArrow = true,
	showNotice = true
): Promise<void> {
	flushSync(() => {
		mounted = mount(SongViewer, {
			target: host,
			props: {
				song: { ...song, content },
				preferences: {
					...defaultUserPreferences,
					showTranspose: showNotice,
					showInitialTranspose: true,
					showTransposeArrow: showArrow
				},
				presentationOnly,
				onPinChange: async () => true
			}
		});
	});
	await vi.waitFor(() => expect(host.querySelector('.chord-sheet')).not.toBeNull(), {
		timeout: 5000
	});
}

beforeEach(() => {
	host = document.createElement('div');
	document.body.append(host);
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
	localStorage.clear();
	vi.unstubAllGlobals();
});

describe('CH-065: aviso de transposición y tema', () => {
	it('C01 y C02: texto, flecha, borde y fondo usan la paleta activa', () => {
		const styles = cloneViewerStyles(defaultUserPreferences.viewerStyles);
		styles.light.palette.accent = '#123456';
		styles.light.palette.soft = '#e6d5c4';
		styles.dark.palette.accent = '#abcdef';
		styles.dark.palette.soft = '#182a3c';
		const palette = themePaletteVariables(styles);
		expect(palette).toContainEqual(['--theme-light-accent', '#123456']);
		expect(palette).toContainEqual(['--theme-light-soft', '#e6d5c4']);
		expect(palette).toContainEqual(['--theme-dark-accent', '#abcdef']);
		expect(palette).toContainEqual(['--theme-dark-soft', '#182a3c']);
		expect(rule(':root')).toContain('--accent: var(--theme-light-accent');
		expect(rule(":root[data-theme='dark']")).toContain('--accent: var(--theme-dark-accent');
		expect(rule(':root')).toContain('--soft: var(--theme-light-soft');
		expect(rule(":root[data-theme='dark']")).toContain('--soft: var(--theme-dark-soft');
		const marker = rule('.viewer .transpose-marker');
		expect(marker).toContain('color: var(--accent)');
		expect(marker).toContain('border: 1px solid var(--accent)');
		expect(marker).toContain('background: var(--soft)');
		expect(css).not.toContain('--viewer-transpose-color');
		expect(css).not.toContain('--viewer-transpose-border');
		expect(css).not.toContain('--viewer-transpose-background');
	});

	it('C02 y C03: el mismo aviso aparece en visor y presentación, dentro y fuera de bloques', async () => {
		const examples = [
			'{title: Tema}\n{key: C}\n{transpose: 2}\n[C]Fuera',
			'{title: Tema}\n{key: C}\n{start_of_verse}\n[C]Antes\n{transpose: 2}\n[C]Verso\n{end_of_verse}',
			'{title: Tema}\n{key: C}\n{start_of_chorus}\n[C]Antes\n{transpose: 2}\n[C]Estribillo\n{end_of_chorus}'
		];
		for (const content of examples) {
			for (const presentationOnly of [false, true]) {
				await show(content, presentationOnly);
				const markers = host.querySelectorAll('.transpose-marker');
				expect(markers).toHaveLength(1);
				expect(markers[0].textContent).toContain('2');
				expect(markers[0].querySelector('svg')?.getAttribute('stroke')).toBe('currentColor');
				close();
			}
		}
		await show(examples[1], false, false);
		expect(host.querySelectorAll('.transpose-marker')).toHaveLength(1);
		expect(host.querySelector('.transpose-marker svg')).toBeNull();
		close();
		await show(examples[1], false, true, false);
		expect(host.querySelector('.transpose-marker')).toBeNull();
	});
});
