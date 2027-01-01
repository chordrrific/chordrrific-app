import { flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resolveConfirmation } from '#lib/client/confirmation.js';
import { locale } from '#lib/client/i18n.js';
import PreferencesSettings from '#lib/components/PreferencesSettings.svelte';
import { defaultUserPreferences } from '#lib/core/user-preferences.js';

// Texto exacto destinado a tests/components/automatic-numbering-settings.spec.ts.
vi.mock('$app/navigation', () => ({
	beforeNavigate: () => undefined,
	goto: async () => undefined,
	refreshAll: async () => undefined
}));

let host: HTMLDivElement;
let mounted: ReturnType<typeof mount> | null = null;

async function show(savedNumbering?: Record<string, unknown>): Promise<void> {
	host = document.createElement('div');
	document.body.append(host);
	const user = {
		...defaultUserPreferences,
		id: 'numbering-account',
		isAdmin: false,
		...(savedNumbering ? { automaticNumbering: savedNumbering } : {})
	} as unknown as App.Locals['user'];
	flushSync(() => {
		mounted = mount(PreferencesSettings, { target: host, props: { user } });
	});
	const navigation = host.querySelector<HTMLButtonElement>(
		'[data-tour="preferences-visualization"]'
	);
	if (!navigation) throw new Error('No se encontró Visualización');
	flushSync(() => navigation.click());
	await tick();
}

function close(): void {
	if (mounted) flushSync(() => unmount(mounted!));
	mounted = null;
	host?.remove();
}

function numberingGroup(): HTMLFieldSetElement {
	const group = [...host.querySelectorAll<HTMLFieldSetElement>('.preference-group')].find(
		(candidate) =>
			candidate.querySelector(':scope > legend')?.textContent === 'Numeración automática'
	);
	if (!group) throw new Error('No se encontró Numeración automática');
	return group;
}

function part(name: string): HTMLFieldSetElement {
	const fieldset = [...numberingGroup().querySelectorAll<HTMLFieldSetElement>('fieldset')].find(
		(candidate) => candidate.querySelector(':scope > legend')?.textContent === name
	);
	if (!fieldset) throw new Error(`No se encontró ${name}`);
	return fieldset;
}

function controls(name: string): {
	enabled: HTMLInputElement;
	format: HTMLSelectElement;
	separator: HTMLInputElement;
} {
	const fieldset = part(name);
	const enabled = fieldset.querySelector<HTMLInputElement>('input[type="checkbox"]');
	const format = fieldset.querySelector<HTMLSelectElement>('select');
	const separator = fieldset.querySelector<HTMLInputElement>('input[type="text"]');
	if (!enabled || !format || !separator) throw new Error(`Faltan controles de ${name}`);
	return { enabled, format, separator };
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

describe('PREF-004: controles de Numeración automática', () => {
	it('C01 y C05: muestra tres partes con el estado inicial y los cinco formatos', async () => {
		await show();
		const group = numberingGroup();
		expect(
			[...group.querySelectorAll('fieldset > legend')]
				.filter((node) => node.parentElement !== group)
				.map((node) => node.textContent)
		).toEqual(['Estribillos', 'Versos', 'Puentes']);
		for (const name of ['Estribillos', 'Versos', 'Puentes']) {
			const { enabled, format, separator } = controls(name);
			expect(enabled.checked).toBe(name === 'Versos');
			expect([...format.options].map((option) => option.textContent?.trim())).toEqual([
				'1, 2, 3, ...',
				'I, II, III, ...',
				'Uno, Dos, Tres, ...',
				'Primero, Segundo, Tercero, ...',
				'Primera, Segunda, Tercera, ...'
			]);
			expect(format.value).toBe('decimal');
			expect(separator.value).toBe(' — ');
			expect(part(name).textContent).toContain('Separador de rótulo');
		}
		const verseFormat = controls('Versos').format;
		locale.set('en');
		await tick();
		expect([...verseFormat.options].map((option) => option.textContent?.trim())).toEqual([
			'1, 2, 3, ...',
			'I, II, III, ...',
			'One, Two, Three, ...',
			'First, Second, Third, ...',
			'First, Second, Third, ...'
		]);
	});

	it('C01 y C04: guarda por separado, conserva el formato apagado y restaura', async () => {
		await show();
		const chorus = controls('Estribillos');
		flushSync(() => {
			chorus.format.value = 'roman';
			chorus.format.dispatchEvent(new Event('change', { bubbles: true }));
			chorus.separator.value = ' / ';
			chorus.separator.dispatchEvent(new Event('input', { bubbles: true }));
		});
		const save = host.querySelector<HTMLButtonElement>(
			'.preferences-actions button[type="submit"]'
		);
		if (!save) throw new Error('No se encontró Guardar');
		flushSync(() => save.click());
		await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
		const sent = JSON.parse(String(vi.mocked(fetch).mock.calls[0][1]?.body)) as {
			automaticNumbering: Record<string, unknown>;
		};
		expect(sent.automaticNumbering).toMatchObject({
			chorus: { enabled: false, format: 'roman', labelSeparator: ' / ' },
			verse: { enabled: true, format: 'decimal', labelSeparator: ' — ' },
			bridge: { enabled: false, format: 'decimal', labelSeparator: ' — ' }
		});
		close();
		await show(sent.automaticNumbering);
		expect(controls('Estribillos').format.value).toBe('roman');
		expect(controls('Estribillos').separator.value).toBe(' / ');
		flushSync(() => controls('Estribillos').enabled.click());
		expect(controls('Estribillos').format.value).toBe('roman');
		const restore = host.querySelector<HTMLButtonElement>('.restore-preferences');
		if (!restore) throw new Error('No se encontró Restaurar');
		flushSync(() => restore.click());
		resolveConfirmation(true);
		await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
		const restored = JSON.parse(String(vi.mocked(fetch).mock.calls[1][1]?.body)) as {
			automaticNumbering: Record<string, unknown>;
		};
		expect(restored.automaticNumbering).toMatchObject({
			chorus: { enabled: false, format: 'decimal', labelSeparator: ' — ' },
			verse: { enabled: true, format: 'decimal', labelSeparator: ' — ' },
			bridge: { enabled: false, format: 'decimal', labelSeparator: ' — ' }
		});
	});
});
