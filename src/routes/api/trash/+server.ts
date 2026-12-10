import type { RequestHandler } from './$types';
import { requireUser } from '#lib/server/auth.js';
import { api, readBody } from '#lib/server/http.js';
import { emptyTrash, listTrash, permanentlyDeleteTrash, restoreTrash } from '#lib/server/trash.js';

export const GET: RequestHandler = (event) =>
	api(event, async () => listTrash(requireUser(event).id));
export const POST: RequestHandler = (event) =>
	api(event, async () => {
		await restoreTrash(requireUser(event), (await readBody(event)).items);
		return { ok: true };
	});
export const DELETE: RequestHandler = (event) =>
	api(event, async () => {
		const userId = requireUser(event).id;
		const body = await readBody(event);
		if (body.items === undefined) await emptyTrash(userId);
		else await permanentlyDeleteTrash(userId, body.items);
		return { ok: true };
	});
