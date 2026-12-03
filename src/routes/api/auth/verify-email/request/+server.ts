import type { RequestHandler } from './$types';
import { requireUser } from '#lib/server/auth.js';
import { api, readBody } from '#lib/server/http.js';
import { requestOwnEmailVerification } from '#lib/server/self-registration.js';
import { mailLanguage } from '#lib/server/auth-mail.js';

export const POST: RequestHandler = (event) =>
	api(
		event,
		async () => {
			const user = requireUser(event);
			const body = await readBody(event);
			await requestOwnEmailVerification(
				user.id,
				event.url.origin,
				mailLanguage(body.locale, event.request.headers.get('accept-language'))
			);
			return { ok: true };
		},
		202
	);
