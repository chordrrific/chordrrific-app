import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { db } from '../../src/lib/server/db';
import { createSong } from '../../src/lib/server/catalog';
import {
	activatePresentationControl,
	advancePresentationScroll,
	beginPresentation,
	claimPresentationDisplay,
	getPresentation,
	publishPresentationView,
	publishPresentationViewer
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
	scroll: { blockId: 'verse-1', offsetRatio: 0, fallbackRatio: 0.1 }
};

let ownerId: string;
let otherId: string;

beforeAll(async () => {
	ownerId = (
		await createUser({
			email: 'presentation-advance-owner@example.test',
			password: 'long-test-password'
		})
	).id;
	otherId = (
		await createUser({
			email: 'presentation-advance-other@example.test',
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

describe('PRES-001 C22, C25 y C26: avance exclusivo y persistente', () => {
	it('C22: acumula pasos, conserva la revisión y los recupera al reconectar', async () => {
		const song = await createSong(ownerId, { content: '{title: Uno}\n[C]Texto' });
		const session = await beginPresentation(ownerId, { songId: song.id, view });
		await claimPresentationDisplay(ownerId, session.id, 'screen-a');
		const control = await activatePresentationControl(ownerId, session.id, 'controller-a', {
			songId: song.id,
			view
		});
		const first = await advancePresentationScroll(
			ownerId,
			session.id,
			'controller-a',
			control.controlEpoch
		);
		expect(first.view.scroll.advanceSteps).toBe(1);
		expect(first.revision).toBeGreaterThan(control.revision);
		const second = await advancePresentationScroll(
			ownerId,
			session.id,
			'controller-a',
			control.controlEpoch
		);
		expect(second.view.scroll.advanceSteps).toBe(2);
		await publishPresentationView(ownerId, session.id, 'controller-a', control.controlEpoch, {
			...view,
			zoom: 150
		});
		expect(
			(await claimPresentationDisplay(ownerId, session.id, 'screen-a')).view.scroll.advanceSteps
		).toBe(2);
	});

	it('C25: cambiar de pasaje o canción reinicia los pasos adicionales', async () => {
		const firstSong = await createSong(ownerId, { content: '{title: Uno}\n[C]Texto' });
		const nextSong = await createSong(ownerId, { content: '{title: Dos}\n[D]Texto' });
		const session = await beginPresentation(ownerId, { songId: firstSong.id, view });
		await claimPresentationDisplay(ownerId, session.id, 'screen-a');
		const control = await activatePresentationControl(ownerId, session.id, 'controller-a', {
			songId: firstSong.id,
			view
		});
		await advancePresentationScroll(ownerId, session.id, 'controller-a', control.controlEpoch);
		await publishPresentationView(ownerId, session.id, 'controller-a', control.controlEpoch, {
			...view,
			scroll: { blockId: 'verse-2', offsetRatio: 0, fallbackRatio: 0.4 }
		});
		expect((await getPresentation(ownerId, session.id)).view.scroll.advanceSteps ?? 0).toBe(0);
		await advancePresentationScroll(ownerId, session.id, 'controller-a', control.controlEpoch);
		await publishPresentationViewer(ownerId, session.id, 'controller-a', control.controlEpoch, {
			songId: nextSong.id,
			view
		});
		expect((await getPresentation(ownerId, session.id)).view.scroll.advanceSteps ?? 0).toBe(0);
	});

	it('C26: rechaza al controlador ajeno, la generación antigua y la pantalla desconectada', async () => {
		const song = await createSong(ownerId, { content: '{title: Uno}\n[C]Texto' });
		const session = await beginPresentation(ownerId, { songId: song.id, view });
		const control = await activatePresentationControl(ownerId, session.id, 'controller-a', {
			songId: song.id,
			view
		});
		await expect(
			advancePresentationScroll(ownerId, session.id, 'controller-a', control.controlEpoch)
		).rejects.toThrow();
		await claimPresentationDisplay(ownerId, session.id, 'screen-a');
		await expect(
			advancePresentationScroll(otherId, session.id, 'controller-a', control.controlEpoch)
		).rejects.toThrow();
		await expect(
			advancePresentationScroll(ownerId, session.id, 'controller-b', control.controlEpoch)
		).rejects.toThrow();
		await expect(
			advancePresentationScroll(ownerId, session.id, 'controller-a', control.controlEpoch - 1)
		).rejects.toThrow();
		expect((await getPresentation(ownerId, session.id)).view.scroll.advanceSteps ?? 0).toBe(0);
	});
});
