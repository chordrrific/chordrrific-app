// @vitest-environment jsdom

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
	newAssistantNode,
	parseAssistantSong,
	validateAssistantSong
} from '../../src/lib/client/assistant-song.js';
import AssistantSongEditor from '../../src/lib/components/AssistantSongEditor.svelte';

let host: HTMLDivElement;
let editor: ReturnType<typeof mount>;
let onChange: ReturnType<typeof vi.fn<(content: string) => void>>;

function selectValue(select: HTMLSelectElement, value: string): void {
	flushSync(() => {
		select.value = value;
		select.dispatchEvent(new Event('change', { bubbles: true }));
	});
}

beforeEach(() => {
	HTMLDialogElement.prototype.showModal = function () {
		this.setAttribute('open', '');
	};
	HTMLDialogElement.prototype.close = function () {
		this.removeAttribute('open');
	};
	host = document.createElement('div');
	document.body.append(host);
	onChange = vi.fn<(content: string) => void>();
	flushSync(() => {
		editor = mount(AssistantSongEditor, {
			target: host,
			props: {
				value:
					'{title: Cambio}\n{key: C}\n{start_of_verse}\n[C]Uno\n{key: G}\n[G]Dos\n{end_of_verse}',
				onChange,
				onZoomChange: vi.fn()
			}
		});
	});
});

afterEach(() => {
	flushSync(() => unmount(editor));
	host.remove();
});

describe('KEY-002: elegir tonalidad en el editor asistido', () => {
	it('C01 y C02: ofrece 34 tonalidades ordenadas con Mayor y Menor por raíz', () => {
		const metadata = host.querySelector<HTMLSelectElement>('#assistant-metadata-key');
		expect(metadata?.tagName).toBe('SELECT');
		const values = [...metadata!.options].map((option) => option.value);
		expect(values[0]).toBe('');
		expect(values.slice(1, 9)).toEqual(['C', 'Cm', 'C#', 'C#m', 'Db', 'Dbm', 'D', 'Dm']);
		expect(values).toHaveLength(35);
		expect(values).not.toContain('B#');
		expect(values).not.toContain('E#');
		expect(values).not.toContain('Cb');
		expect(values).not.toContain('Fb');
		for (const chord of ['C7', 'Cmaj7', 'Csus4', 'Cdim', 'C/G'])
			expect(values).not.toContain(chord);
		const local = host.querySelector<HTMLSelectElement>(
			'.assistant-node select[aria-label="Tonalidad"]'
		);
		expect(local?.tagName).toBe('SELECT');
		expect([...local!.options].map((option) => option.value)).toEqual(values.slice(1));
	});

	it('C03: ambos campos tienen select e icono y conservan la posición local al elegir', () => {
		const metadata = host.querySelector<HTMLSelectElement>('#assistant-metadata-key')!;
		const local = host.querySelector<HTMLSelectElement>(
			'.assistant-node select[aria-label="Tonalidad"]'
		)!;
		expect(metadata.tagName).toBe('SELECT');
		expect(local?.tagName).toBe('SELECT');
		expect(metadata.nextElementSibling?.getAttribute('aria-label')).toBe('Insertar tonalidad');
		expect(local.nextElementSibling?.getAttribute('aria-label')).toBe('Insertar tonalidad');
		selectValue(metadata, 'Gm');
		selectValue(local, 'Gm');
		const saved = onChange.mock.lastCall?.[0] ?? '';
		expect(saved).toContain('{key: Gm}\n');
		expect(saved.indexOf('[C]Uno')).toBeLessThan(saved.lastIndexOf('{key: Gm}'));
		expect(saved.indexOf('{key: Gm}', saved.indexOf('[C]Uno'))).toBeLessThan(
			saved.indexOf('[G]Dos')
		);
	});

	it('C03: una tarjeta nueva sin valor exige seleccionar tonalidad antes de guardar', () => {
		const song = parseAssistantSong('{title: Cambio}\n[C]Uno');
		const local = newAssistantNode('key');
		song.body.push(local);
		expect(validateAssistantSong(song)).toContainEqual({ id: local.id, code: 'emptyKey' });
		local.value = 'Gm';
		expect(validateAssistantSong(song)).not.toContainEqual({ id: local.id, code: 'emptyKey' });
	});
});
