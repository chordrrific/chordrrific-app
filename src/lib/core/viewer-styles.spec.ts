import { describe, expect, it } from 'vitest';
import { cleanUserPreferencesPatch } from './user-preferences.js';
import {
	captureThemeStyleColors,
	cleanViewerStyles,
	cloneViewerStyles,
	defaultViewerStyles,
	editorStyleVariables,
	personalizeTheme,
	selectThemePreset,
	themeColorKeys,
	themePaletteVariables,
	themePresetIds,
	themePresetPalettes,
	themePresetStyleColors,
	viewerStyleVariables
} from './viewer-styles.js';

function contrast(first: string, second: string): number {
	const luminance = (hex: string) => {
		const [red, green, blue] = [1, 3, 5].map((index) => {
			const channel = parseInt(hex.slice(index, index + 2), 16) / 255;
			return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
		});
		return red * 0.2126 + green * 0.7152 + blue * 0.0722;
	};
	const light = Math.max(luminance(first), luminance(second));
	const dark = Math.min(luminance(first), luminance(second));
	return (light + 0.05) / (dark + 0.05);
}

describe('viewer styles', () => {
	it('keeps light and dark values separate through validation and CSS variables', () => {
		const styles = cloneViewerStyles(defaultViewerStyles);
		styles.light = personalizeTheme(styles.light);
		styles.dark = personalizeTheme(styles.dark);
		styles.light.chord.color = '#123456';
		styles.dark.chord.color = '#abcdef';
		styles.light.customStyleColors = captureThemeStyleColors(styles.light);
		styles.dark.customStyleColors = captureThemeStyleColors(styles.dark);
		styles.light.bisLine.pattern = 'dashed';
		styles.dark.bisLine.pattern = 'dashed';
		const patch = cleanUserPreferencesPatch({ viewerStyles: styles });
		expect(patch.viewerStyles).toEqual(styles);
		const variables = viewerStyleVariables(styles);
		expect(variables).toContain('--song-light-chord-color:#123456');
		expect(variables).toContain('--song-dark-chord-color:#abcdef');
		expect(variables).toContain('--song-dark-bis-line-pattern:dashed');
		expect(defaultViewerStyles.light.chord.color).not.toBe('#123456');
		expect(editorStyleVariables(styles, 'light')).toContainEqual([
			'--editor-text-background',
			'#ffffff'
		]);
	});

	it('uses one typography and bis shape in both themes while retaining separate colors', () => {
		const styles = cloneViewerStyles(defaultViewerStyles);
		styles.light = personalizeTheme(styles.light);
		styles.dark = personalizeTheme(styles.dark);
		styles.light.title.size = 160;
		styles.dark.title.size = 210;
		styles.light.title.color = '#123456';
		styles.dark.title.color = '#abcdef';
		styles.light.customStyleColors = captureThemeStyleColors(styles.light);
		styles.dark.customStyleColors = captureThemeStyleColors(styles.dark);
		styles.light.bisLine.shape = 'square';
		styles.dark.bisLine.shape = 'rounded';
		styles.light.editor.text.size = 125;
		styles.dark.editor.text.size = 90;
		const cleaned = cleanViewerStyles(styles);
		expect(cleaned.dark.title.size).toBe(160);
		expect(cleaned.dark.bisLine.shape).toBe('square');
		expect(cleaned.dark.editor.text.size).toBe(125);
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
		styles.light.customStyleColors.text.title.color = 'url(javascript:bad)';
		expect(() => cleanViewerStyles(styles)).toThrow();
		const unsafeEditor = cloneViewerStyles(defaultViewerStyles);
		unsafeEditor.light.editor.directive.color = 'url(javascript:bad)';
		expect(() => cleanViewerStyles(unsafeEditor)).toThrow();
		const missingSelectionBackground = cloneViewerStyles(defaultViewerStyles);
		missingSelectionBackground.light.editor.selection.background = '';
		expect(() => cleanViewerStyles(missingSelectionBackground)).toThrow();
	});

	it('keeps separate theme palettes and restores defaults for older saved styles', () => {
		const styles = cloneViewerStyles(defaultViewerStyles);
		styles.light.palette.accent = '#123456';
		styles.dark.palette.accent = '#abcdef';
		const legacyStyles = styles as unknown as Record<string, Record<string, unknown>>;
		delete legacyStyles.light.palettePreset;
		delete legacyStyles.dark.palettePreset;
		delete legacyStyles.light.customPalette;
		delete legacyStyles.dark.customPalette;
		const pairs = themePaletteVariables(cleanViewerStyles(styles));
		expect(pairs).toContainEqual(['--theme-light-accent', '#123456']);
		expect(pairs).toContainEqual(['--theme-dark-accent', '#abcdef']);
		expect(pairs).toContainEqual(['--theme-light-danger', '#c83035']);
		expect(cleanViewerStyles(styles).light.palettePreset).toBe('custom');
		expect(cleanViewerStyles(styles).dark.customPalette.accent).toBe('#abcdef');
		const old = cloneViewerStyles(defaultViewerStyles) as unknown as Record<
			string,
			Record<string, unknown>
		>;
		delete old.light.palette;
		delete old.dark.palette;
		delete old.light.copyright;
		delete old.dark.copyright;
		delete old.light.editor;
		delete old.dark.editor;
		delete (old.light.customStyleColors as Record<string, unknown>).editor;
		delete (old.dark.customStyleColors as Record<string, unknown>).editor;
		expect(cleanViewerStyles(old).light.palette).toEqual(defaultViewerStyles.light.palette);
		expect(cleanViewerStyles(old).light.copyright).toEqual(defaultViewerStyles.light.copyright);
		expect(cleanViewerStyles(old).light.editor).toEqual(defaultViewerStyles.light.editor);
		const olderPalette = cloneViewerStyles(defaultViewerStyles) as unknown as {
			light: { palette: Record<string, string> };
			dark: { palette: Record<string, string> };
		};
		delete olderPalette.light.palette.danger;
		delete olderPalette.dark.palette.highlight;
		expect(cleanViewerStyles(olderPalette).light.palette.danger).toBe('#c83035');
		expect(cleanViewerStyles(olderPalette).dark.palette.highlight).toBe('#f4c95b');
		const legacyPreset = cloneViewerStyles(defaultViewerStyles);
		legacyPreset.light = selectThemePreset(legacyPreset.light, 'light', 'ocean');
		const legacyLight = legacyPreset.light as unknown as Record<string, unknown>;
		delete legacyLight.editor;
		delete (legacyLight.customStyleColors as Record<string, unknown>).editor;
		expect(cleanViewerStyles(legacyPreset).light.editor.chord.color).toBe(
			themePresetPalettes.light.ocean.accent
		);
		styles.dark.palette.surface = 'url(javascript:bad)';
		expect(() => cleanViewerStyles(styles)).toThrow();
	});

	it('provides ten distinct opaque palettes per mode and keeps a separate custom palette', () => {
		for (const theme of ['light', 'dark'] as const) {
			expect(themePresetIds).toHaveLength(10);
			const palettes = themePresetIds.map((id) => themePresetPalettes[theme][id]);
			expect(palettes[0]).toEqual(defaultViewerStyles[theme].palette);
			expect(new Set(palettes.map((palette) => palette.accent)).size).toBe(10);
			for (const palette of palettes) {
				for (const key of themeColorKeys) expect(palette[key]).toMatch(/^#[0-9a-f]{6}$/);
				expect(contrast(palette.ink, palette.surface)).toBeGreaterThanOrEqual(4.5);
				expect(contrast(palette.accent, palette.surface)).toBeGreaterThanOrEqual(4.5);
				expect(contrast(palette.chipInk, palette.chip)).toBeGreaterThanOrEqual(4.5);
			}
			for (const id of themePresetIds) {
				const editor = themePresetStyleColors(theme, id).editor;
				for (const key of ['text', 'chord', 'directive', 'parameter', 'value'] as const)
					expect(contrast(editor[key].color, editor.text.background)).toBeGreaterThanOrEqual(4.5);
				expect(editor.selection.background).not.toBe(editor.directiveHighlight.background);
				expect(
					contrast(editor.selection.color, editor.selection.background)
				).toBeGreaterThanOrEqual(4.5);
				expect(
					contrast(editor.directiveHighlight.color, editor.directiveHighlight.background)
				).toBeGreaterThanOrEqual(4.5);
			}
		}
		const styles = cloneViewerStyles(defaultViewerStyles);
		styles.light = selectThemePreset(styles.light, 'light', 'ocean');
		styles.light.customPalette.accent = '#123456';
		expect(cleanViewerStyles(styles).light.customPalette.accent).toBe('#123456');
		styles.light.chord.color = '#123456';
		expect(() => cleanViewerStyles(styles)).toThrow();
		styles.light.chord.color = themePresetPalettes.light.ocean.accent;
		styles.light.palette.accent = '#123456';
		expect(() => cleanViewerStyles(styles)).toThrow();
	});

	it('switches all song colors with a preset and preserves custom colors across switches', () => {
		const styles = cloneViewerStyles(defaultViewerStyles);
		styles.light.title.size = 165;
		styles.light = selectThemePreset(styles.light, 'light', 'violet');
		expect(styles.light.palette.accent).toBe(themePresetPalettes.light.violet.accent);
		expect(styles.light.chord.color).toBe(themePresetPalettes.light.violet.accent);
		expect(styles.light.subtitle.color).toBe(themePresetPalettes.light.violet.muted);
		expect(styles.light.chorus.background).toBe(themePresetPalettes.light.violet.soft);
		expect(styles.light.bisLine.color).toBe(themePresetPalettes.light.violet.muted);
		expect(styles.light.editor.text.background).toBe(themePresetPalettes.light.violet.surface);
		expect(styles.light.editor.chord.color).toBe(themePresetPalettes.light.violet.accent);
		expect(styles.light.editor.directive.color).not.toBe(
			defaultViewerStyles.light.editor.directive.color
		);
		expect(styles.light.editor.selection.background).toBe(
			themePresetStyleColors('light', 'violet').editor.selection.background
		);
		expect(styles.light.title.size).toBe(165);
		styles.light = personalizeTheme(styles.light);
		styles.light.chord.color = '#123456';
		styles.light.editor.directive.color = '#234567';
		styles.light.editor.selection.background = '#abcdef';
		styles.light.editor.selection.color = '#123456';
		styles.light.customStyleColors.text.chord.color = '#123456';
		styles.light.customStyleColors.editor.directive.color = '#234567';
		styles.light.customStyleColors.editor.selection.background = '#abcdef';
		styles.light.customStyleColors.editor.selection.color = '#123456';
		styles.light.palette.accent = '#654321';
		styles.light.customPalette.accent = '#654321';
		styles.light = selectThemePreset(styles.light, 'light', 'ocean');
		expect(styles.light.chord.color).toBe(themePresetPalettes.light.ocean.accent);
		styles.light = selectThemePreset(styles.light, 'light', 'custom');
		expect(styles.light.chord.color).toBe('#123456');
		expect(styles.light.editor.directive.color).toBe('#234567');
		expect(styles.light.editor.selection).toMatchObject({
			background: '#abcdef',
			color: '#123456'
		});
		expect(styles.light.palette.accent).toBe('#654321');
		expect(cleanViewerStyles(styles).light.customStyleColors.text.chord.color).toBe('#123456');
		expect(styles.dark.palettePreset).toBe('default');
	});

	it('accepts reactive proxy values when selecting a theme', () => {
		const reactive = {
			light: new Proxy(cloneViewerStyles(defaultViewerStyles).light, {}),
			dark: new Proxy(cloneViewerStyles(defaultViewerStyles).dark, {})
		};
		const selected = selectThemePreset(reactive.light, 'light', 'ocean');
		expect(selected.palettePreset).toBe('ocean');
		expect(selected.palette.accent).toBe(themePresetPalettes.light.ocean.accent);
		const copied = cloneViewerStyles(reactive);
		copied.light.customPalette.accent = '#123456';
		expect(reactive.light.customPalette.accent).toBe(defaultViewerStyles.light.palette.accent);
	});

	it('recognizes previously edited song colors as a custom theme', () => {
		const old = cloneViewerStyles(defaultViewerStyles) as unknown as Record<
			string,
			Record<string, unknown>
		>;
		delete old.light.customStyleColors;
		delete old.dark.customStyleColors;
		(old.light.chord as { color: string }).color = '#123456';
		const cleaned = cleanViewerStyles(old);
		expect(cleaned.light.palettePreset).toBe('custom');
		expect(cleaned.light.customStyleColors.text.chord.color).toBe('#123456');
	});

	it('adds independent editor highlight and selection colors to older preferences', () => {
		const old = cloneViewerStyles(defaultViewerStyles) as unknown as Record<
			string,
			Record<string, unknown>
		>;
		for (const theme of ['light', 'dark'] as const) {
			delete (old[theme].editor as Record<string, unknown>).directiveHighlight;
			delete (old[theme].editor as Record<string, unknown>).selection;
			const custom = old[theme].customStyleColors as { editor: Record<string, unknown> };
			delete custom.editor.directiveHighlight;
			delete custom.editor.selection;
		}
		const cleaned = cleanViewerStyles(old);
		for (const theme of ['light', 'dark'] as const) {
			expect(cleaned[theme].palettePreset).toBe('default');
			expect(cleaned[theme].editor.directiveHighlight).toEqual(
				defaultViewerStyles[theme].editor.directiveHighlight
			);
			expect(cleaned[theme].editor.selection).toEqual(defaultViewerStyles[theme].editor.selection);
		}
		const oldPreset = cloneViewerStyles(defaultViewerStyles);
		oldPreset.light = selectThemePreset(oldPreset.light, 'light', 'ocean');
		delete (oldPreset.light.editor as unknown as Record<string, unknown>).selection;
		delete (oldPreset.light.editor as unknown as Record<string, unknown>).directiveHighlight;
		delete (oldPreset.light.customStyleColors.editor as unknown as Record<string, unknown>)
			.selection;
		delete (oldPreset.light.customStyleColors.editor as unknown as Record<string, unknown>)
			.directiveHighlight;
		const restored = cleanViewerStyles(oldPreset);
		expect(restored.light.palettePreset).toBe('ocean');
		expect(restored.light.editor.selection.background).toBe(
			themePresetStyleColors('light', 'ocean').editor.selection.background
		);
	});
});
