import { describe, expect, it } from 'vitest';
import { cleanUserPreferencesPatch } from '../../src/lib/core/user-preferences.js';
import * as styleModel from '../../src/lib/core/viewer-styles.js';
import {
	cleanViewerStyles,
	cloneViewerStyles,
	defaultViewerStyles,
	personalizeTheme
} from '../../src/lib/core/viewer-styles.js';

// Texto exacto destinado a tests/components/block-layout.spec.ts.
type Side = 'top' | 'right' | 'bottom' | 'left';
type Borders = Record<Side, 'off' | 'thin' | 'medium' | 'thick' | 'double'>;
const off: Borders = { top: 'off', right: 'off', bottom: 'off', left: 'off' };
const defaults = {
	verse: off,
	chorus: { ...off, left: 'thick' },
	bridge: { ...off, left: 'medium' },
	commentStandard: off,
	commentItalic: off,
	commentBox: { top: 'thin', right: 'thin', bottom: 'thin', left: 'thin' }
} as const;
const keys = Object.keys(defaults) as (keyof typeof defaults)[];

function stylesWithVerse(patch: Record<string, unknown>) {
	const styles = cloneViewerStyles(defaultViewerStyles);
	Object.assign(styles.light.verse, patch);
	return styles;
}

describe('CH-064: preferencias de espaciado y bordes', () => {
	it('C02 y C07: seis estilos conservan espaciado y bordes iniciales, incluso en datos antiguos', () => {
		for (const theme of ['light', 'dark'] as const) {
			for (const key of keys)
				expect(defaultViewerStyles[theme][key]).toMatchObject({
					spacing: 'normal',
					borders: defaults[key]
				});
			expect(defaultViewerStyles[theme].title).not.toHaveProperty('spacing');
		}
		const legacy = cloneViewerStyles(defaultViewerStyles) as unknown as Record<
			'light' | 'dark',
			Record<string, Record<string, unknown>>
		>;
		for (const theme of ['light', 'dark'] as const)
			for (const key of keys) {
				Reflect.deleteProperty(legacy[theme][key], 'spacing');
				Reflect.deleteProperty(legacy[theme][key], 'borders');
			}
		const cleaned = cleanViewerStyles(legacy);
		for (const theme of ['light', 'dark'] as const)
			for (const key of keys)
				expect(cleaned[theme][key]).toMatchObject({
					spacing: 'normal',
					borders: defaults[key]
				});
	});

	it('C01, C04 y C07: guarda un único nivel y cada lado sin mezclar los temas', () => {
		const borders: Borders = { top: 'thin', right: 'off', bottom: 'double', left: 'thick' };
		const styles = stylesWithVerse({ spacing: 'very-large', borders });
		styles.light = personalizeTheme(styles.light);
		styles.dark = personalizeTheme(styles.dark);
		styles.light.palette.accent = '#123456';
		styles.light.customPalette.accent = '#123456';
		styles.dark.palette.accent = '#abcdef';
		styles.dark.customPalette.accent = '#abcdef';
		const cleaned = cleanViewerStyles(styles);
		expect(cleaned.light.verse).toMatchObject({ spacing: 'very-large', borders });
		expect(cleaned.dark.verse).toMatchObject({ spacing: 'very-large', borders });
		expect(cleaned.light.palette.accent).toBe('#123456');
		expect(cleaned.dark.palette.accent).toBe('#abcdef');
		expect(cleanUserPreferencesPatch({ viewerStyles: styles }).viewerStyles).toEqual(cleaned);
	});

	it('C07: rechaza niveles, lados y estilos de borde desconocidos', () => {
		expect(() => cleanViewerStyles(stylesWithVerse({ spacing: 'gigantic' }))).toThrow();
		expect(() =>
			cleanViewerStyles(stylesWithVerse({ borders: { ...off, top: 'wave' } }))
		).toThrow();
		expect(() =>
			cleanViewerStyles(stylesWithVerse({ borders: { ...off, diagonal: 'thin' } }))
		).toThrow();
	});

	it('C08: entre dos elementos conserva solo el mayor incremento', () => {
		const model = styleModel as unknown as {
			blockSpacingIncrementRem?: (previous: string, next: string) => number;
		};
		expect(model.blockSpacingIncrementRem).toBeTypeOf('function');
		expect(model.blockSpacingIncrementRem?.('normal', 'normal')).toBe(0);
		expect(model.blockSpacingIncrementRem?.('large', 'extra-large')).toBe(2);
		expect(model.blockSpacingIncrementRem?.('extra-large', 'very-large')).toBe(2);
	});
});
