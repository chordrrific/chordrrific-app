import type { RequestHandler } from './$types';
import { requireUser } from '#lib/server/auth.js';
import { api } from '#lib/server/http.js';
import { ValidationError } from '#lib/core/validation.js';
import { convertProviderFile } from '#lib/server/providers.js';

export const POST: RequestHandler = (event) =>
	api(event, async () => {
		requireUser(event);
		const form = await event.request.formData();
		const entries = [...form.entries()];
		if (entries.length !== 1 || entries[0][0] !== 'file' || !(entries[0][1] instanceof File))
			throw new ValidationError('Expected one file field');
		return { content: await convertProviderFile(event.params.id, entries[0][1]) };
	});
