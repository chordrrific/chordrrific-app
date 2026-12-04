import type { RequestHandler } from './$types';
import { requireAdmin } from '#lib/server/auth.js';
import { adminContactSettings, setAdminContactEmail } from '#lib/server/admin-contact.js';
import { api, readBody } from '#lib/server/http.js';

export const GET: RequestHandler = (event) =>
	api(event, async () => {
		requireAdmin(event);
		return adminContactSettings();
	});

export const PATCH: RequestHandler = (event) =>
	api(event, async () => {
		requireAdmin(event);
		const body = await readBody(event);
		return setAdminContactEmail(body.email);
	});
