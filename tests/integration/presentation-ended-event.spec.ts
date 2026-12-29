import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { db } from '../../src/lib/server/db.js';
import { createSong } from '../../src/lib/server/catalog.js';
import { beginPresentation, endPresentation } from '../../src/lib/server/presentations.js';
import { createUser, deleteUser } from '../../src/lib/server/users.js';
import { GET as getEvents } from '../../src/routes/api/presentations/[id]/events/+server.js';
import type { PresentationView } from '../../src/lib/core/presentation.js';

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

beforeAll(async () => {
	ownerId = (
		await createUser({
			email: 'presentation-ended-event@example.test',
			password: 'long-test-password'
		})
	).id;
});

afterAll(async () => {
	await deleteUser(ownerId);
	await db.$disconnect();
});

describe('CP-03 y CP-04: finalización observada por la pantalla', () => {
	it('terminar la sesión comunica el evento ended al canal de la pantalla', async () => {
		const song = await createSong(ownerId, { content: '{title: Evento de fin}\n[C]Texto' });
		const presentation = await beginPresentation(ownerId, { songId: song.id, view });
		const url = new URL(`http://localhost:3000/api/presentations/${presentation.id}/events`);
		type Event = Parameters<typeof getEvents>[0];
		const aborter = new AbortController();
		const request = new Request(url, { signal: aborter.signal });
		const response = await getEvents({
			request,
			url,
			params: { id: presentation.id },
			locals: { user: { id: ownerId, isAdmin: false } }
		} as Event);
		const reader = response.body?.getReader();
		expect(reader).toBeDefined();
		const first = await reader!.read();
		expect(new TextDecoder().decode(first.value)).toContain(presentation.id);
		await endPresentation(ownerId, presentation.id);
		const ended = await reader!.read();
		expect(new TextDecoder().decode(ended.value)).toContain('event: ended');
		expect((await reader!.read()).done).toBe(true);
		aborter.abort();
	});
});
