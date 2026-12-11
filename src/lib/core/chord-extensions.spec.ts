import { describe, expect, it } from 'vitest';
import { canonicalChord } from './chord-notation.js';
import {
	chordExtensionOptions,
	chordExtensionSuffix,
	type ChordQuality
} from './chord-extensions.js';

describe('chord picker extension catalog', () => {
	it('keeps the supplied groups in order with at most one variant per row', () => {
		expect(chordExtensionOptions.major).toHaveLength(43);
		expect(chordExtensionOptions.minor).toHaveLength(16);
		expect(chordExtensionOptions.special).toHaveLength(6);
		expect(chordExtensionOptions.major.slice(0, 3).map((option) => option.value)).toEqual([
			'7',
			'maj7',
			'sus4'
		]);
		expect(chordExtensionOptions.special.map((option) => option.value)).toEqual([
			'dim',
			'dim7',
			'aug',
			'h',
			'h7',
			'h9'
		]);
		expect(
			chordExtensionOptions.minor
				.filter((option) => option.variant !== null)
				.map(({ value, variant }) => ({ value, variant }))
		).toEqual([
			{ value: '7b5', variant: '7-5' },
			{ value: '9maj7', variant: '9^7' }
		]);
		for (const quality of ['major', 'minor', 'special'] as const) {
			const options = chordExtensionOptions[quality];
			expect(
				options.every((option) => option.variant === null || typeof option.variant === 'string')
			).toBe(true);
			expect(
				options.every((option, index) => !index || options[index - 1].priority <= option.priority)
			).toBe(true);
			expect(
				options.every((option) =>
					quality === 'special' ? option.category === undefined : option.category !== undefined
				)
			).toBe(true);
		}
	});

	it('inserts each displayed variant literally and makes minor primary values minor', () => {
		for (const quality of [
			'major',
			'minor',
			'special'
		] as const satisfies readonly ChordQuality[]) {
			for (const option of chordExtensionOptions[quality]) {
				const primary = chordExtensionSuffix(quality, option.value);
				expect(primary).toBe(quality === 'minor' ? `m${option.value}` : option.value);
				expect(canonicalChord(`C${primary}`, null)).toBe(`C${primary}`);
				if (option.variant) {
					const variant = option.variant;
					const selected = chordExtensionSuffix(quality, variant);
					expect(selected).toBe(quality === 'minor' ? `m${variant}` : variant);
					expect(canonicalChord(`C${selected}`, null)).toBe(`C${primary}`);
				}
			}
		}
	});
});
