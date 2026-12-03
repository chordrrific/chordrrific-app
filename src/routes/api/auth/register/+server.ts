import type { RequestHandler } from './$types';
import { api, readBody } from '#lib/server/http.js';
import { registerWithEmail } from '#lib/server/self-registration.js';
import { mailLanguage } from '#lib/server/auth-mail.js';

export const POST: RequestHandler = (event) =>
	api(
		event,
		async () => {
			const body = await readBody(event);
			await registerWithEmail(
				body.email,
				body.password,
				event.url.origin,
				mailLanguage(body.locale, event.request.headers.get('accept-language')),
				event.getClientAddress()
			);
			return { ok: true };
		},
		202
	);
