import { flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resolveConfirmation } from '../../src/lib/client/confirmation.js';
import { locale } from '../../src/lib/client/i18n.js';
import { defaultUserPreferences } from '../../src/lib/core/user-preferences.js';
import PreferencesSettings from '../../src/lib/components/PreferencesSettings.svelte';

vi.mock('$app/navigation', () => ({
	beforeNavigate: () => undefined,
	goto: async () => undefined,
	refreshAll: async () => undefined
}));

let host: HTMLDivElement;
let view: ReturnType<typeof mount> | null = null;

async function render(savedPosition?: string): Promise<void> {
	host = document.createElement('div');
	document.body.append(host);
	const user = {
		...defaultUserPreferences,
		id: 'account-a',
		isAdmin: false,
		...(savedPosition ? { extensionPosition: savedPosition } : {})
	} as unknown as App.Locals['user'];
	flushSync(() => {
		view = mount(PreferencesSettings, { target: host, props: { user } });
	});
	const navigation = host.querySelector<HTMLButtonElement>(
		'[data-tour="preferences-visualization"]'
	);
	if (!navigation) throw new Error('No se encontró Visualización');
	flushSync(() => navigation.click());
	await tick();
}

function close(): void {
	if (view) flushSync(() => unmount(view!));
	view = null;
	host?.remove();
}

function group(title: string): HTMLFieldSetElement {
	const fieldset = [...host.querySelectorAll<HTMLFieldSetElement>('.preference-group')].find(
		(candidate) => candidate.querySelector(':scope > legend')?.textContent === title
	);
	if (!fieldset) throw new Error(`No se encontró el grupo ${title}`);
	return fieldset;
}

function selectedPosition(): string {
	const trigger = host.querySelector<HTMLButtonElement>('#preference-extension-position-trigger');
	if (!trigger) throw new Error('No se encontró Posición de la extensión');
	return trigger.textContent?.trim() ?? '';
}

async function choosePosition(label: string): Promise<void> {
	const trigger = host.querySelector<HTMLButtonElement>('#preference-extension-position-trigger');
	if (!trigger) throw new Error('No se encontró Posición de la extensión');
	flushSync(() => trigger.click());
	await tick();
	const option = [...host.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]')].find(
		(candidate) => candidate.textContent?.trim() === label
	);
	if (!option) throw new Error(`No se encontró la opción ${label}`);
	flushSync(() => option.click());
	await tick();
}

beforeEach(() => {
	locale.set('es');
	localStorage.clear();
	vi.stubGlobal(
		'fetch',
		vi.fn(async (_input: RequestInfo | URL, init?: RequestInit): Promise<Response> =>
			Response.json({ ...defaultUserPreferences, ...JSON.parse(String(init?.body)) })
		)
	);
});

afterEach(() => {
	close();
	vi.unstubAllGlobals();
	localStorage.clear();
});

describe('PREF-002: grupo Acordes y selector de posición', () => {
	it('C01: reúne los cuatro controles entre Copyright y Transposición, sin duplicados', async () => {
		await render();
		const chords = group('Acordes');
		expect(chords.textContent).toContain('Notación predeterminada');
		expect(chords.textContent).toContain('Alteraciones');
		expect(chords.textContent).toContain('Sufijo para acordes menores');
		expect(chords.textContent).toContain('Posición de la extensión');
		expect(host.textContent?.match(/Notación predeterminada/g)).toHaveLength(1);
		expect(host.textContent?.match(/Sufijo para acordes menores/g)).toHaveLength(1);
		expect(
			group('Copyright').compareDocumentPosition(chords) & Node.DOCUMENT_POSITION_FOLLOWING
		).toBeTruthy();
		expect(
			chords.compareDocumentPosition(group('Transposición')) & Node.DOCUMENT_POSITION_FOLLOWING
		).toBeTruthy();
		expect(group('Imágenes de acordes').contains(chords)).toBe(false);
	});

	it('C02: ofrece cuatro posiciones, guarda la elección y Restaurar vuelve a Normal', async () => {
		await render();
		expect(selectedPosition()).toBe('Normal');
		const trigger = host.querySelector<HTMLButtonElement>(
			'#preference-extension-position-trigger'
		)!;
		flushSync(() => trigger.click());
		await tick();
		expect(
			[...host.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]')].map((node) =>
				node.textContent?.trim()
			)
		).toEqual(['Normal', 'Superíndice', 'Subíndice', 'Medioíndice']);
		flushSync(() => trigger.click());
		await choosePosition('Medioíndice');
		expect(selectedPosition()).toBe('Medioíndice');
		const save = host.querySelector<HTMLButtonElement>(
			'.preferences-actions button[type="submit"]'
		)!;
		flushSync(() => save.click());
		await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
		expect(JSON.parse(String(vi.mocked(fetch).mock.calls[0][1]?.body))).toHaveProperty(
			'extensionPosition',
			'midline'
		);
		close();
		await render('midline');
		expect(selectedPosition()).toBe('Medioíndice');
		const restore = host.querySelector<HTMLButtonElement>('.restore-preferences')!;
		flushSync(() => restore.click());
		resolveConfirmation(true);
		await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
		expect(JSON.parse(String(vi.mocked(fetch).mock.calls[1][1]?.body))).toHaveProperty(
			'extensionPosition',
			'normal'
		);
		await vi.waitFor(() => expect(selectedPosition()).toBe('Normal'));
	});
});
