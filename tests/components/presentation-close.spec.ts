import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import PresenterPage from '../../src/routes/app/present/[id]/+page.svelte';
import type { PageData } from '../../src/routes/app/present/[id]/$types.js';
import { defaultUserPreferences } from '../../src/lib/core/user-preferences.js';
import type { PresentationSnapshot } from '../../src/lib/client/presentation-network.js';

const presentation: PresentationSnapshot = {
	id: 'presentation-close-test',
	songId: null,
	view: {
		semitones: 0,
		notation: 'symbol',
		instrument: 'guitar',
		chorusMode: 'label',
		referenceModes: {},
		chordsMode: 'hidden',
		chordsSize: 100,
		chordsRows: 0,
		chordsScrollGlow: true,
		zoom: 100,
		query: '',
		scroll: { blockId: null, offsetRatio: 0, fallbackRatio: 0 }
	},
	revision: 1,
	appliedRevision: 0,
	displayTabId: null,
	displayConnected: false,
	controllerTabId: null,
	controlEpoch: 0,
	expiresAt: '2026-12-29T00:00:00.000Z'
};

let host: HTMLDivElement;
let mounted: ReturnType<typeof mount> | null = null;
let beacon: ReturnType<typeof vi.fn<(url: string, data?: BodyInit | null) => boolean>>;

beforeEach(() => {
	host = document.createElement('div');
	document.body.append(host);
	sessionStorage.clear();
	beacon = vi.fn<(url: string, data?: BodyInit | null) => boolean>(() => true);
	vi.stubGlobal('navigator', { sendBeacon: beacon });
	vi.stubGlobal(
		'fetch',
		vi.fn(() => new Promise<Response>(() => undefined))
	);
});

afterEach(() => {
	if (mounted) flushSync(() => unmount(mounted!));
	mounted = null;
	host.remove();
	sessionStorage.clear();
	vi.unstubAllGlobals();
});

describe('PRES-001-C12: salida de la pantalla presentadora', () => {
	it('avisa al servidor al cerrar la pestaña para liberar su puesto', async () => {
		flushSync(() => {
			mounted = mount(PresenterPage, {
				target: host,
				props: { data: { presentation, user: defaultUserPreferences } as unknown as PageData }
			});
		});
		window.dispatchEvent(new Event('pagehide'));
		expect(beacon).toHaveBeenCalledTimes(1);
		expect(beacon.mock.lastCall?.[0]).toBe('/api/presentations/presentation-close-test/leave');
		const payload = beacon.mock.lastCall?.[1];
		expect(payload).toBeInstanceOf(Blob);
		expect(JSON.parse(await (payload as Blob).text())).toEqual({
			displayId: sessionStorage.getItem('chordrrific-presentation-display-tab')
		});
	});
});
