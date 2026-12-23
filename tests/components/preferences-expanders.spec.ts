import { flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resolveConfirmation } from '../../src/lib/client/confirmation.js';
import { locale, t } from '../../src/lib/client/i18n.js';
import { defaultUserPreferences } from '../../src/lib/core/user-preferences.js';
import PreferencesSettings from '../../src/lib/components/PreferencesSettings.svelte';

vi.mock('$app/navigation', () => ({
	beforeNavigate: () => undefined,
	goto: async () => undefined,
	refreshAll: async () => undefined
}));

let host: HTMLDivElement;
let view: ReturnType<typeof mount> | null = null;

async function render(userId = 'user-a'): Promise<void> {
	host = document.createElement('div');
	document.body.append(host);
	const user = {
		...defaultUserPreferences,
		id: userId,
		isAdmin: false
	} as unknown as App.Locals['user'];
	flushSync(() => {
		view = mount(PreferencesSettings, { target: host, props: { user } });
	});
	await tick();
}

function close(): void {
	if (view) flushSync(() => unmount(view!));
	view = null;
	host?.remove();
}

async function reopen(userId = 'user-a'): Promise<void> {
	close();
	await render(userId);
}

async function section(name: 'visualization' | 'styles'): Promise<void> {
	const button = host.querySelector<HTMLButtonElement>(`[data-tour="preferences-${name}"]`);
	if (!button) throw new Error(`No se encontró el apartado ${name}`);
	flushSync(() => button.click());
	await tick();
}

function details(selector: string): HTMLDetailsElement[] {
	return [...host.querySelectorAll<HTMLDetailsElement>(selector)];
}

async function toggle(detail: HTMLDetailsElement): Promise<void> {
	const before = detail.open;
	const summary = detail.querySelector('summary');
	if (!summary) throw new Error('No se encontró el resumen del expandible');
	flushSync(() => summary.click());
	await tick();
	expect(detail.open).toBe(!before);
}

async function action(selector: string): Promise<void> {
	const button = host.querySelector<HTMLButtonElement>(selector);
	if (!button) throw new Error(`No se encontró la acción ${selector}`);
	flushSync(() => button.click());
	await tick();
}

beforeEach(() => {
	locale.set('es');
	localStorage.clear();
	vi.stubGlobal(
		'fetch',
		vi.fn(async (): Promise<Response> => Response.json(defaultUserPreferences))
	);
});

afterEach(() => {
	close();
	vi.unstubAllGlobals();
	localStorage.clear();
});

describe('PREF-001: nombres y estado de los expandibles', () => {
	it('C01: muestra los nombres acordados sin renombrar las etiquetas de biblioteca', async () => {
		await render();
		await section('visualization');
		expect(
			[...host.querySelectorAll('.preference-group legend')].map((node) => node.textContent)
		).toContain('Imágenes de acordes');
		await section('styles');
		expect(
			details('.style-group').map((node) => node.querySelector('summary')?.textContent)
		).toContain('Rótulos');
		for (const label of ['Rótulos de versos', 'Rótulos de estribillos', 'Rótulos de puentes'])
			expect(host.textContent).toContain(label);
		expect(t('es', 'tags')).toBe('Etiquetas');
		locale.set('en');
		await tick();
		await section('visualization');
		expect(
			[...host.querySelectorAll('.preference-group legend')].map((node) => node.textContent)
		).toContain('Chord images');
		await section('styles');
		expect(
			details('.style-group').map((node) => node.querySelector('summary')?.textContent)
		).toContain('Labels');
	});

	it('C02: Vista previa recuerda el cierre y la apertura después de volver', async () => {
		await render();
		await section('visualization');
		const preview = details('.chord-preview-details')[0];
		expect(preview.open).toBe(true);
		await toggle(preview);
		await reopen();
		await section('visualization');
		expect(details('.chord-preview-details')[0].open).toBe(false);
		await toggle(details('.chord-preview-details')[0]);
		await reopen();
		await section('visualization');
		expect(details('.chord-preview-details')[0].open).toBe(true);
	});

	it('C03: las dos ayudas y los ocho grupos de Estilos recuerdan estados independientes', async () => {
		await render();
		await section('visualization');
		const helps = details('.bis-help-details');
		expect(helps).toHaveLength(2);
		expect(helps.map((detail) => detail.open)).toEqual([false, false]);
		await toggle(helps[0]);
		await toggle(helps[1]);
		await section('styles');
		const groups = details('.style-group');
		expect(groups).toHaveLength(8);
		expect(groups.every((detail) => detail.open)).toBe(true);
		await toggle(groups[0]);
		expect(groups[1].open).toBe(true);
		for (const group of groups.slice(1)) await toggle(group);
		await reopen();
		await section('visualization');
		expect(details('.bis-help-details').map((detail) => detail.open)).toEqual([true, true]);
		await section('styles');
		expect(details('.style-group').map((detail) => detail.open)).toEqual(Array(8).fill(false));
		await toggle(details('.style-group')[0]);
		expect(
			details('.style-group')
				.slice(1)
				.every((detail) => !detail.open)
		).toBe(true);
	});

	it('C04: separa las cuentas y empieza con valores iniciales en otro navegador', async () => {
		await render('user-a');
		await section('visualization');
		await toggle(details('.chord-preview-details')[0]);
		await reopen('user-b');
		await section('visualization');
		expect(details('.chord-preview-details')[0].open).toBe(true);
		await reopen('user-a');
		await section('visualization');
		expect(details('.chord-preview-details')[0].open).toBe(false);
		localStorage.clear();
		await reopen('user-a');
		await section('visualization');
		expect(details('.chord-preview-details')[0].open).toBe(true);
	});

	it('C05: los valores iniciales y Guardar, Cancelar o Restaurar no cambian los expandibles', async () => {
		await render();
		await section('visualization');
		expect(details('.chord-preview-details')[0].open).toBe(true);
		expect(details('.bis-help-details').map((detail) => detail.open)).toEqual([false, false]);
		await toggle(details('.chord-preview-details')[0]);
		await toggle(details('.bis-help-details')[0]);
		await section('styles');
		expect(details('.style-group').every((detail) => detail.open)).toBe(true);
		await toggle(details('.style-group')[0]);
		await action('.preferences-actions button[type="button"]:not(.restore-preferences)');
		await action('.preferences-actions button[type="submit"]');
		await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
		await vi.waitFor(() =>
			expect(
				host.querySelector<HTMLButtonElement>('.preferences-actions button[type="submit"]')
					?.disabled
			).toBe(false)
		);
		await action('.restore-preferences');
		resolveConfirmation(true);
		await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
		await reopen();
		await section('visualization');
		expect(details('.chord-preview-details')[0].open).toBe(false);
		expect(details('.bis-help-details').map((detail) => detail.open)).toEqual([true, false]);
		await section('styles');
		expect(details('.style-group')[0].open).toBe(false);
		expect(
			details('.style-group')
				.slice(1)
				.every((detail) => detail.open)
		).toBe(true);
	});
});
