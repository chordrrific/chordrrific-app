import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { db } from '../../src/lib/server/db';
import { createSong } from '../../src/lib/server/catalog';
import {
	activatePresentationControl,
	beginPresentation,
	getPresentation,
	publishPresentationView,
	releasePresentationControl
} from '../../src/lib/server/presentations';
import { updateOwnPreferences } from '../../src/lib/server/user-preferences';
import { createUser, deleteUser } from '../../src/lib/server/users';
import {
	cloneViewerStyles,
	defaultViewerStyles,
	selectThemePreset
} from '../../src/lib/core/viewer-styles';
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
	scroll: { blockId: null, offsetRatio: 0, fallbackRatio: 0 },
	themeMode: 'dark'
};

let ownerId: string;

beforeAll(async () => {
	ownerId = (
		await createUser({
			email: 'presentation-preferences@example.test',
			password: 'long-test-password'
		})
	).id;
});

afterEach(async () => {
	await db.presentationSession.deleteMany({ where: { ownerId } });
});

afterAll(async () => {
	await deleteUser(ownerId);
	await db.$disconnect();
});

describe('PRES-002: preferencias visuales de una presentación', () => {
	it('C01, C02 y C07: un guardado con control activo publica preferencias y colores sin cambiar la vista', async () => {
		const song = await createSong(ownerId, {
			content: '{title: Prueba}\n{copyright: Autor}\n[C]Letra'
		});
		const started = await beginPresentation(ownerId, { songId: song.id, view });
		await activatePresentationControl(ownerId, started.id, 'controller-a', {
			songId: song.id,
			view
		});
		const before = await getPresentation(ownerId, started.id);
		const styles = cloneViewerStyles(defaultViewerStyles);
		styles.light = selectThemePreset(styles.light, 'light', 'violet');
		styles.dark = selectThemePreset(styles.dark, 'dark', 'ocean');
		await updateOwnPreferences(ownerId, {
			copyrightPosition: 'bottom',
			accidentalMode: 'flat',
			viewerStyles: styles
		});
		const updated = await getPresentation(ownerId, started.id);
		expect(updated.revision).toBeGreaterThan(before.revision);
		expect(updated).toMatchObject({
			songId: song.id,
			view,
			visualPreferences: {
				copyrightPosition: 'bottom',
				accidentalMode: 'flat',
				viewerStyles: {
					light: { palette: { accent: styles.light.palette.accent } },
					dark: { palette: { accent: styles.dark.palette.accent } }
				}
			}
		});
	});

	it('C03 y C04: conserva y publica el modo del Visor iniciador y del controlador', async () => {
		const song = await createSong(ownerId, { content: '{title: Modo}' });
		const started = await beginPresentation(ownerId, { songId: song.id, view });
		expect(started.view).toMatchObject({ themeMode: 'dark' });
		const control = await activatePresentationControl(ownerId, started.id, 'controller-a', {
			songId: song.id,
			view
		});
		const changed = await publishPresentationView(
			ownerId,
			started.id,
			'controller-a',
			control.controlEpoch,
			{ ...view, themeMode: 'light' }
		);
		expect(changed.view).toMatchObject({ themeMode: 'light' });
	});

	it('C07: sin controlador espera y aplica los cambios al tomar el control', async () => {
		const song = await createSong(ownerId, { content: '{title: Espera}' });
		const started = await beginPresentation(ownerId, { songId: song.id, view });
		const first = await activatePresentationControl(ownerId, started.id, 'controller-a', {
			songId: song.id,
			view
		});
		await releasePresentationControl(ownerId, started.id, 'controller-a', first.controlEpoch);
		const before = await getPresentation(ownerId, started.id);
		await updateOwnPreferences(ownerId, { copyrightPosition: 'hidden' });
		expect((await getPresentation(ownerId, started.id)).revision).toBe(before.revision);
		await activatePresentationControl(ownerId, started.id, 'controller-b', {
			songId: song.id,
			view
		});
		const resumed = await getPresentation(ownerId, started.id);
		expect(resumed.revision).toBeGreaterThan(before.revision);
		expect(resumed).toMatchObject({
			songId: song.id,
			visualPreferences: { copyrightPosition: 'hidden' }
		});
	});
});
