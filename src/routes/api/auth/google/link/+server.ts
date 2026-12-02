import type { RequestHandler } from './$types';
import { api, readBody } from '#lib/server/http.js';
import { requireUser } from '#lib/server/auth.js';
import { linkGoogle, unlinkGoogle } from '#lib/server/google-auth.js';
import { checkAuthLimit } from '#lib/server/auth-limits.js';

export const POST: RequestHandler = (event) =>
	api(event, async () => {
		const user = requireUser(event);
		const body = await readBody(event);
		await checkAuthLimit('link-google', user.id, 10, 60 * 60 * 1000);
		await linkGoogle(user.id, body.credential);
		return { ok: true };
	});

export const DELETE: RequestHandler = (event) =>
	api(event, async () => {
		const user = requireUser(event);
		await unlinkGoogle(user.id);
		return { ok: true };
	});
