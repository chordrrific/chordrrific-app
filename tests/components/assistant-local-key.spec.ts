// @vitest-environment jsdom

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AssistantSongEditor from '../../src/lib/components/AssistantSongEditor.svelte';

let host: HTMLDivElement;
let editor: ReturnType<typeof mount>;
let onChange: ReturnType<typeof vi.fn<(content: string) => void>>;

function click(target: HTMLElement): void {
	flushSync(() => target.click());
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
					'{title: Cambio}\n{key: C}\n{start_of_verse}\n[1]Primera\n{key: G}\n[1]Segunda\n{end_of_verse}',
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

describe('KEY-001-C10: diálogo de texto con tonalidad local', () => {
	it('formatea un acorde relativo con el {key} que precede a esa línea', () => {
		const lines = host.querySelectorAll<HTMLButtonElement>('.assistant-excerpt');
		expect(lines).toHaveLength(2);
		click(lines[1]);
		const dialog = host.querySelector<HTMLElement>('.fragment-editor-dialog');
		expect(dialog).not.toBeNull();
		click(dialog!.querySelector<HTMLButtonElement>('.fragment-editor-actions .secondary')!);
		click(dialog!.querySelector<HTMLButtonElement>('.fragment-editor-actions .primary')!);
		expect(onChange).toHaveBeenCalled();
		expect(onChange.mock.lastCall?.[0]).toContain('[G]Segunda');
	});
});
