import type { RequestHandler } from './$types';
import { error } from '@sveltejs/kit';
import { requireUser } from '#lib/server/auth.js';
import { api, readBody } from '#lib/server/http.js';
import { updateContextViewerPins } from '#lib/server/catalog.js';

export const PATCH: RequestHandler = (event) =>
	api(event, async () => {
		const body = await readBody(event);
		const kind = body.contextKind;
		const id = body.contextId;
		if ((kind !== 'collection' && kind !== 'tag') || typeof id !== 'string' || !id) {
			error(400, 'Invalid viewer pin context');
		}
		return updateContextViewerPins(requireUser(event).id, event.params.id, { kind, id }, body);
	});
