import { describe, expect, it, vi } from 'vitest';
import { createPresentationController } from './presentation-controller.js';
import type { PresentationView } from '../core/presentation.js';

const view: PresentationView = {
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
};

type ViewerEnvelope = { songId: string; view: PresentationView };

function api() {
	return {
		activate: vi
			.fn<(tabId: string, viewer: ViewerEnvelope | null) => Promise<{ controlEpoch: number }>>()
			.mockResolvedValue({ controlEpoch: 1 }),
		release: vi.fn<(tabId: string, epoch: number) => Promise<void>>().mockResolvedValue(undefined),
		showViewer: vi
			.fn<(tabId: string, epoch: number, viewer: ViewerEnvelope) => Promise<void>>()
			.mockResolvedValue(undefined),
		setView: vi
			.fn<(tabId: string, epoch: number, state: PresentationView) => Promise<void>>()
			.mockResolvedValue(undefined)
	};
}

describe('PRES-001: interruptor de la pestaña controladora', () => {
	it('C02 y C03: mantiene el control fuera del visor y envía el próximo visor abierto', async () => {
		const transport = api();
		const control = createPresentationController(transport, 'tab-a');
		await control.activate({ songId: 'song-a', view });
		expect(transport.activate).toHaveBeenCalledWith('tab-a', { songId: 'song-a', view });
		control.viewerClosed();
		expect(control.isActive()).toBe(true);
		expect(transport.showViewer).not.toHaveBeenCalled();
		await control.viewerChanged({ ...view, zoom: 150 });
		expect(transport.setView).not.toHaveBeenCalled();
		await control.viewerOpened({ songId: 'song-b', view });
		expect(transport.showViewer).toHaveBeenCalledWith('tab-a', 1, {
			songId: 'song-b',
			view
		});
	});

	it('C02: puede activarse sin visor y espera hasta que se abra una canción', async () => {
		const transport = api();
		const control = createPresentationController(transport, 'tab-a');
		await control.activate(null);
		expect(transport.activate).toHaveBeenCalledWith('tab-a', null);
		expect(transport.showViewer).not.toHaveBeenCalled();
		await control.viewerOpened({ songId: 'song-a', view });
		expect(transport.showViewer).toHaveBeenCalledWith('tab-a', 1, {
			songId: 'song-a',
			view
		});
	});

	it('C02 y C08: al volver de editar publica incluso la misma canción', async () => {
		const transport = api();
		const control = createPresentationController(transport, 'tab-a');
		await control.activate({ songId: 'song-a', view });
		control.viewerClosed();
		await control.viewerOpened({ songId: 'song-a', view: { ...view, query: 'nuevo' } });
		expect(transport.showViewer).toHaveBeenCalledWith('tab-a', 1, {
			songId: 'song-a',
			view: { ...view, query: 'nuevo' }
		});
	});

	it('C02 y C12: apagar conserva la pantalla y los cambios siguientes quedan locales', async () => {
		const transport = api();
		const control = createPresentationController(transport, 'tab-a');
		await control.activate({ songId: 'song-a', view });
		await control.deactivate();
		expect(transport.release).toHaveBeenCalledWith('tab-a', 1);
		expect(control.isActive()).toBe(false);
		await control.viewerOpened({ songId: 'song-b', view });
		await control.viewerChanged({ ...view, zoom: 150 });
		expect(transport.showViewer).not.toHaveBeenCalled();
		expect(transport.setView).not.toHaveBeenCalled();
	});

	it('C07 y C09: envía el estado aplicado del visor, sin guardar preferencias', async () => {
		const transport = api();
		const control = createPresentationController(transport, 'tab-a');
		await control.activate({ songId: 'song-a', view });
		const result = { ...view, notation: 'solfege' as const, zoom: 150 };
		await control.viewerChanged(result);
		expect(transport.setView).toHaveBeenCalledWith('tab-a', 1, result);
	});

	it('C04: agrupa movimientos mientras hay un envío pendiente y conserva el último', async () => {
		const transport = api();
		const control = createPresentationController(transport, 'tab-a');
		await control.activate({ songId: 'song-a', view });
		let finishFirst = (): void => {
			throw new Error('El primer envío aún no se ha iniciado');
		};
		transport.setView.mockImplementationOnce(
			() =>
				new Promise<void>((resolve) => {
					finishFirst = resolve;
				})
		);
		const first = control.viewerChanged({
			...view,
			scroll: { ...view.scroll, fallbackRatio: 0.1 }
		});
		void control.viewerChanged({ ...view, scroll: { ...view.scroll, fallbackRatio: 0.2 } });
		void control.viewerChanged({ ...view, scroll: { ...view.scroll, fallbackRatio: 0.3 } });
		expect(transport.setView).toHaveBeenCalledTimes(1);
		finishFirst();
		await first;
		await vi.waitFor(() => expect(transport.setView).toHaveBeenCalledTimes(2));
		expect(transport.setView.mock.lastCall?.[2].scroll.fallbackRatio).toBe(0.3);
	});

	it('C03 y C04: al abrir otra canción descarta desplazamientos pendientes de la anterior', async () => {
		const transport = api();
		const control = createPresentationController(transport, 'tab-a');
		await control.activate({ songId: 'song-a', view });
		let finishFirst = (): void => {
			throw new Error('El primer envío aún no se ha iniciado');
		};
		transport.setView.mockImplementationOnce(
			() =>
				new Promise<void>((resolve) => {
					finishFirst = resolve;
				})
		);
		const inFlight = control.viewerChanged({
			...view,
			scroll: { ...view.scroll, fallbackRatio: 0.1 }
		});
		void control.viewerChanged({ ...view, scroll: { ...view.scroll, fallbackRatio: 0.2 } });
		const nextSong = control.viewerOpened({ songId: 'song-b', view });
		expect(transport.showViewer).not.toHaveBeenCalled();
		finishFirst();
		await inFlight;
		await nextSong;
		expect(transport.setView).toHaveBeenCalledTimes(1);
		expect(transport.showViewer).toHaveBeenCalledWith('tab-a', 1, {
			songId: 'song-b',
			view
		});
	});

	it('C10: el relevo apaga el control anterior y descarta sus cambios posteriores', async () => {
		const transport = api();
		const control = createPresentationController(transport, 'tab-a');
		await control.activate({ songId: 'song-a', view });
		control.acceptControlOwner('tab-b', 2);
		expect(control.isActive()).toBe(false);
		await control.viewerChanged({ ...view, zoom: 200 });
		expect(transport.setView).not.toHaveBeenCalled();
	});
});
