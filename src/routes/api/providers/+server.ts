import type { RequestHandler } from './$types';
import { requireAdmin } from '#lib/server/auth.js';
import { api, readBody } from '#lib/server/http.js';
import { createProvider, listProviders } from '#lib/server/providers.js';

export const GET: RequestHandler = (event) =>
	api(event, async () => {
		requireAdmin(event);
		return listProviders();
	});

export const POST: RequestHandler = (event) =>
	api(
		event,
		async () => {
			requireAdmin(event);
			return createProvider(await readBody(event));
		},
		201
	);
