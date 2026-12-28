import type { RequestHandler } from './$types';
import { requireUser } from '#lib/server/auth.js';
import { api } from '#lib/server/http.js';
import { endPresentation, getPresentation } from '#lib/server/presentations.js';

export const GET: RequestHandler = (event) =>
	api(event, async () => getPresentation(requireUser(event).id, event.params.id));

export const DELETE: RequestHandler = (event) =>
	api(event, async () => {
		await endPresentation(requireUser(event).id, event.params.id);
		return { ok: true };
	});
