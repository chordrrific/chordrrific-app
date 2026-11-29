import type { RequestHandler } from './$types';
import { requireUser } from '#lib/server/auth.js';
import { api, readBody } from '#lib/server/http.js';
import { importPreparedSongs } from '#lib/server/song-import.js';

export const POST: RequestHandler = (event) =>
	api(event, async () => importPreparedSongs(requireUser(event).id, await readBody(event)), 201);
