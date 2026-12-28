import type { RequestHandler } from './$types';
import { parsePresentationView } from '#lib/core/presentation.js';
import { ValidationError } from '#lib/core/validation.js';
import { requireUser } from '#lib/server/auth.js';
import { api, readBody } from '#lib/server/http.js';
import { beginPresentation, getOwnPresentation } from '#lib/server/presentations.js';

export const GET: RequestHandler = (event) =>
	api(event, async () => getOwnPresentation(requireUser(event).id));

export const POST: RequestHandler = (event) =>
	api(
		event,
		async () => {
			const body = await readBody(event);
			if (typeof body.songId !== 'string') throw new ValidationError('Song is required');
			return beginPresentation(requireUser(event).id, {
				songId: body.songId,
				view: parsePresentationView(body.view)
			});
		},
		201
	);
