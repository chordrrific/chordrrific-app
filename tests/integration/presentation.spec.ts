import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { db } from '../../src/lib/server/db';
import {
	createCollection,
	createSong,
	deleteSong,
	getSong,
	setCollectionSongs,
	updateContextViewerPins,
	updateSong
} from '../../src/lib/server/catalog';
import {
	acknowledgePresentation,
	activatePresentationControl,
	beginPresentation,
	claimPresentationDisplay,
	endPresentation,
	getPresentation,
	publishPresentationView,
	publishPresentationViewer,
	releasePresentationControl
} from '../../src/lib/server/presentations';
import { createUser, deleteUser } from '../../src/lib/server/users';
import type { PresentationView } from '../../src/lib/core/presentation';
import { GET as getEvents } from '../../src/routes/api/presentations/[id]/events/+server';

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

let ownerId: string;
let otherId: string;

beforeAll(async () => {
	ownerId = (
		await createUser({ email: 'presentation-owner@example.test', password: 'long-test-password' })
	).id;
	otherId = (
		await createUser({ email: 'presentation-other@example.test', password: 'long-test-password' })
	).id;
});

afterEach(async () => {
	await db.presentationSession.deleteMany({ where: { ownerId } });
});

afterAll(async () => {
	await deleteUser(ownerId);
	await deleteUser(otherId);
	await db.$disconnect();
});

describe('PRES-001: sesión SQLite y autorización', () => {
	it('C01: mantiene una presentación por cuenta, una pantalla y acceso privado', async () => {
		const song = await createSong(ownerId, { content: '{title: Uno}\n[C]Línea' });
		const session = await beginPresentation(ownerId, { songId: song.id, view });
		await expect(beginPresentation(ownerId, { songId: song.id, view })).rejects.toThrow();
		expect(await db.presentationSession.count({ where: { ownerId } })).toBe(1);
		expect((await getPresentation(ownerId, session.id)).songId).toBe(song.id);
		await expect(getPresentation(otherId, session.id)).rejects.toThrow();
		await claimPresentationDisplay(ownerId, session.id, 'screen-a');
		await expect(claimPresentationDisplay(ownerId, session.id, 'screen-b')).rejects.toThrow();
		await claimPresentationDisplay(ownerId, session.id, 'screen-a');
	});

	it('C02, C03, C05, C06 y C07: envía el visor activo y conserva la última vista al apagar', async () => {
		const first = await createSong(ownerId, { content: '{title: Primera}\n[C]Uno' });
		const second = await createSong(ownerId, { content: '{title: Segunda}\n[D]Dos' });
		const session = await beginPresentation(ownerId, { songId: first.id, view });
		const control = await activatePresentationControl(ownerId, session.id, 'controller-a', {
			songId: first.id,
			view
		});
		const changed: PresentationView = {
			...view,
			semitones: 2,
			chorusMode: 'expanded',
			referenceModes: { 3: 'label' },
			notation: 'solfege',
			instrument: 'piano',
			chordsMode: 'below',
			zoom: 150,
			query: 'Dos'
		};
		await publishPresentationViewer(ownerId, session.id, 'controller-a', control.controlEpoch, {
			songId: second.id,
			view: changed
		});
		await releasePresentationControl(ownerId, session.id, 'controller-a', control.controlEpoch);
		const frozen = await getPresentation(ownerId, session.id);
		expect(frozen).toMatchObject({ songId: second.id, view: changed });
		await expect(
			publishPresentationView(ownerId, session.id, 'controller-a', control.controlEpoch, view)
		).rejects.toThrow();
		expect((await getPresentation(ownerId, session.id)).revision).toBe(frozen.revision);
		expect((await getSong(ownerId, second.id)).content).toBe('{title: Segunda}\n[D]Dos');
	});

	it('C03: nunca acepta una canción ajena en el visor presentado', async () => {
		const own = await createSong(ownerId, { content: '{title: Propia}' });
		const foreign = await createSong(otherId, { content: '{title: Ajena}' });
		const session = await beginPresentation(ownerId, { songId: own.id, view });
		const control = await activatePresentationControl(ownerId, session.id, 'controller-a', null);
		await expect(
			publishPresentationViewer(ownerId, session.id, 'controller-a', control.controlEpoch, {
				songId: foreign.id,
				view
			})
		).rejects.toThrow();
		expect((await getPresentation(ownerId, session.id)).songId).toBe(own.id);
		await deleteSong(ownerId, own.id);
		await expect(
			publishPresentationViewer(ownerId, session.id, 'controller-a', control.controlEpoch, {
				songId: own.id,
				view
			})
		).rejects.toThrow();
	});

	it('C08 y C09: vuelve a publicar la misma canción editada sin alterar sus chinchetas', async () => {
		const song = await createSong(ownerId, { content: '{title: Antes}\n[C]Viejo' });
		const session = await beginPresentation(ownerId, { songId: song.id, view });
		const control = await activatePresentationControl(ownerId, session.id, 'controller-a', {
			songId: song.id,
			view
		});
		const before = await getPresentation(ownerId, session.id);
		const collection = await createCollection(ownerId, { name: 'Presentación' });
		await setCollectionSongs(ownerId, collection.id, [song.id]);
		await updateSong(ownerId, song.id, {
			content: '{title: Después}\n[D]Nuevo',
			pinnedNotation: 'solfege'
		});
		await updateContextViewerPins(
			ownerId,
			song.id,
			{ kind: 'collection', id: collection.id },
			{
				pinnedNotation: 'number'
			}
		);
		const pinnedView = { ...view, notation: 'number' as const };
		await publishPresentationViewer(ownerId, session.id, 'controller-a', control.controlEpoch, {
			songId: song.id,
			view: pinnedView
		});
		const refreshed = await getPresentation(ownerId, session.id);
		expect(refreshed.revision).toBeGreaterThan(before.revision);
		expect(refreshed.view.notation).toBe('number');
		expect((await getSong(ownerId, song.id)).content).toBe('{title: Después}\n[D]Nuevo');
		await releasePresentationControl(ownerId, session.id, 'controller-a', control.controlEpoch);
		expect((await getSong(ownerId, song.id)).pinnedNotation).toBe('solfege');
		expect((await getSong(ownerId, song.id)).collections[0].pinnedNotation).toBe('number');
		await endPresentation(ownerId, session.id);
		expect((await getSong(ownerId, song.id)).collections[0].pinnedNotation).toBe('number');
	});

	it('C10: otro controlador toma el puesto y bloquea órdenes en vuelo del anterior', async () => {
		const song = await createSong(ownerId, { content: '{title: Relevo}' });
		const session = await beginPresentation(ownerId, { songId: song.id, view });
		const first = await activatePresentationControl(ownerId, session.id, 'controller-a', null);
		const second = await activatePresentationControl(ownerId, session.id, 'controller-b', null);
		expect(second.controlEpoch).toBeGreaterThan(first.controlEpoch);
		await expect(
			publishPresentationView(ownerId, session.id, 'controller-a', first.controlEpoch, {
				...view,
				zoom: 200
			})
		).rejects.toThrow();
		await expect(
			releasePresentationControl(ownerId, session.id, 'controller-a', first.controlEpoch)
		).rejects.toThrow();
		await publishPresentationView(ownerId, session.id, 'controller-b', second.controlEpoch, {
			...view,
			zoom: 150
		});
		expect((await getPresentation(ownerId, session.id)).view.zoom).toBe(150);
	});

	it('C11 y C12: conserva el snapshot al reconectar y anula la URL al terminar', async () => {
		const song = await createSong(ownerId, { content: '{title: Final}' });
		const session = await beginPresentation(ownerId, { songId: song.id, view });
		await claimPresentationDisplay(ownerId, session.id, 'screen-a');
		const control = await activatePresentationControl(ownerId, session.id, 'controller-a', null);
		const updated = await publishPresentationView(
			ownerId,
			session.id,
			'controller-a',
			control.controlEpoch,
			{
				...view,
				zoom: 150
			}
		);
		await acknowledgePresentation(ownerId, session.id, 'screen-a', updated.revision);
		expect(await getPresentation(ownerId, session.id)).toMatchObject({
			view: { zoom: 150 },
			controllerTabId: 'controller-a',
			controlEpoch: control.controlEpoch,
			appliedRevision: updated.revision
		});
		await endPresentation(ownerId, session.id);
		await expect(getPresentation(ownerId, session.id)).rejects.toThrow();
		const next = await beginPresentation(ownerId, { songId: song.id, view });
		expect(next.id).not.toBe(session.id);
		await expect(getPresentation(ownerId, session.id)).rejects.toThrow();
	});

	it('C01 y C11: el canal de eventos exige cuenta y entrega el snapshot inicial', async () => {
		const song = await createSong(ownerId, { content: '{title: Eventos}' });
		const session = await beginPresentation(ownerId, { songId: song.id, view });
		const url = new URL(`http://localhost:3000/api/presentations/${session.id}/events`);
		type Event = Parameters<typeof getEvents>[0];
		const aborter = new AbortController();
		const request = new Request(url, { signal: aborter.signal });
		await expect(
			getEvents({ request, url, params: { id: session.id }, locals: { user: null } } as Event)
		).rejects.toMatchObject({ status: 401 });
		await expect(
			getEvents({
				request,
				url,
				params: { id: session.id },
				locals: { user: { id: otherId, isAdmin: false } }
			} as Event)
		).rejects.toMatchObject({ status: 404 });
		const response = await getEvents({
			request,
			url,
			params: { id: session.id },
			locals: { user: { id: ownerId, isAdmin: false } }
		} as Event);
		expect(response.headers.get('content-type')).toContain('text/event-stream');
		const reader = response.body?.getReader();
		expect(reader).toBeDefined();
		const first = await reader!.read();
		const firstEvent = new TextDecoder().decode(first.value);
		expect(firstEvent).toContain('data:');
		expect(firstEvent).toContain(session.id);
		aborter.abort();
		await reader!.cancel();
	});
});
