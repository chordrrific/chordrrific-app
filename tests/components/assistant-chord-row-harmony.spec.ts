// @vitest-environment jsdom

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AssistantSongEditor from '../../src/lib/components/AssistantSongEditor.svelte';

let host: HTMLDivElement | null = null;
let editor: ReturnType<typeof mount> | null = null;

beforeEach(() => {
	vi.stubGlobal(
		'ResizeObserver',
		class {
			observe(): void {}
			unobserve(): void {}
			disconnect(): void {}
		}
	);
	Range.prototype.getClientRects = () => document.createElement('span').getClientRects();
	Range.prototype.getBoundingClientRect = () => new DOMRect();
});

afterEach(() => {
	if (editor) flushSync(() => unmount(editor!));
	host?.remove();
	editor = null;
	host = null;
	vi.unstubAllGlobals();
});

describe('CHORD-006: fila en el editor asistido', () => {
	it('C05: una línea tras el cambio a Sol muestra primero las claves escritas y el campo vigente', async () => {
		HTMLDialogElement.prototype.showModal = function () {
			this.setAttribute('open', '');
		};
		HTMLDialogElement.prototype.close = function () {
			this.removeAttribute('open');
		};
		host = document.createElement('div');
		document.body.append(host);
		flushSync(() => {
			editor = mount(AssistantSongEditor, {
				target: host!,
				props: {
					value:
						'{title: Prueba}\n{key: C}\n{start_of_verse}\n[C]Uno\n{key: G}\n[G]Dos\n{end_of_verse}',
					notation: 'symbol',
					onChange: vi.fn(),
					onZoomChange: vi.fn()
				}
			});
		});
		const excerpts = host.querySelectorAll<HTMLButtonElement>('.assistant-excerpt');
		expect(excerpts).toHaveLength(2);
		flushSync(() => excerpts[1].click());
		expect(host.querySelector('.fragment-editor-dialog')).not.toBeNull();
		await vi.waitFor(
			() => {
				flushSync();
				expect(host?.querySelectorAll('.dynamic-chord-row button').length).toBeGreaterThan(0);
			},
			{ timeout: 5000 }
		);
		const labels = [...host.querySelectorAll<HTMLButtonElement>('.dynamic-chord-row button')].map(
			(button) => button.textContent?.trim()
		);
		expect(labels.slice(0, 10)).toEqual([
			'C',
			'G',
			'Am',
			'Bm',
			'D',
			'Em',
			'F#dim',
			'Dm',
			'F',
			'Bdim'
		]);
	});
});
