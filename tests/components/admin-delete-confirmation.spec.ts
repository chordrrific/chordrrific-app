// @vitest-environment jsdom

import { flushSync, mount, tick, unmount } from 'svelte';
import { get } from 'svelte/store';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { request } from '../../src/lib/client/api.js';
import { confirmation, resolveConfirmation } from '../../src/lib/client/confirmation.js';
import { locale } from '../../src/lib/client/i18n.js';
import AdminPage from '../../src/routes/app/admin/+page.svelte';
import type { PageData } from '../../src/routes/app/admin/$types.js';

vi.mock('../../src/lib/client/api.js', async (importOriginal) => {
	const original = await importOriginal<typeof import('../../src/lib/client/api.js')>();
	return {
		...original,
		request: vi.fn(async () => [
			{ id: 'user-1', email: 'ana@example.test', isAdmin: false, isActive: true }
		])
	};
});

let host: HTMLDivElement;
let page: ReturnType<typeof mount>;

beforeEach(() => {
	locale.set('es');
	vi.mocked(request).mockClear();
	host = document.createElement('div');
	document.body.append(host);
	const data = {
		user: { id: 'admin-1' },
		registration: {
			registrationOpen: true,
			registrationEnabled: true,
			registrationLimit: 0,
			registrationCount: 0
		},
		passwordPolicy: { minLength: 15 },
		adminContact: { overrideEmail: null, effectiveEmail: null }
	} as unknown as PageData;
	flushSync(() => {
		page = mount(AdminPage, { target: host, props: { data } });
	});
});

afterEach(() => {
	resolveConfirmation(false);
	flushSync(() => unmount(page));
	host.remove();
	locale.set('es');
});

describe('TEXT-001: confirmar el borrado de una cuenta', () => {
	it('C01: nombra la cuenta y sus datos en ambos idiomas; cancelar no borra', async () => {
		await vi.waitFor(() => expect(host.textContent).toContain('ana@example.test'));
		const account = [...host.querySelectorAll('li')].find((item) =>
			item.textContent?.includes('ana@example.test')
		);
		if (!account) throw new Error('No se encontró la cuenta de prueba');
		const remove = account.querySelector<HTMLButtonElement>('button.danger');
		if (!remove) throw new Error('No se encontró Eliminar cuenta');

		flushSync(() => remove.click());
		expect(get(confirmation)?.message).toContain('ana@example.test');
		expect(get(confirmation)?.message).toContain('datos');
		expect(get(confirmation)?.message).not.toContain('canción');
		resolveConfirmation(false);
		await tick();

		flushSync(() => locale.set('en'));
		flushSync(() => remove.click());
		expect(get(confirmation)?.message).toContain('ana@example.test');
		expect(get(confirmation)?.message).toContain('data');
		expect(get(confirmation)?.message).not.toContain('song');
		resolveConfirmation(false);
		await tick();
		expect(vi.mocked(request).mock.calls.filter(([, method]) => method === 'DELETE')).toHaveLength(
			0
		);
	});
});
