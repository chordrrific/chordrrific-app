import { describe, expect, it } from 'vitest';
import { cleanUserPreferencesPatch } from './user-preferences.js';
import {
	cleanViewerStyles,
	cloneViewerStyles,
	defaultViewerStyles,
	themePaletteVariables,
	viewerStyleVariables
} from './viewer-styles.js';

describe('viewer styles', () => {
	it('keeps light and dark values separate through validation and CSS variables', () => {
		const styles = cloneViewerStyles(defaultViewerStyles);
		styles.light.chord.color = '#123456';
		styles.dark.chord.color = '#abcdef';
		styles.light.bisLine.pattern = 'dashed';
		styles.dark.bisLine.pattern = 'dashed';
		const patch = cleanUserPreferencesPatch({ viewerStyles: styles });
		expect(patch.viewerStyles).toEqual(styles);
		const variables = viewerStyleVariables(styles);
		expect(variables).toContain('--song-light-chord-color:#123456');
		expect(variables).toContain('--song-dark-chord-color:#abcdef');
		expect(variables).toContain('--song-dark-bis-line-pattern:dashed');
		expect(defaultViewerStyles.light.chord.color).not.toBe('#123456');
	});

	it('uses one typography and bis shape in both themes while retaining separate colors', () => {
		const styles = cloneViewerStyles(defaultViewerStyles);
		styles.light.title.size = 160;
		styles.dark.title.size = 210;
		styles.light.title.color = '#123456';
		styles.dark.title.color = '#abcdef';
		styles.light.bisLine.shape = 'square';
		styles.dark.bisLine.shape = 'rounded';
		const cleaned = cleanViewerStyles(styles);
		expect(cleaned.dark.title.size).toBe(160);
		expect(cleaned.dark.bisLine.shape).toBe('square');
		expect(cleaned.light.title.color).toBe('#123456');
		expect(cleaned.dark.title.color).toBe('#abcdef');
		expect(styles.dark.title.size).toBe(210);
	});

	it('rejects unsafe colors, unknown elements and invalid bis line widths', () => {
		const styles = cloneViewerStyles(defaultViewerStyles);
		styles.light.title.color = 'red; background: blue';
		expect(() => cleanViewerStyles(styles)).toThrow();
		styles.light.title.color = '#123456';
		styles.dark.bisLine.width = 0;
		expect(() => cleanViewerStyles(styles)).toThrow();
		styles.dark.bisLine.width = 2;
		expect(() => cleanViewerStyles({ ...styles, unknown: {} })).toThrow();
	});

	it('keeps separate theme palettes and restores defaults for older saved styles', () => {
		const styles = cloneViewerStyles(defaultViewerStyles);
		styles.light.palette.accent = '#123456';
		styles.dark.palette.accent = '#abcdef';
		const pairs = themePaletteVariables(cleanViewerStyles(styles));
		expect(pairs).toContainEqual(['--theme-light-accent', '#123456']);
		expect(pairs).toContainEqual(['--theme-dark-accent', '#abcdef']);
		expect(pairs).toContainEqual(['--theme-light-danger', '#c83035']);
		const old = cloneViewerStyles(defaultViewerStyles) as unknown as Record<
			string,
			Record<string, unknown>
		>;
		delete old.light.palette;
		delete old.dark.palette;
		delete old.light.copyright;
		delete old.dark.copyright;
		expect(cleanViewerStyles(old).light.palette).toEqual(defaultViewerStyles.light.palette);
		expect(cleanViewerStyles(old).light.copyright).toEqual(defaultViewerStyles.light.copyright);
		const olderPalette = cloneViewerStyles(defaultViewerStyles) as unknown as {
			light: { palette: Record<string, string> };
			dark: { palette: Record<string, string> };
		};
		delete olderPalette.light.palette.danger;
		delete olderPalette.dark.palette.highlight;
		expect(cleanViewerStyles(olderPalette).light.palette.danger).toBe('#c83035');
		expect(cleanViewerStyles(olderPalette).dark.palette.highlight).toBe('#f4c95b');
		styles.dark.palette.surface = 'url(javascript:bad)';
		expect(() => cleanViewerStyles(styles)).toThrow();
	});
});
