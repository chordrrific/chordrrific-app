import type { RequestHandler } from './$types';
import { requireUser } from '#lib/server/auth.js';
import { api } from '#lib/server/http.js';
import { listEnabledFileImporters } from '#lib/server/providers.js';

export const GET: RequestHandler = (event) =>
	api(event, async () => {
		requireUser(event);
		return listEnabledFileImporters();
	});
