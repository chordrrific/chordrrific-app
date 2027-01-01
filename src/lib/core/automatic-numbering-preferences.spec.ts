import { describe, expect, it } from 'vitest';
import { cleanUserPreferencesPatch, defaultUserPreferences } from '#lib/core/user-preferences.js';

// Texto exacto destinado a src/lib/core/automatic-numbering-preferences.spec.ts.
const defaults = {
	chorus: { enabled: false, format: 'decimal', labelSeparator: ' — ' },
	verse: { enabled: true, format: 'decimal', labelSeparator: ' — ' },
	bridge: { enabled: false, format: 'decimal', labelSeparator: ' — ' }
};

describe('PREF-004: preferencias de numeración automática', () => {
	it('C01 y C04: inicia solo los versos y conserva los valores de un tipo apagado', () => {
		expect(defaultUserPreferences).toHaveProperty('automaticNumbering', defaults);
		const changed = {
			...defaults,
			chorus: { enabled: false, format: 'roman', labelSeparator: ' / ' },
			verse: { enabled: true, format: 'cardinal', labelSeparator: '' }
		};
		expect(cleanUserPreferencesPatch({ automaticNumbering: changed })).toEqual({
			automaticNumbering: changed
		});
	});

	it('C09: rechaza formatos, tipos y separadores inválidos', () => {
		for (const value of [
			{ ...defaults, verse: { ...defaults.verse, format: 'hexadecimal' } },
			{ ...defaults, verse: { ...defaults.verse, labelSeparator: '\n' } },
			{ ...defaults, bridge: { ...defaults.bridge, enabled: 'yes' } },
			{ ...defaults, intro: defaults.verse }
		]) {
			expect(() => cleanUserPreferencesPatch({ automaticNumbering: value })).toThrow();
		}
		expect(() => cleanUserPreferencesPatch({ automaticNumbering: null })).toThrow();
	});
});
