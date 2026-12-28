import type { RequestHandler } from './$types';
import { parsePresentationView } from '#lib/core/presentation.js';
import { ValidationError } from '#lib/core/validation.js';
import { requireUser } from '#lib/server/auth.js';
import { api, readBody } from '#lib/server/http.js';
import {
	activatePresentationControl,
	releasePresentationControl
} from '#lib/server/presentations.js';

export const POST: RequestHandler = (event) =>
	api(event, async () => {
		const body = await readBody(event);
		if (typeof body.tabId !== 'string') throw new ValidationError('Controller is required');
		const viewer = body.viewer;
		if (viewer !== null && viewer !== undefined) {
			if (typeof viewer !== 'object' || Array.isArray(viewer)) {
				throw new ValidationError('Viewer is invalid');
			}
			const record = viewer as Record<string, unknown>;
			if (typeof record.songId !== 'string') throw new ValidationError('Song is required');
			return activatePresentationControl(requireUser(event).id, event.params.id, body.tabId, {
				songId: record.songId,
				view: parsePresentationView(record.view)
			});
		}
		return activatePresentationControl(requireUser(event).id, event.params.id, body.tabId, null);
	});

export const DELETE: RequestHandler = (event) =>
	api(event, async () => {
		const body = await readBody(event);
		if (typeof body.tabId !== 'string' || typeof body.epoch !== 'number') {
			throw new ValidationError('Control generation is required');
		}
		return releasePresentationControl(
			requireUser(event).id,
			event.params.id,
			body.tabId,
			body.epoch
		);
	});
