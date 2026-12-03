import type { RequestHandler } from './$types';
import { api, readBody } from '#lib/server/http.js';
import { signInWithGoogle } from '#lib/server/google-auth.js';
import { startSession } from '#lib/server/auth.js';
import { mailLanguage } from '#lib/server/auth-mail.js';

export const POST: RequestHandler = (event) =>
	api(event, async () => {
		const body = await readBody(event);
		const result = await signInWithGoogle(
			body.credential,
			event.url.origin,
			mailLanguage(body.locale, event.request.headers.get('accept-language')),
			event.getClientAddress()
		);
		if (result.status === 'signedIn') await startSession(event, result.userId);
		return { status: result.status };
	});
