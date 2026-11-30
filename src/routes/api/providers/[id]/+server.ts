import type { RequestHandler } from './$types';
import { requireAdmin } from '#lib/server/auth.js';
import { api, readBody } from '#lib/server/http.js';
import { deleteProvider, updateProvider } from '#lib/server/providers.js';

export const PATCH: RequestHandler = (event) =>
	api(event, async () => {
		requireAdmin(event);
		return updateProvider(event.params.id, await readBody(event));
	});

export const DELETE: RequestHandler = (event) =>
	api(event, async () => {
		requireAdmin(event);
		await deleteProvider(event.params.id);
		return { ok: true };
	});
