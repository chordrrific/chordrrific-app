import type { RequestHandler } from './$types';
import { requireUser } from '#lib/server/auth.js';
import { api, readBody } from '#lib/server/http.js';
import { updateOwnPreferences } from '#lib/server/user-preferences.js';

export const PATCH: RequestHandler = (event) =>
	api(event, async () => updateOwnPreferences(requireUser(event).id, await readBody(event)));
