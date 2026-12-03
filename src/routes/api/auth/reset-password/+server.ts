import type { RequestHandler } from './$types';
import { api, readBody } from '#lib/server/http.js';
import { confirmPasswordReset } from '#lib/server/self-registration.js';
import { checkAuthLimit } from '#lib/server/auth-limits.js';
import { startSession } from '#lib/server/auth.js';

export const POST: RequestHandler = (event) =>
	api(event, async () => {
		const body = await readBody(event);
		await checkAuthLimit('confirm-reset', event.getClientAddress(), 20, 60 * 60 * 1000);
		const userId = await confirmPasswordReset(body.token, body.password, body.passwordConfirmation);
		await startSession(event, userId);
		return { ok: true };
	});
