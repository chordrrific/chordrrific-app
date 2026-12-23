import { describe, expect, it } from 'vitest';
import { cleanUserPreferencesPatch, defaultUserPreferences } from './user-preferences.js';

describe('PREF-002-C02: posición de la extensión como preferencia de cuenta', () => {
	it('usa Normal por defecto y acepta solo los cuatro valores del selector', () => {
		expect(defaultUserPreferences).toHaveProperty('extensionPosition', 'normal');
		for (const value of ['normal', 'superscript', 'subscript', 'midline']) {
			expect(cleanUserPreferencesPatch({ extensionPosition: value })).toEqual({
				extensionPosition: value
			});
		}
		expect(() => cleanUserPreferencesPatch({ extensionPosition: 'higher' })).toThrow();
	});
});
