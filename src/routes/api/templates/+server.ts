import type { RequestHandler } from './$types';
import { requireUser } from '#lib/server/auth.js';
import { api, readBody } from '#lib/server/http.js';
import { ValidationError } from '#lib/core/validation.js';
import { createTemplate, listTemplates } from '#lib/server/song-templates.js';

export const GET: RequestHandler = (event) =>
	api(event, async () => listTemplates(requireUser(event).id));

export const POST: RequestHandler = (event) =>
	api(
		event,
		async () => {
			const user = requireUser(event);
			const input = await readBody(event);
			const scope = input.scope;
			if (scope !== 'global' && scope !== 'user') {
				throw new ValidationError('Invalid template scope');
			}
			return createTemplate(user, scope, input);
		},
		201
	);
