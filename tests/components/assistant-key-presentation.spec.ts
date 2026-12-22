// @vitest-environment jsdom

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { locale } from '../../src/lib/client/i18n.js';
import type { Notation } from '../../src/lib/core/viewer-preferences.js';
import AssistantSongEditor from '../../src/lib/components/AssistantSongEditor.svelte';

const content =
	'{title: Tonalidades}\n{key: C}\n{start_of_verse}\n[C]Uno\n{key: G}\n[G]Dos\n{end_of_verse}';
let host: HTMLDivElement | null = null;
let editor: ReturnType<typeof mount> | null = null;
let onChange: ReturnType<typeof vi.fn<(value: string) => void>>;

function openEditor(notation: Notation): {
	metadata: HTMLSelectElement;
	local: HTMLSelectElement;
} {
	locale.set('es');
	HTMLDialogElement.prototype.showModal = function () {
		this.setAttribute('open', '');
	};
	HTMLDialogElement.prototype.close = function () {
		this.removeAttribute('open');
	};
	host = document.createElement('div');
	document.body.append(host);
	onChange = vi.fn<(value: string) => void>();
	flushSync(() => {
		editor = mount(AssistantSongEditor, {
			target: host!,
			props: { value: content, notation, onChange, onZoomChange: vi.fn() }
		});
	});
	const metadata = host.querySelector<HTMLSelectElement>('#assistant-metadata-key');
	const local = host.querySelector<HTMLSelectElement>(
		'.assistant-node select[aria-label="Tonalidad"]'
	);
	if (!metadata || !local) throw new Error('Falta uno de los selectores de tonalidad');
	return { metadata, local };
}

function label(select: HTMLSelectElement, value: string): string | undefined {
	return [...select.options].find((option) => option.value === value)?.textContent?.trim();
}

afterEach(() => {
	if (editor) flushSync(() => unmount(editor!));
	host?.remove();
	editor = null;
	host = null;
	locale.set('es');
});

describe('KEY-003: presentación del selector de tonalidad', () => {
	it('C01: cada select comparte una fila fija con su icono de nota', () => {
		const { metadata, local } = openEditor('solfege');
		for (const select of [metadata, local]) {
			const control = select.parentElement;
			expect(control?.classList.contains('assistant-key-control')).toBe(true);
			expect(select.nextElementSibling?.getAttribute('aria-label')).toBe('Insertar tonalidad');
		}
		const source = readFileSync(
			resolve(process.cwd(), 'src/lib/components/AssistantSongEditor.svelte'),
			'utf8'
		);
		const controlRules = source.match(/\.assistant-key-control\s*\{([^}]*)}/)?.[1];
		expect(controlRules).toMatch(/display:\s*grid/);
		expect(controlRules).toMatch(/grid-template-columns:\s*minmax\(0,\s*1fr\)\s+auto/);
	});

	it.each([
		['solfege', 'Do (C)', 'Do menor (Cm)'],
		['special-solfege', 'DO (C)', 'do (Cm)']
	] as const)('C02: %s muestra %s y %s en ambos selectores', (notation, major, minor) => {
		const { metadata, local } = openEditor(notation);
		for (const select of [metadata, local]) {
			expect(label(select, 'C')).toBe(major);
			expect(label(select, 'Cm')).toBe(minor);
			for (const option of select.options) {
				if (option.value) expect(option.textContent?.trim()).toMatch(/ \([^()]+\)$/);
			}
		}
	});

	it.each(['symbol', 'hidden', 'number', 'roman'] as const)(
		'C03: %s muestra solamente los valores canónicos',
		(notation) => {
			const { metadata, local } = openEditor(notation);
			for (const select of [metadata, local]) {
				expect(label(select, 'C')).toBe('C');
				expect(label(select, 'Cm')).toBe('Cm');
				for (const option of select.options) {
					if (option.value) expect(option.textContent?.trim()).toBe(option.value);
				}
			}
		}
	);

	it('C04: cambiar la notación visible conserva los valores guardables y Sin tonalidad', () => {
		const first = openEditor('solfege');
		expect(label(first.metadata, 'C')).toBe('Do (C)');
		expect(first.metadata.value).toBe('C');
		expect(first.local.value).toBe('G');
		expect(first.metadata.options[0].textContent?.trim()).toBe('Sin tonalidad');
		expect(onChange).not.toHaveBeenCalled();
		flushSync(() => unmount(editor!));
		host?.remove();
		editor = null;
		host = null;
		const second = openEditor('number');
		expect(label(second.metadata, 'C')).toBe('C');
		expect(second.metadata.value).toBe('C');
		expect(second.local.value).toBe('G');
		expect(onChange).not.toHaveBeenCalled();
	});
});
