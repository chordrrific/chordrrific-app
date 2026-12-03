import type { RequestHandler } from './$types';
import { api, readBody } from '#lib/server/http.js';
import { confirmEmail } from '#lib/server/self-registration.js';
import { checkAuthLimit } from '#lib/server/auth-limits.js';
import { startSession } from '#lib/server/auth.js';

export const POST: RequestHandler = (event) =>
	api(event, async () => {
		const body = await readBody(event);
		await checkAuthLimit('confirm-email', event.getClientAddress(), 30, 60 * 60 * 1000);
		const userId = await confirmEmail(body.token, event.url.origin, body.password, body.credential);
		await startSession(event, userId);
		return { ok: true, signedIn: true };
	});
