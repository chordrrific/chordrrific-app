import type { RequestHandler } from './$types';
import { parsePresentationView } from '#lib/core/presentation.js';
import { ValidationError } from '#lib/core/validation.js';
import { requireUser } from '#lib/server/auth.js';
import { api, readBody } from '#lib/server/http.js';
import {
	advancePresentationScroll,
	publishPresentationView,
	publishPresentationViewer
} from '#lib/server/presentations.js';

export const POST: RequestHandler = (event) =>
	api(event, async () => {
		const body = await readBody(event);
		if (typeof body.tabId !== 'string' || typeof body.epoch !== 'number') {
			throw new ValidationError('Control generation is required');
		}
		const userId = requireUser(event).id;
		if (body.type === 'advanceScroll') {
			return advancePresentationScroll(userId, event.params.id, body.tabId, body.epoch);
		}
		if (body.type === 'setView') {
			return publishPresentationView(
				userId,
				event.params.id,
				body.tabId,
				body.epoch,
				parsePresentationView(body.view)
			);
		}
		if (body.type === 'showViewer') {
			const viewer = body.viewer;
			if (!viewer || typeof viewer !== 'object' || Array.isArray(viewer)) {
				throw new ValidationError('Viewer is required');
			}
			const record = viewer as Record<string, unknown>;
			if (typeof record.songId !== 'string') throw new ValidationError('Song is required');
			return publishPresentationViewer(userId, event.params.id, body.tabId, body.epoch, {
				songId: record.songId,
				view: parsePresentationView(record.view)
			});
		}
		throw new ValidationError('Presentation command is invalid');
	});
