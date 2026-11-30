import type { RequestHandler } from './$types';
import { requireAdmin } from '#lib/server/auth.js';
import { api, readBody } from '#lib/server/http.js';
import { reorderProviders } from '#lib/server/providers.js';

export const PUT: RequestHandler = (event) =>
	api(event, async () => {
		requireAdmin(event);
		const body = await readBody(event);
		return reorderProviders(body.ids);
	});
