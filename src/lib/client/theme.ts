import type { ViewerTheme } from '../core/viewer-styles.js';

export const themeChangedEvent = 'chordrrific-theme-changed';

export function currentThemeMode(): ViewerTheme {
	return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}
