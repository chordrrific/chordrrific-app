import type { RequestHandler } from './$types';
import { api, readBody } from '#lib/server/http.js';
import { authenticate } from '#lib/server/users.js';
import { startSession } from '#lib/server/auth.js';
import { checkAuthLimit } from '#lib/server/auth-limits.js';
import { mailLanguage } from '#lib/server/auth-mail.js';
import { db } from '#lib/server/db.js';

export const POST: RequestHandler = (event) =>
	api(event, async () => {
		const body = await readBody(event);
		const emailKey = typeof body.email === 'string' ? body.email.toLowerCase().slice(0, 254) : '';
		await checkAuthLimit('login', `${event.getClientAddress()}:${emailKey}`, 15, 15 * 60 * 1000);
		const user = await authenticate(body.email, body.password);
		const language = mailLanguage(body.locale, event.request.headers.get('accept-language'));
		if (user.preferredLocale !== language) {
			await db.user.update({ where: { id: user.id }, data: { preferredLocale: language } });
		}
		await startSession(event, user.id);
		return { id: user.id, email: user.email, isAdmin: user.isAdmin };
	});
