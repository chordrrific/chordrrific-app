import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { t } from './i18n.js';

describe('TEXT-005: gramática de los textos visibles', () => {
	it('C01: corrige las tres frases acordadas', () => {
		expect(t('es', 'dismissChorusReturn')).toBe('Ocultar botón de volver');
		expect(t('es', 'emptyTemplate')).toBe('Plantilla vacía');
		const tutorial = readFileSync(
			new URL('../components/TutorialManager.svelte', import.meta.url),
			'utf8'
		);
		expect(tutorial).toContain(
			'Los botones de la derecha permiten insertar comentarios en la línea de acordes ([*]) y acordes ([]).'
		);
		expect(tutorial).not.toContain('insertar texto en línea con los acordes y acordes');
	});
});
