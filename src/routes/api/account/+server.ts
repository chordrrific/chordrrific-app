import type { RequestHandler } from './$types';
import { requireUser } from '#lib/server/auth.js';
import { api } from '#lib/server/http.js';
import { deleteOwnAccount } from '#lib/server/users.js';

export const DELETE: RequestHandler = (event) =>
	api(event, async () => {
		const user = requireUser(event);
		return deleteOwnAccount(user.id, event.url.origin);
	});
