import type { RequestHandler } from './$types';
import { requireUser } from '#lib/server/auth.js';
import { api, readBody } from '#lib/server/http.js';
import { deleteTemplate, updateTemplate } from '#lib/server/song-templates.js';

export const PATCH: RequestHandler = (event) =>
	api(event, async () =>
		updateTemplate(requireUser(event), event.params.id, await readBody(event))
	);

export const DELETE: RequestHandler = (event) =>
	api(event, async () => {
		const trashId = await deleteTemplate(requireUser(event), event.params.id);
		return { ok: true, trashId };
	});
