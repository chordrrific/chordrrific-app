import {
	formatAutomaticNumber,
	type AutomaticNumberingPreferences,
	type NumberedSectionKind
} from '#lib/core/automatic-numbering.js';
import { t, type Locale } from './i18n.js';
import type { PreviewBlock } from './song-preview.js';

type Section = Extract<PreviewBlock, { kind: 'section' }>;

export function cloneAutomaticNumberingPreferences(
	preferences: AutomaticNumberingPreferences
): AutomaticNumberingPreferences {
	return {
		chorus: { ...preferences.chorus },
		verse: { ...preferences.verse },
		bridge: { ...preferences.bridge }
	};
}

export function numberPreviewBlocks(blocks: readonly PreviewBlock[]): Map<number, number> {
	const counters: Record<NumberedSectionKind, number> = { chorus: 0, verse: 0, bridge: 0 };
	const numbers = new Map<number, number>();
	for (const block of blocks) {
		if (block.kind !== 'section' || block.section === 'plain' || block.recalled) continue;
		const kind = block.section;
		numbers.set(block.sourceIndex, ++counters[kind]);
	}
	return numbers;
}

export function displaySectionLabel(
	block: Section,
	numbers: ReadonlyMap<number, number>,
	preferences: AutomaticNumberingPreferences,
	language: Locale
): string | null {
	if (block.section === 'plain' || block.recalled) return block.label;
	const preference = preferences[block.section];
	const number = numbers.get(block.sourceIndex);
	if (!preference.enabled || number === undefined) return block.label;
	const text = formatAutomaticNumber(number, preference.format, language);
	return block.label ? `${text}${preference.labelSeparator}${block.label}` : text;
}

export function displayChorusReferenceLabel(
	targetSourceIndex: number,
	sectionLabel: string | null,
	numbers: ReadonlyMap<number, number>,
	preferences: AutomaticNumberingPreferences,
	language: Locale
): { heading: string; suffix: string | null } {
	const preference = preferences.chorus;
	const number = numbers.get(targetSourceIndex);
	const numberText =
		preference.enabled && number !== undefined
			? formatAutomaticNumber(number, preference.format, language)
			: null;
	return {
		heading: numberText
			? `${t(language, 'chorusLabel')} ${numberText}`
			: t(language, 'chorusLabel'),
		suffix: sectionLabel ? `${numberText ? preference.labelSeparator : ': '}${sectionLabel}` : null
	};
}
