import type { RequestHandler } from './$types';
import { requireAdmin } from '#lib/server/auth.js';
import { api } from '#lib/server/http.js';
import { refreshProviderStatus } from '#lib/server/providers.js';

export const GET: RequestHandler = (event) =>
	api(event, async () => {
		requireAdmin(event);
		return refreshProviderStatus(event.params.id);
	});
