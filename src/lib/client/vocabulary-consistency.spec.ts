import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { t } from './i18n.js';

describe('TEXT-007: un nombre por concepto', () => {
	it('C01: distingue Versos, Rótulos y Etiquetas en canción y biblioteca', () => {
		expect(t('es', 'styleLabelVerse')).toBe('Rótulos de versos');
		expect(t('es', 'assistantBlockLabel')).toBe('Rótulo del bloque');
		expect(t('es', 'assistantNewLabel')).toBe('Nuevo rótulo');
		expect(t('es', 'tag')).toBe('Etiqueta');
		expect(t('en', 'tag')).toBe('Tag');
		expect(t('en', 'defaultChorusMode')).toBe('Chorus references');
		const tutorial = readFileSync(
			new URL('../components/TutorialManager.svelte', import.meta.url),
			'utf8'
		);
		expect(tutorial).not.toContain('estrofas, estribillos');
		expect(tutorial).toContain('versos, estribillos');
		const assistant = readFileSync(
			new URL('../components/AssistantSongEditor.svelte', import.meta.url),
			'utf8'
		);
		expect(assistant).toContain("label: 'Rótulo'");
		expect(assistant).toContain("chooseLabel: 'Elegir rótulo'");
	});

	it('C02: usa predeterminado, Iniciar/Cerrar sesión y trato de tú', () => {
		expect(t('es', 'defaultNotation')).toBe('Notación predeterminada');
		expect(t('es', 'defaultInstrument')).toBe('Instrumento predeterminado');
		expect(t('es', 'defaultChordsMode')).toBe('Posición predeterminada');
		expect(t('es', 'signIn')).toBe('Iniciar sesión');
		expect(t('es', 'signOut')).toBe('Cerrar sesión');
		for (const key of ['confirmDelete', 'confirmDeleteUnsavedSong', 'confirmBulkDelete'] as const) {
			expect(t('es', key)).toContain('¿Estás seguro?');
			expect(t('es', key)).not.toContain('¿Está seguro?');
		}
	});
});
