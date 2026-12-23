import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { t } from './i18n.js';

const editorSource = readFileSync(
	new URL('../components/SongTextEditor.svelte', import.meta.url),
	'utf8'
);

function declaration(selector: string, property: string): string | undefined {
	const start = editorSource.indexOf(`:global(.${selector}) {`);
	if (start < 0) return undefined;
	const body = editorSource.slice(start, editorSource.indexOf('}', start));
	return new RegExp(`(?:^|\\n)\\s*${property}:\\s*([^;]+);`).exec(body)?.[1];
}

function em(value: string | undefined): number {
	if (!value || !/^-?\d+(?:\.\d+)?em$/.test(value)) {
		throw new Error(`Se esperaba una longitud en em: ${value}`);
	}
	return Number(value.slice(0, -2));
}

describe('PREF-002: correcciones del editor', () => {
	it('C06: la vista previa termina por encima del espacio reservado para el acorde editable', () => {
		const reserved = em(declaration('cm-assistant-chord-token', 'padding-top'));
		const top = declaration('cm-assistant-chord-preview-label', 'top');
		const bottom = declaration('cm-assistant-chord-preview-label', 'bottom');
		const size = em(declaration('cm-assistant-chord-preview-label', 'font-size'));
		const lineHeight = Number(declaration('cm-assistant-chord-preview-label', 'line-height'));
		const labelBottom = bottom ? -em(bottom) : em(top) + size * lineHeight;

		expect(labelBottom).toBeLessThanOrEqual(-reserved);
	});

	it('C07: la cuarta posición se llama Midscript en inglés', () => {
		expect(t('en', 'extensionPositionMidline')).toBe('Midscript');
		expect(t('es', 'extensionPositionMidline')).toBe('Medioíndice');
	});
});
