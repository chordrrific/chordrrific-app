import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { db } from '../../src/lib/server/db';
import { createSong } from '../../src/lib/server/catalog';
import {
	beginPresentation,
	claimPresentationDisplay,
	getOwnPresentation,
	getPresentation,
	markPresentationDisplayLeaving
} from '../../src/lib/server/presentations';
import { createUser, deleteUser } from '../../src/lib/server/users';
import type { PresentationView } from '../../src/lib/core/presentation';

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
		await createUser({
			email: 'presentation-close-owner@example.test',
			password: 'long-test-password'
		})
	).id;
	otherId = (
		await createUser({
			email: 'presentation-close-other@example.test',
			password: 'long-test-password'
		})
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

describe('PRES-001-C12: cerrar la pantalla libera la sesión', () => {
	it('un cierre anunciado permite recargar brevemente, pero después invalida la URL y deja abrir otra presentación', async () => {
		const song = await createSong(ownerId, { content: '{title: Cierre}\n[C]Texto' });
		const first = await beginPresentation(ownerId, { songId: song.id, view });
		await claimPresentationDisplay(ownerId, first.id, 'screen-a');
		await markPresentationDisplayLeaving(ownerId, first.id, 'screen-a');
		expect((await getPresentation(ownerId, first.id)).displayConnected).toBe(false);
		const announced = await db.presentationSession.findUnique({ where: { id: first.id } });
		const graceMs = (announced?.displayLeaseUntil?.getTime() ?? 0) - Date.now();
		expect(graceMs).toBeGreaterThan(0);
		expect(graceMs).toBeLessThanOrEqual(5_000);
		expect((await getOwnPresentation(ownerId))?.id).toBe(first.id);
		await claimPresentationDisplay(ownerId, first.id, 'screen-a');
		expect((await getPresentation(ownerId, first.id)).displayConnected).toBe(true);
		expect((await getPresentation(ownerId, first.id)).songId).toBe(song.id);
		await markPresentationDisplayLeaving(ownerId, first.id, 'screen-a');
		await db.presentationSession.update({
			where: { id: first.id },
			data: { displayLeaseUntil: new Date(Date.now() - 1_000) }
		});
		expect(await getOwnPresentation(ownerId)).toBeNull();
		await expect(getPresentation(ownerId, first.id)).rejects.toThrow();
		const second = await beginPresentation(ownerId, { songId: song.id, view });
		expect(second.id).not.toBe(first.id);
	});

	it('un cierre brusco o una pantalla nunca conectada libera la sesión al caducar su presencia', async () => {
		const song = await createSong(ownerId, { content: '{title: Presencia}' });
		const neverClaimed = await beginPresentation(ownerId, { songId: song.id, view });
		const pending = await db.presentationSession.findUnique({ where: { id: neverClaimed.id } });
		const startupMs = (pending?.displayLeaseUntil?.getTime() ?? 0) - Date.now();
		expect(startupMs).toBeGreaterThan(0);
		expect(startupMs).toBeLessThanOrEqual(10_000);
		await db.presentationSession.update({
			where: { id: neverClaimed.id },
			data: { displayLeaseUntil: new Date(Date.now() - 1_000) }
		});
		expect(await getOwnPresentation(ownerId)).toBeNull();
		const connected = await beginPresentation(ownerId, { songId: song.id, view });
		await claimPresentationDisplay(ownerId, connected.id, 'screen-a');
		const live = await db.presentationSession.findUnique({ where: { id: connected.id } });
		const leaseMs = (live?.displayLeaseUntil?.getTime() ?? 0) - Date.now();
		expect(leaseMs).toBeGreaterThan(0);
		expect(leaseMs).toBeLessThanOrEqual(20_000);
		await db.presentationSession.update({
			where: { id: connected.id },
			data: { displayLeaseUntil: new Date(Date.now() - 1_000) }
		});
		expect(await getOwnPresentation(ownerId)).toBeNull();
		await expect(getPresentation(ownerId, connected.id)).rejects.toThrow();
		const reopened = await beginPresentation(ownerId, { songId: song.id, view });
		expect(reopened.id).not.toBe(connected.id);
	});

	it('solo la pantalla titular de la misma cuenta puede anunciar su cierre', async () => {
		const song = await createSong(ownerId, { content: '{title: Propia}' });
		const session = await beginPresentation(ownerId, { songId: song.id, view });
		await claimPresentationDisplay(ownerId, session.id, 'screen-a');
		await expect(markPresentationDisplayLeaving(otherId, session.id, 'screen-a')).rejects.toThrow();
		await expect(markPresentationDisplayLeaving(ownerId, session.id, 'screen-b')).rejects.toThrow();
		expect((await getOwnPresentation(ownerId))?.id).toBe(session.id);
	});
});
