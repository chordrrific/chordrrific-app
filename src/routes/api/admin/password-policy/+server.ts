import type { RequestHandler } from './$types';
import { requireAdmin } from '#lib/server/auth.js';
import { api, readBody } from '#lib/server/http.js';
import { passwordPolicy, setPasswordMinLength } from '#lib/server/password-policy.js';

export const GET: RequestHandler = (event) =>
	api(event, async () => {
		requireAdmin(event);
		return passwordPolicy();
	});

export const PATCH: RequestHandler = (event) =>
	api(event, async () => {
		requireAdmin(event);
		const body = await readBody(event);
		return setPasswordMinLength(body.minLength);
	});
