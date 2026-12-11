import type { MinorChordDisplaySuffix } from './user-preferences.js';

export function minorChordSuffixForDisplay(
	suffix: string,
	preferred: MinorChordDisplaySuffix
): string {
	return suffix.replace(/^(?:min|mi|m(?!aj))/, preferred);
}

export function chordLabelForDisplay(
	label: string,
	canonicalSuffix: string,
	renderedSuffix: string,
	preferred: MinorChordDisplaySuffix
): string {
	if (!renderedSuffix) return label;
	const shownSuffix = minorChordSuffixForDisplay(canonicalSuffix, preferred);
	if (shownSuffix === renderedSuffix) return label;
	const index = label.indexOf(renderedSuffix);
	if (index < 0) return label;
	return label.slice(0, index) + shownSuffix + label.slice(index + renderedSuffix.length);
}
