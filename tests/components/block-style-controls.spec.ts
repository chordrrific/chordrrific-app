import { flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resolveConfirmation } from '../../src/lib/client/confirmation.js';
import { locale } from '../../src/lib/client/i18n.js';
import PreferencesSettings from '../../src/lib/components/PreferencesSettings.svelte';
import { defaultUserPreferences } from '../../src/lib/core/user-preferences.js';

// Texto exacto destinado a tests/components/block-style-controls.spec.ts.
vi.mock('$app/navigation', () => ({
	beforeNavigate: () => undefined,
	goto: async () => undefined,
	refreshAll: async () => undefined
}));

let host: HTMLDivElement;
let mounted: ReturnType<typeof mount> | null = null;

async function show() {
	host = document.createElement('div');
	document.body.append(host);
	const user = {
		...defaultUserPreferences,
		id: 'block-style-account',
		isAdmin: false
	} as unknown as App.Locals['user'];
	flushSync(() => {
		mounted = mount(PreferencesSettings, { target: host, props: { user } });
	});
	const navigation = host.querySelector<HTMLButtonElement>('[data-tour="preferences-styles"]');
	if (!navigation) throw new Error('No se encontró Estilos');
	flushSync(() => navigation.click());
	await tick();
}

function close(): void {
	if (mounted) flushSync(() => unmount(mounted!));
	mounted = null;
	host?.remove();
}

function control(label: string): HTMLFieldSetElement {
	const fieldset = [...host.querySelectorAll<HTMLFieldSetElement>('.viewer-style-control')].find(
		(candidate) => candidate.querySelector(':scope > legend')?.textContent === label
	);
	if (!fieldset) throw new Error(`No se encontró el estilo ${label}`);
	return fieldset;
}

function spacing(fieldset: HTMLFieldSetElement): HTMLSelectElement {
	const select = [...fieldset.querySelectorAll<HTMLSelectElement>('label select')].find(
		(candidate) => candidate.closest('label')?.textContent?.includes('Espaciado')
	);
	if (!select) throw new Error('No se encontró Espaciado');
	return select;
}

function side(fieldset: HTMLFieldSetElement, name: string): HTMLButtonElement {
	const button = fieldset.querySelector<HTMLButtonElement>(`button[data-border-side="${name}"]`);
	if (!button) throw new Error(`No se encontró el borde ${name}`);
	return button;
}

beforeEach(() => {
	locale.set('es');
	localStorage.clear();
	vi.stubGlobal(
		'fetch',
		vi.fn(async (_input: RequestInfo | URL, init?: RequestInit): Promise<Response> =>
			Response.json(JSON.parse(String(init?.body)))
		)
	);
});

afterEach(() => {
	close();
	vi.unstubAllGlobals();
	localStorage.clear();
});

describe('CH-064: controles de espaciado y bordes', () => {
	it('C02: ofrece un único selector y un recuadro de cuatro lados en los seis estilos', async () => {
		await show();
		for (const label of [
			'Versos',
			'Estribillos',
			'Puentes',
			'Comentarios normales',
			'Comentarios en cursiva',
			'Comentarios en recuadro'
		]) {
			const fieldset = control(label);
			expect([...spacing(fieldset).options].map((option) => option.textContent?.trim())).toEqual([
				'Normal',
				'Grande',
				'Muy grande',
				'Extra grande'
			]);
			expect(spacing(fieldset).value).toBe('normal');
			expect(fieldset.textContent).toContain('Bordes');
			for (const name of ['top', 'right', 'bottom', 'left']) {
				const button = side(fieldset, name);
				expect(button.type).toBe('button');
				expect(button.getAttribute('aria-label')).toBeTruthy();
			}
		}
		expect(control('Título').querySelector('[data-border-side]')).toBeNull();
	});

	it('C01, C02 y C03: recorre cinco estados por lado, guarda y restaura', async () => {
		await show();
		const chorus = control('Estribillos');
		const upper = side(chorus, 'top');
		for (const state of ['fino', 'medio', 'grueso', 'doble', 'apagado']) {
			flushSync(() => upper.click());
			expect(upper.getAttribute('aria-label')?.toLowerCase()).toContain(state);
		}
		expect(side(chorus, 'left').getAttribute('aria-label')?.toLowerCase()).toContain('grueso');
		const verse = control('Versos');
		const select = spacing(verse);
		flushSync(() => {
			select.value = 'very-large';
			select.dispatchEvent(new Event('change', { bubbles: true }));
		});
		flushSync(() => side(verse, 'left').click());
		const save = host.querySelector<HTMLButtonElement>(
			'.preferences-actions button[type="submit"]'
		);
		if (!save) throw new Error('No se encontró Guardar');
		flushSync(() => save.click());
		await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
		const saved = JSON.parse(String(vi.mocked(fetch).mock.calls[0][1]?.body)) as {
			viewerStyles: {
				light: { verse: { spacing: string; borders: { left: string } } };
				dark: { verse: { spacing: string; borders: { left: string } } };
			};
		};
		for (const theme of ['light', 'dark'] as const)
			expect(saved.viewerStyles[theme].verse).toMatchObject({
				spacing: 'very-large',
				borders: { left: 'thin' }
			});
		const restore = host.querySelector<HTMLButtonElement>('.restore-preferences');
		if (!restore) throw new Error('No se encontró Restaurar');
		await vi.waitFor(() => expect(restore.disabled).toBe(false));
		flushSync(() => restore.click());
		resolveConfirmation(true);
		await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
		const restored = JSON.parse(String(vi.mocked(fetch).mock.calls[1][1]?.body)) as {
			viewerStyles: { light: { verse: { spacing: string; borders: { left: string } } } };
		};
		expect(restored.viewerStyles.light.verse).toMatchObject({
			spacing: 'normal',
			borders: { left: 'off' }
		});
	});
});
