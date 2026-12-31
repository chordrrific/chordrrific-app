import { ValidationError } from './validation.js';

export const viewerStyleKeys = [
	'title',
	'subtitle',
	'byline',
	'copyright',
	'verse',
	'chorus',
	'bridge',
	'chord',
	'annotation',
	'commentStandard',
	'commentItalic',
	'commentBox',
	'bisText',
	'bisComment',
	'labelVerse',
	'labelChorus',
	'labelBridge'
] as const;
export type ViewerStyleKey = (typeof viewerStyleKeys)[number];
export const blockStyleKeys = [
	'verse',
	'chorus',
	'bridge',
	'commentStandard',
	'commentItalic',
	'commentBox'
] as const;
export type BlockStyleKey = (typeof blockStyleKeys)[number];
export const blockSpacingLevels = ['normal', 'large', 'very-large', 'extra-large'] as const;
export type BlockSpacing = (typeof blockSpacingLevels)[number];
export const blockBorderStyles = ['off', 'thin', 'medium', 'thick', 'double'] as const;
export type BlockBorderStyle = (typeof blockBorderStyles)[number];
export const blockBorderSides = ['top', 'right', 'bottom', 'left'] as const;
export type BlockBorderSide = (typeof blockBorderSides)[number];
export type BlockBorders = Record<BlockBorderSide, BlockBorderStyle>;
const spacingInRem: Record<BlockSpacing, number> = {
	normal: 0,
	large: 0.5,
	'very-large': 1,
	'extra-large': 2
};
const emptyBorders: BlockBorders = { top: 'off', right: 'off', bottom: 'off', left: 'off' };
const defaultBorders: Record<BlockStyleKey, BlockBorders> = {
	verse: { ...emptyBorders },
	chorus: { ...emptyBorders, left: 'thick' },
	bridge: { ...emptyBorders, left: 'medium' },
	commentStandard: { ...emptyBorders },
	commentItalic: { ...emptyBorders },
	commentBox: { top: 'thin', right: 'thin', bottom: 'thin', left: 'thin' }
};

export function isBlockStyleKey(key: ViewerStyleKey): key is BlockStyleKey {
	return blockStyleKeys.includes(key as BlockStyleKey);
}

export function blockSpacingIncrementRem(previous: BlockSpacing, next: BlockSpacing): number {
	return Math.max(spacingInRem[previous], spacingInRem[next]);
}

export function nextBlockBorderStyle(style: BlockBorderStyle): BlockBorderStyle {
	return blockBorderStyles[(blockBorderStyles.indexOf(style) + 1) % blockBorderStyles.length];
}

export const editorStyleKeys = [
	'text',
	'chord',
	'directive',
	'parameter',
	'value',
	'directiveHighlight',
	'selection'
] as const;
export type EditorStyleKey = (typeof editorStyleKeys)[number];
export type ViewerTheme = 'light' | 'dark';
export type ViewerTextStyle = {
	color: string;
	background: string;
	size: number;
	weight: number;
	italic: boolean;
	spacing?: BlockSpacing;
	borders?: BlockBorders;
};
export type ViewerLineStyle = {
	color: string;
	width: number;
	pattern: 'solid' | 'dashed' | 'dotted';
	shape: 'rounded' | 'square';
};
export const themeColorKeys = [
	'accent',
	'ink',
	'muted',
	'canvas',
	'surface',
	'soft',
	'border',
	'chip',
	'chipInk',
	'danger',
	'highlight',
	'highlightInk'
] as const;
export type ThemeColorKey = (typeof themeColorKeys)[number];
export type ThemePalette = Record<ThemeColorKey, string>;
export const themePresetIds = [
	'default',
	'ocean',
	'indigo',
	'violet',
	'rose',
	'coral',
	'amber',
	'sage',
	'teal',
	'slate'
] as const;
export type ThemePresetId = (typeof themePresetIds)[number] | 'custom';
export type ThemeStyleColors = {
	text: Record<ViewerStyleKey, Pick<ViewerTextStyle, 'color' | 'background'>>;
	editor: Record<EditorStyleKey, Pick<ViewerTextStyle, 'color' | 'background'>>;
	bisLine: string;
};
export type ViewerThemeStyles = Record<ViewerStyleKey, ViewerTextStyle> & {
	editor: Record<EditorStyleKey, ViewerTextStyle>;
	bisLine: ViewerLineStyle;
	palette: ThemePalette;
	palettePreset: ThemePresetId;
	customPalette: ThemePalette;
	customStyleColors: ThemeStyleColors;
};
export type ViewerStyles = Record<ViewerTheme, ViewerThemeStyles>;

function textStyle(
	color: string,
	size = 100,
	weight = 400,
	background = '',
	italic = false
): ViewerTextStyle {
	return { color, background, size, weight, italic };
}

function blockStyle(style: ViewerTextStyle, key: BlockStyleKey): ViewerTextStyle {
	return { ...style, spacing: 'normal', borders: { ...defaultBorders[key] } };
}

function themeStyles(
	dark: boolean
): Omit<ViewerThemeStyles, 'palettePreset' | 'customPalette' | 'customStyleColors'> {
	const ink = dark ? '#e5eee9' : '#182b28';
	const accent = dark ? '#85dab0' : '#14634e';
	return {
		title: textStyle(ink, 180, 700),
		subtitle: textStyle(dark ? '#b7d5c3' : '#465e51', 120),
		byline: textStyle(dark ? '#9eb4a5' : '#65756a', 95),
		copyright: textStyle(dark ? '#9eb4a5' : '#65756a', 85),
		verse: blockStyle(textStyle(ink), 'verse'),
		chorus: blockStyle(textStyle(ink, 100, 400, dark ? '#273b32' : '#f0f5f2'), 'chorus'),
		bridge: blockStyle(textStyle(ink), 'bridge'),
		chord: textStyle(accent, 100, 700),
		annotation: textStyle(accent, 100, 700),
		commentStandard: blockStyle(
			textStyle(ink, 100, 400, dark ? '#303b36' : '#ecefed'),
			'commentStandard'
		),
		commentItalic: blockStyle(
			textStyle(ink, 100, 400, dark ? '#303b36' : '#ecefed', true),
			'commentItalic'
		),
		commentBox: blockStyle(textStyle(ink), 'commentBox'),
		bisText: textStyle(dark ? '#e5eee9' : '#29433a', 95),
		bisComment: textStyle(dark ? '#a9bdb3' : '#6a7b72', 78),
		labelVerse: textStyle(accent, 95, 400, dark ? '#263a30' : '#e8ece9'),
		labelChorus: textStyle(accent, 95, 400, dark ? '#263a30' : '#e8ece9'),
		labelBridge: textStyle(accent, 95, 400, dark ? '#263a30' : '#e8ece9'),
		editor: {
			text: textStyle(ink, 100, 400, dark ? '#1d2926' : '#ffffff'),
			chord: textStyle(dark ? '#8de1ae' : '#136a47', 100, 700),
			directive: textStyle(dark ? '#c5a7ff' : '#6747a2'),
			parameter: textStyle(dark ? '#ffbb8f' : '#a64c1c'),
			value: textStyle(dark ? '#96caff' : '#216699'),
			directiveHighlight: textStyle(
				dark ? '#241c08' : '#302509',
				100,
				400,
				dark ? '#f4c95b' : '#ffda69'
			),
			selection: textStyle(dark ? '#102331' : '#142733', 100, 400, dark ? '#8db7d4' : '#bddaf0')
		},
		bisLine: { color: dark ? '#91b9a0' : '#718f80', width: 2, pattern: 'solid', shape: 'rounded' },
		palette: dark
			? {
					accent: '#80d8ad',
					ink: '#e5eee9',
					muted: '#a9bdb3',
					canvas: '#121b18',
					surface: '#1d2926',
					soft: '#263a30',
					border: '#34463d',
					chip: '#b9e8ca',
					chipInk: '#173225',
					danger: '#ff7479',
					highlight: '#f4c95b',
					highlightInk: '#241c08'
				}
			: {
					accent: '#15634f',
					ink: '#182b28',
					muted: '#63746c',
					canvas: '#f5f7f3',
					surface: '#ffffff',
					soft: '#edf3ee',
					border: '#dce6df',
					chip: '#254b3e',
					chipInk: '#ffffff',
					danger: '#c83035',
					highlight: '#ffda69',
					highlightInk: '#302509'
				}
	};
}

function withPaletteSelection(
	styles: Omit<ViewerThemeStyles, 'palettePreset' | 'customPalette' | 'customStyleColors'>
): ViewerThemeStyles {
	return {
		...styles,
		palettePreset: 'default',
		customPalette: { ...styles.palette },
		customStyleColors: captureThemeStyleColors(styles)
	};
}

export const defaultViewerStyles: ViewerStyles = {
	light: withPaletteSelection(themeStyles(false)),
	dark: withPaletteSelection(themeStyles(true))
};

function mixHex(first: string, second: string, secondWeight: number): string {
	const channels = [1, 3, 5].map((index) =>
		Math.round(
			parseInt(first.slice(index, index + 2), 16) * (1 - secondWeight) +
				parseInt(second.slice(index, index + 2), 16) * secondWeight
		)
	);
	return `#${channels.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`;
}

function presetPalette(theme: ViewerTheme, accent: string, tint: string): ThemePalette {
	if (theme === 'light') {
		return {
			accent,
			ink: mixHex(tint, '#111827', 0.8),
			muted: mixHex(tint, '#334155', 0.55),
			canvas: mixHex(tint, '#ffffff', 0.77),
			surface: mixHex(tint, '#ffffff', 0.94),
			soft: mixHex(tint, '#ffffff', 0.6),
			border: mixHex(tint, '#64748b', 0.2),
			chip: accent,
			chipInk: '#ffffff',
			danger: '#ad3035',
			highlight: '#ffda69',
			highlightInk: '#302509'
		};
	}
	return {
		accent,
		ink: mixHex(tint, '#ffffff', 0.88),
		muted: mixHex(tint, '#ffffff', 0.68),
		canvas: tint,
		surface: mixHex(tint, '#ffffff', 0.07),
		soft: mixHex(tint, '#ffffff', 0.12),
		border: mixHex(tint, '#ffffff', 0.24),
		chip: mixHex(accent, '#ffffff', 0.26),
		chipInk: mixHex(tint, '#000000', 0.3),
		danger: '#ff8185',
		highlight: '#f4c95b',
		highlightInk: '#241c08'
	};
}

const presetSeeds = {
	ocean: { light: ['#155e9a', '#b9daf1'], dark: ['#83caff', '#101c2a'] },
	indigo: { light: ['#414eb0', '#c8cef4'], dark: ['#a5b4fc', '#171a30'] },
	violet: { light: ['#6c3e9b', '#e1c9f1'], dark: ['#d6a5ff', '#22172c'] },
	rose: { light: ['#9d3567', '#f4cfdf'], dark: ['#f8a5c9', '#291923'] },
	coral: { light: ['#9d4c37', '#f4d8cb'], dark: ['#ffae91', '#291c19'] },
	amber: { light: ['#825a13', '#f2e4bb'], dark: ['#f3c878', '#292217'] },
	sage: { light: ['#436b36', '#dceacb'], dark: ['#abd595', '#1b251a'] },
	teal: { light: ['#136d70', '#c6e8e4'], dark: ['#83d6d2', '#142626'] },
	slate: { light: ['#445c75', '#d4e0ea'], dark: ['#b8cadb', '#1b232d'] }
} as const;

export const themePresetPalettes: Record<
	ViewerTheme,
	Record<(typeof themePresetIds)[number], ThemePalette>
> = {
	light: {
		default: defaultViewerStyles.light.palette,
		...Object.fromEntries(
			Object.entries(presetSeeds).map(([id, seed]) => [
				id,
				presetPalette('light', seed.light[0], seed.light[1])
			])
		)
	} as Record<(typeof themePresetIds)[number], ThemePalette>,
	dark: {
		default: defaultViewerStyles.dark.palette,
		...Object.fromEntries(
			Object.entries(presetSeeds).map(([id, seed]) => [
				id,
				presetPalette('dark', seed.dark[0], seed.dark[1])
			])
		)
	} as Record<(typeof themePresetIds)[number], ThemePalette>
};

export function captureThemeStyleColors(
	styles: Pick<ViewerThemeStyles, ViewerStyleKey | 'bisLine' | 'editor'>
): ThemeStyleColors {
	return {
		text: Object.fromEntries(
			viewerStyleKeys.map((key) => [
				key,
				{ color: styles[key].color, background: styles[key].background }
			])
		) as ThemeStyleColors['text'],
		editor: Object.fromEntries(
			editorStyleKeys.map((key) => [
				key,
				{ color: styles.editor[key].color, background: styles.editor[key].background }
			])
		) as ThemeStyleColors['editor'],
		bisLine: styles.bisLine.color
	};
}

export function themePresetStyleColors(
	theme: ViewerTheme,
	preset: (typeof themePresetIds)[number]
): ThemeStyleColors {
	if (preset === 'default') return captureThemeStyleColors(defaultViewerStyles[theme]);
	const palette = themePresetPalettes[theme][preset];
	const text = Object.fromEntries(
		viewerStyleKeys.map((key) => {
			let color = palette.ink;
			let background = '';
			if (['subtitle', 'byline', 'copyright', 'bisComment'].includes(key)) color = palette.muted;
			if (['chord', 'annotation', 'labelVerse', 'labelChorus', 'labelBridge'].includes(key))
				color = palette.accent;
			if (
				[
					'chorus',
					'commentStandard',
					'commentItalic',
					'labelVerse',
					'labelChorus',
					'labelBridge'
				].includes(key)
			)
				background = palette.soft;
			return [key, { color, background }];
		})
	) as ThemeStyleColors['text'];
	const editor = {
		text: { color: palette.ink, background: palette.surface },
		chord: { color: palette.accent, background: '' },
		directive: {
			color: mixHex(palette.accent, theme === 'dark' ? '#c5a7ff' : '#6747a2', 0.6),
			background: ''
		},
		parameter: {
			color: mixHex(palette.accent, theme === 'dark' ? '#ffbb8f' : '#a64c1c', 0.6),
			background: ''
		},
		value: {
			color: mixHex(palette.accent, theme === 'dark' ? '#96caff' : '#216699', 0.6),
			background: ''
		},
		directiveHighlight: { color: palette.highlightInk, background: palette.highlight },
		selection: {
			color: theme === 'dark' ? palette.canvas : palette.ink,
			background: mixHex(theme === 'dark' ? '#8db7d4' : '#bddaf0', palette.accent, 0.2)
		}
	};
	return { text, editor, bisLine: palette.muted };
}

function applyThemeStyleColors(styles: ViewerThemeStyles, colors: ThemeStyleColors): void {
	for (const key of viewerStyleKeys) styles[key] = { ...styles[key], ...colors.text[key] };
	for (const key of editorStyleKeys)
		styles.editor[key] = { ...styles.editor[key], ...colors.editor[key] };
	styles.bisLine = { ...styles.bisLine, color: colors.bisLine };
}

export function selectThemePreset(
	styles: ViewerThemeStyles,
	theme: ViewerTheme,
	preset: ThemePresetId
): ViewerThemeStyles {
	const next = {
		...styles,
		editor: Object.fromEntries(
			editorStyleKeys.map((key) => [key, { ...styles.editor[key] }])
		) as ViewerThemeStyles['editor']
	};
	const colors =
		preset === 'custom' ? next.customStyleColors : themePresetStyleColors(theme, preset);
	next.palettePreset = preset;
	next.palette = {
		...(preset === 'custom' ? next.customPalette : themePresetPalettes[theme][preset])
	};
	applyThemeStyleColors(next, colors);
	return next;
}

export function personalizeTheme(styles: ViewerThemeStyles): ViewerThemeStyles {
	return {
		...styles,
		palettePreset: 'custom',
		customPalette: { ...styles.palette },
		customStyleColors: captureThemeStyleColors(styles)
	};
}

function matchingPreset(theme: ViewerTheme, palette: ThemePalette): ThemePresetId {
	return (
		themePresetIds.find((id) =>
			themeColorKeys.every(
				(key) => palette[key].toLowerCase() === themePresetPalettes[theme][id][key]
			)
		) ?? 'custom'
	);
}

const hexColor = /^#[0-9a-fA-F]{6}$/;
function object(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readThemeStyleColors(value: unknown, theme: ViewerTheme): ThemeStyleColors {
	if (
		!object(value) ||
		Object.keys(value).some((key) => key !== 'text' && key !== 'editor' && key !== 'bisLine') ||
		!object(value.text) ||
		Object.keys(value.text).some((key) => !viewerStyleKeys.includes(key as ViewerStyleKey)) ||
		typeof value.bisLine !== 'string' ||
		!hexColor.test(value.bisLine)
	)
		throw new ValidationError(`Invalid custom viewer style colors: ${theme}`);
	const text = {} as ThemeStyleColors['text'];
	for (const key of viewerStyleKeys) {
		const entry = value.text[key];
		if (
			!object(entry) ||
			Object.keys(entry).some((field) => field !== 'color' && field !== 'background') ||
			typeof entry.color !== 'string' ||
			!hexColor.test(entry.color) ||
			typeof entry.background !== 'string' ||
			(entry.background !== '' && !hexColor.test(entry.background))
		)
			throw new ValidationError(`Invalid custom viewer style color: ${theme}.${key}`);
		text[key] = { color: entry.color, background: entry.background };
	}
	const editor = {} as ThemeStyleColors['editor'];
	const editorSource = value.editor;
	if (
		editorSource !== undefined &&
		(!object(editorSource) ||
			Object.keys(editorSource).some((key) => !editorStyleKeys.includes(key as EditorStyleKey)))
	)
		throw new ValidationError(`Invalid custom editor colors: ${theme}`);
	for (const key of editorStyleKeys) {
		const entry =
			editorSource === undefined || editorSource[key] === undefined
				? defaultViewerStyles[theme].editor[key]
				: editorSource[key];
		if (
			!object(entry) ||
			(editorSource !== undefined &&
				editorSource[key] !== undefined &&
				Object.keys(entry).some((field) => field !== 'color' && field !== 'background')) ||
			typeof entry.color !== 'string' ||
			!hexColor.test(entry.color) ||
			typeof entry.background !== 'string' ||
			(entry.background !== '' && !hexColor.test(entry.background)) ||
			((key === 'directiveHighlight' || key === 'selection') && entry.background === '')
		)
			throw new ValidationError(`Invalid custom editor color: ${theme}.${key}`);
		editor[key] = { color: entry.color, background: entry.background };
	}
	return { text, editor, bisLine: value.bisLine };
}

function sameThemeStyleColors(first: ThemeStyleColors, second: ThemeStyleColors): boolean {
	return (
		first.bisLine.toLowerCase() === second.bisLine.toLowerCase() &&
		viewerStyleKeys.every(
			(key) =>
				first.text[key].color.toLowerCase() === second.text[key].color.toLowerCase() &&
				first.text[key].background.toLowerCase() === second.text[key].background.toLowerCase()
		) &&
		editorStyleKeys.every(
			(key) =>
				first.editor[key].color.toLowerCase() === second.editor[key].color.toLowerCase() &&
				first.editor[key].background.toLowerCase() === second.editor[key].background.toLowerCase()
		)
	);
}

function readEditorStyles(value: unknown, theme: ViewerTheme): ViewerThemeStyles['editor'] {
	if (
		!object(value) ||
		Object.keys(value).some((key) => !editorStyleKeys.includes(key as EditorStyleKey))
	)
		throw new ValidationError(`Invalid editor styles: ${theme}`);
	const editor = {} as ViewerThemeStyles['editor'];
	for (const key of editorStyleKeys) {
		const entry = value[key] ?? defaultViewerStyles[theme].editor[key];
		if (
			!object(entry) ||
			Object.keys(entry).some(
				(field) => !['color', 'background', 'size', 'weight', 'italic'].includes(field)
			) ||
			typeof entry.color !== 'string' ||
			!hexColor.test(entry.color) ||
			typeof entry.background !== 'string' ||
			(entry.background !== '' && !hexColor.test(entry.background)) ||
			((key === 'directiveHighlight' || key === 'selection') && entry.background === '') ||
			typeof entry.size !== 'number' ||
			!Number.isInteger(entry.size) ||
			entry.size < 50 ||
			entry.size > 300 ||
			typeof entry.weight !== 'number' ||
			![400, 500, 600, 700, 800, 900].includes(entry.weight) ||
			typeof entry.italic !== 'boolean'
		)
			throw new ValidationError(`Invalid editor style: ${theme}.${key}`);
		editor[key] = { ...entry } as ViewerTextStyle;
	}
	return editor;
}

export function cleanViewerStyles(value: unknown): ViewerStyles {
	if (!object(value) || Object.keys(value).some((key) => key !== 'light' && key !== 'dark'))
		throw new ValidationError('Invalid viewer styles');
	const result = {} as ViewerStyles;
	for (const theme of ['light', 'dark'] as const) {
		const source = value[theme];
		if (
			!object(source) ||
			Object.keys(source).some(
				(key) =>
					![
						'bisLine',
						'editor',
						'palette',
						'palettePreset',
						'customPalette',
						'customStyleColors'
					].includes(key) && !viewerStyleKeys.includes(key as ViewerStyleKey)
			)
		)
			throw new ValidationError(`Invalid ${theme} viewer styles`);
		const styles = {} as ViewerThemeStyles;
		for (const key of viewerStyleKeys) {
			const entry =
				source[key] ?? (key === 'copyright' ? defaultViewerStyles[theme].copyright : undefined);
			const block = isBlockStyleKey(key);
			const allowedFields = block
				? ['color', 'background', 'size', 'weight', 'italic', 'spacing', 'borders']
				: ['color', 'background', 'size', 'weight', 'italic'];
			if (
				!object(entry) ||
				Object.keys(entry).some((field) => !allowedFields.includes(field)) ||
				typeof entry.color !== 'string' ||
				!hexColor.test(entry.color) ||
				typeof entry.background !== 'string' ||
				(entry.background !== '' && !hexColor.test(entry.background)) ||
				typeof entry.size !== 'number' ||
				!Number.isInteger(entry.size) ||
				entry.size < 50 ||
				entry.size > 300 ||
				typeof entry.weight !== 'number' ||
				![400, 500, 600, 700, 800, 900].includes(entry.weight) ||
				typeof entry.italic !== 'boolean'
			)
				throw new ValidationError(`Invalid viewer style: ${theme}.${key}`);
			if (block) {
				const spacing = entry.spacing ?? 'normal';
				const borders = entry.borders ?? defaultBorders[key];
				if (
					!blockSpacingLevels.includes(spacing as BlockSpacing) ||
					!object(borders) ||
					Object.keys(borders).some(
						(side) => !blockBorderSides.includes(side as BlockBorderSide)
					) ||
					blockBorderSides.some(
						(side) => !blockBorderStyles.includes(borders[side] as BlockBorderStyle)
					)
				)
					throw new ValidationError(`Invalid block layout: ${theme}.${key}`);
				styles[key] = {
					...entry,
					spacing: spacing as BlockSpacing,
					borders: { ...borders }
				} as ViewerTextStyle;
			} else {
				styles[key] = { ...entry } as ViewerTextStyle;
			}
		}
		const line = source.bisLine;
		if (
			!object(line) ||
			Object.keys(line).some((field) => !['color', 'width', 'pattern', 'shape'].includes(field)) ||
			typeof line.color !== 'string' ||
			!hexColor.test(line.color) ||
			typeof line.width !== 'number' ||
			!Number.isInteger(line.width) ||
			line.width < 1 ||
			line.width > 8 ||
			!['solid', 'dashed', 'dotted'].includes(String(line.pattern)) ||
			!['rounded', 'square'].includes(String(line.shape))
		)
			throw new ValidationError(`Invalid viewer style: ${theme}.bisLine`);
		styles.bisLine = { ...line } as ViewerLineStyle;
		styles.editor =
			source.editor === undefined
				? (Object.fromEntries(
						editorStyleKeys.map((key) => [key, { ...defaultViewerStyles[theme].editor[key] }])
					) as ViewerThemeStyles['editor'])
				: readEditorStyles(source.editor, theme);
		const palette = source.palette;
		if (palette === undefined) {
			// Preferences saved before theme colors existed keep the original palette.
			styles.palette = { ...defaultViewerStyles[theme].palette };
		} else {
			if (
				!object(palette) ||
				Object.keys(palette).some((key) => !themeColorKeys.includes(key as ThemeColorKey)) ||
				Object.values(palette).some((color) => typeof color !== 'string' || !hexColor.test(color))
			)
				throw new ValidationError(`Invalid viewer palette: ${theme}`);
			styles.palette = { ...defaultViewerStyles[theme].palette, ...palette } as ThemePalette;
		}
		const palettePreset = source.palettePreset;
		if (
			palettePreset !== undefined &&
			palettePreset !== 'custom' &&
			!themePresetIds.includes(palettePreset as (typeof themePresetIds)[number])
		)
			throw new ValidationError(`Invalid viewer palette preset: ${theme}`);
		styles.palettePreset =
			palettePreset === undefined
				? matchingPreset(theme, styles.palette)
				: (palettePreset as ThemePresetId);
		if (styles.palettePreset !== 'custom') {
			const colors = themePresetStyleColors(theme, styles.palettePreset).editor;
			for (const key of editorStyleKeys)
				if (
					source.editor === undefined ||
					(object(source.editor) && source.editor[key] === undefined)
				)
					styles.editor[key] = { ...styles.editor[key], ...colors[key] };
		}
		const customPalette = source.customPalette;
		if (customPalette === undefined) {
			styles.customPalette = {
				...(styles.palettePreset === 'custom' ? styles.palette : defaultViewerStyles[theme].palette)
			};
		} else {
			if (
				!object(customPalette) ||
				Object.keys(customPalette).some((key) => !themeColorKeys.includes(key as ThemeColorKey)) ||
				Object.values(customPalette).some(
					(color) => typeof color !== 'string' || !hexColor.test(color)
				)
			)
				throw new ValidationError(`Invalid custom viewer palette: ${theme}`);
			styles.customPalette = {
				...defaultViewerStyles[theme].palette,
				...customPalette
			} as ThemePalette;
		}
		const selectedPreset = styles.palettePreset;
		if (selectedPreset !== 'custom') {
			const presetPalette = themePresetPalettes[theme][selectedPreset];
			if (!themeColorKeys.every((key) => styles.palette[key].toLowerCase() === presetPalette[key]))
				throw new ValidationError(`Invalid viewer palette preset colors: ${theme}`);
		}
		if (
			styles.palettePreset === 'custom' &&
			!themeColorKeys.every(
				(key) => styles.palette[key].toLowerCase() === styles.customPalette[key].toLowerCase()
			)
		)
			throw new ValidationError(`Invalid custom viewer palette colors: ${theme}`);
		if (source.customStyleColors === undefined) {
			const activeColors = captureThemeStyleColors(styles);
			const defaultColors = themePresetStyleColors(theme, 'default');
			if (styles.palettePreset === 'custom') {
				styles.customStyleColors = activeColors;
			} else if (sameThemeStyleColors(activeColors, defaultColors)) {
				styles.customStyleColors = defaultColors;
				if (styles.palettePreset !== 'default')
					applyThemeStyleColors(styles, themePresetStyleColors(theme, styles.palettePreset));
			} else if (
				sameThemeStyleColors(activeColors, themePresetStyleColors(theme, styles.palettePreset))
			) {
				styles.customStyleColors = defaultColors;
			} else {
				// Older preferences may have edited song colors without a custom theme selection.
				styles.palettePreset = 'custom';
				styles.customPalette = { ...styles.palette };
				styles.customStyleColors = activeColors;
			}
		} else {
			styles.customStyleColors = readThemeStyleColors(source.customStyleColors, theme);
			const expectedColors =
				styles.palettePreset === 'custom'
					? styles.customStyleColors
					: themePresetStyleColors(theme, styles.palettePreset);
			if (!sameThemeStyleColors(captureThemeStyleColors(styles), expectedColors))
				throw new ValidationError(`Invalid viewer palette preset style colors: ${theme}`);
		}
		result[theme] = styles;
	}
	// Typography and line geometry are shared by both themes. Colors remain theme-specific.
	for (const key of viewerStyleKeys) {
		const light = result.light[key];
		const dark = result.dark[key];
		dark.size = light.size;
		dark.weight = light.weight;
		dark.italic = light.italic;
		if (isBlockStyleKey(key)) {
			dark.spacing = light.spacing;
			dark.borders = light.borders ? { ...light.borders } : undefined;
		}
	}
	for (const key of editorStyleKeys) {
		result.dark.editor[key].size = result.light.editor[key].size;
		result.dark.editor[key].weight = result.light.editor[key].weight;
		result.dark.editor[key].italic = result.light.editor[key].italic;
	}
	result.dark.bisLine.width = result.light.bisLine.width;
	result.dark.bisLine.pattern = result.light.bisLine.pattern;
	result.dark.bisLine.shape = result.light.bisLine.shape;
	for (const theme of ['light', 'dark'] as const) {
		if (result[theme].palettePreset === 'custom')
			result[theme].customStyleColors = captureThemeStyleColors(result[theme]);
	}
	return result;
}

export function cloneViewerStyles(styles: ViewerStyles): ViewerStyles {
	const cloneTheme = (source: ViewerThemeStyles): ViewerThemeStyles => {
		const copy = {
			...source,
			editor: Object.fromEntries(
				editorStyleKeys.map((key) => [key, { ...source.editor[key] }])
			) as ViewerThemeStyles['editor'],
			bisLine: { ...source.bisLine },
			palette: { ...source.palette },
			customPalette: { ...source.customPalette },
			customStyleColors: {
				text: Object.fromEntries(
					viewerStyleKeys.map((key) => [key, { ...source.customStyleColors.text[key] }])
				) as ThemeStyleColors['text'],
				editor: Object.fromEntries(
					editorStyleKeys.map((key) => [key, { ...source.customStyleColors.editor[key] }])
				) as ThemeStyleColors['editor'],
				bisLine: source.customStyleColors.bisLine
			}
		};
		for (const key of viewerStyleKeys)
			copy[key] = {
				...source[key],
				...(source[key].borders ? { borders: { ...source[key].borders } } : {})
			};
		return copy;
	};
	return { light: cloneTheme(styles.light), dark: cloneTheme(styles.dark) };
}

export function themePaletteVariables(styles: ViewerStyles): [string, string][] {
	return (['light', 'dark'] as const).flatMap((theme) =>
		themeColorKeys.map((key): [string, string] => [
			`--theme-${theme}-${key}`,
			styles[theme].palette[key]
		])
	);
}

export function editorStyleVariables(styles: ViewerStyles, theme: ViewerTheme): [string, string][] {
	const selected = styles[theme];
	return editorStyleKeys.flatMap((key): [string, string][] => {
		const style = selected.editor[key];
		return [
			[`--editor-${key}-color`, style.color],
			[
				`--editor-${key}-background`,
				style.background || (key === 'text' ? selected.palette.surface : 'transparent')
			],
			[
				`--editor-${key}-size`,
				key === 'text' ? `${(0.95 * style.size) / 100}rem` : `${style.size}%`
			],
			[`--editor-${key}-weight`, String(style.weight)],
			[`--editor-${key}-italic`, style.italic ? 'italic' : 'normal']
		];
	});
}

export function viewerStyleVariables(styles: ViewerStyles): string {
	const declarations: string[] = [];
	for (const theme of ['light', 'dark'] as const) {
		for (const key of viewerStyleKeys) {
			const style = styles[theme][key];
			const prefix = `--song-${theme}-${key}`;
			declarations.push(
				`${prefix}-color:${style.color}`,
				`${prefix}-background:${style.background || 'transparent'}`,
				`${prefix}-size:${style.size}%`,
				`${prefix}-weight:${style.weight}`,
				`${prefix}-italic:${style.italic ? 'italic' : 'normal'}`
			);
		}
		const line = styles[theme].bisLine;
		declarations.push(
			`--song-${theme}-bis-line-color:${line.color}`,
			`--song-${theme}-bis-line-width:${line.width}px`,
			`--song-${theme}-bis-line-pattern:${line.pattern}`,
			`--song-${theme}-bis-line-radius:${line.shape === 'rounded' ? '0.45rem' : '0'}`
		);
	}
	return declarations.join(';');
}
