import type { RequestHandler } from './$types';
import { ValidationError } from '#lib/core/validation.js';
import { requireUser } from '#lib/server/auth.js';
import { api, readBody } from '#lib/server/http.js';
import { acknowledgePresentation } from '#lib/server/presentations.js';

export const POST: RequestHandler = (event) =>
	api(event, async () => {
		const body = await readBody(event);
		if (typeof body.displayId !== 'string' || typeof body.revision !== 'number') {
			throw new ValidationError('Displayed revision is required');
		}
		return acknowledgePresentation(
			requireUser(event).id,
			event.params.id,
			body.displayId,
			body.revision
		);
	});
