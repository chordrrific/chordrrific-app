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
export type ViewerTheme = 'light' | 'dark';
export type ViewerTextStyle = {
	color: string;
	background: string;
	size: number;
	weight: number;
	italic: boolean;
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
export type ViewerThemeStyles = Record<ViewerStyleKey, ViewerTextStyle> & {
	bisLine: ViewerLineStyle;
	palette: ThemePalette;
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

function themeStyles(dark: boolean): ViewerThemeStyles {
	const ink = dark ? '#e5eee9' : '#182b28';
	const accent = dark ? '#85dab0' : '#14634e';
	return {
		title: textStyle(ink, 180, 700),
		subtitle: textStyle(dark ? '#b7d5c3' : '#465e51', 120),
		byline: textStyle(dark ? '#9eb4a5' : '#65756a', 95),
		copyright: textStyle(dark ? '#9eb4a5' : '#65756a', 85),
		verse: textStyle(ink),
		chorus: textStyle(ink, 100, 400, dark ? '#273b32' : '#f0f5f2'),
		bridge: textStyle(ink),
		chord: textStyle(accent, 100, 700),
		annotation: textStyle(accent, 100, 700),
		commentStandard: textStyle(ink, 100, 400, dark ? '#303b36' : '#ecefed'),
		commentItalic: textStyle(ink, 100, 400, dark ? '#303b36' : '#ecefed', true),
		commentBox: textStyle(ink),
		bisText: textStyle(dark ? '#e5eee9' : '#29433a', 95),
		bisComment: textStyle(dark ? '#a9bdb3' : '#6a7b72', 78),
		labelVerse: textStyle(accent, 95, 400, dark ? '#263a30' : '#e8ece9'),
		labelChorus: textStyle(accent, 95, 400, dark ? '#263a30' : '#e8ece9'),
		labelBridge: textStyle(accent, 95, 400, dark ? '#263a30' : '#e8ece9'),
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

export const defaultViewerStyles: ViewerStyles = {
	light: themeStyles(false),
	dark: themeStyles(true)
};

const hexColor = /^#[0-9a-fA-F]{6}$/;
function object(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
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
					key !== 'bisLine' && key !== 'palette' && !viewerStyleKeys.includes(key as ViewerStyleKey)
			)
		)
			throw new ValidationError(`Invalid ${theme} viewer styles`);
		const styles = {} as ViewerThemeStyles;
		for (const key of viewerStyleKeys) {
			const entry =
				source[key] ?? (key === 'copyright' ? defaultViewerStyles[theme].copyright : undefined);
			if (
				!object(entry) ||
				Object.keys(entry).some(
					(field) => !['color', 'background', 'size', 'weight', 'italic'].includes(field)
				) ||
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
			styles[key] = { ...entry } as ViewerTextStyle;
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
		result[theme] = styles;
	}
	// Typography and line geometry are shared by both themes. Existing saved values
	// from the first version are normalized to the light theme's settings.
	for (const key of viewerStyleKeys) {
		const light = result.light[key];
		const dark = result.dark[key];
		dark.size = light.size;
		dark.weight = light.weight;
		dark.italic = light.italic;
		dark.background = light.background ? dark.background || '#263a30' : '';
	}
	result.dark.bisLine.width = result.light.bisLine.width;
	result.dark.bisLine.pattern = result.light.bisLine.pattern;
	result.dark.bisLine.shape = result.light.bisLine.shape;
	return result;
}

export function cloneViewerStyles(styles: ViewerStyles): ViewerStyles {
	return structuredClone(styles);
}

export function themePaletteVariables(styles: ViewerStyles): [string, string][] {
	return (['light', 'dark'] as const).flatMap((theme) =>
		themeColorKeys.map((key): [string, string] => [
			`--theme-${theme}-${key}`,
			styles[theme].palette[key]
		])
	);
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
