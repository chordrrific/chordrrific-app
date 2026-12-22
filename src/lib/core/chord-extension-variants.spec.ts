import { describe, expect, it } from 'vitest';
import { chordExtensionOptions, chordExtensionSuffix } from './chord-extensions.js';

describe('CHORD-004: variantes de Extensión', () => {
	it('C01 y C02: cada etiqueta alternativa produce el sufijo principal de su Calidad', () => {
		for (const quality of ['major', 'minor', 'special'] as const) {
			for (const option of chordExtensionOptions[quality]) {
				if (!option.variant) continue;
				expect(chordExtensionSuffix(quality, option.variant)).toBe(
					chordExtensionSuffix(quality, option.value)
				);
			}
		}
	});

	it('C01 y C02: conserva las equivalencias explícitas acordadas', () => {
		expect(chordExtensionSuffix('major', '^7')).toBe('maj7');
		expect(chordExtensionSuffix('major', '^9')).toBe('maj9');
		expect(chordExtensionSuffix('major', '7+')).toBe('7#5');
	});
});
