import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { requireUser } from '#lib/server/auth.js';
import { db } from '#lib/server/db.js';
import { api, readBody } from '#lib/server/http.js';

export const PATCH: RequestHandler = (event) =>
	api(event, async () => {
		const user = requireUser(event);
		const { locale } = await readBody(event);
		if (locale !== 'es' && locale !== 'en') error(400, 'Unsupported locale');
		await db.user.update({ where: { id: user.id }, data: { preferredLocale: locale } });
		return { ok: true };
	});
