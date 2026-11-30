import type { RequestHandler } from './$types';
import { requireUser } from '#lib/server/auth.js';
import { api, readBody } from '#lib/server/http.js';
import { classifySongs } from '#lib/server/classification.js';

export const PUT: RequestHandler = (event) =>
	api(event, async () => {
		await classifySongs(requireUser(event).id, await readBody(event));
		return { ok: true };
	});
