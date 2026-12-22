import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { t } from './i18n.js';

describe('TEXT-006: acciones y mensajes claros', () => {
	it('C01: cada control nombra la acción y su objeto en español e inglés', () => {
		expect(t('es', 'showTranspose')).toBe('Mostrar transposición');
		expect(t('en', 'showTranspose')).toBe('Show transposition');
		expect(t('es', 'originalZoom')).toBe('Restablecer tamaño del texto');
		expect(t('en', 'originalZoom')).toBe('Reset text size');
		expect(t('es', 'restoreDefaults')).toBe('Restablecer preferencias');
		expect(t('en', 'restoreDefaults')).toBe('Reset preferences');
		expect(t('es', 'chorusOptionLabel')).toBe('Rótulo del estribillo');
		expect(t('en', 'chorusOptionLabel')).toBe('Chorus label');
		expect(t('es', 'returnToChorusReference')).toBe('Volver a la referencia de estribillo');
		expect(t('en', 'returnToChorusReference')).toBe('Back to chorus reference');
	});

	it('C02: el aviso de correo y el tutorial evitan frases ambiguas', () => {
		expect(t('es', 'verificationSent')).toBe(
			'Si hay una cuenta asociada a esta dirección, recibirás un enlace de confirmación por correo'
		);
		expect(t('en', 'verificationSent')).toBe(
			'If an account is associated with this address, you will receive a confirmation link by email'
		);
		const tutorial = readFileSync(
			new URL('../components/TutorialManager.svelte', import.meta.url),
			'utf8'
		);
		expect(tutorial).toContain('Elige Mayor, Menor o Especial (otra calidad de acorde).');
		expect(tutorial).toContain('Choose Major, Minor or Special (another chord quality).');
		expect(tutorial).not.toContain('función no binaria');
		expect(tutorial).not.toContain('nonbinary function');
	});
});
