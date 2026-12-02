import type { RequestHandler } from './$types';
import { requireAdmin } from '#lib/server/auth.js';
import { api, readBody } from '#lib/server/http.js';
import {
	registrationStatus,
	resetRegistrationCount,
	setRegistrationLimit,
	setRegistrationOpen
} from '#lib/server/registration-settings.js';

export const GET: RequestHandler = (event) =>
	api(event, async () => {
		requireAdmin(event);
		return registrationStatus();
	});

export const PATCH: RequestHandler = (event) =>
	api(event, async () => {
		requireAdmin(event);
		const body = await readBody(event);
		if ('registrationLimit' in body) return setRegistrationLimit(body.registrationLimit);
		return setRegistrationOpen(body.registrationOpen);
	});

export const POST: RequestHandler = (event) =>
	api(event, async () => {
		requireAdmin(event);
		return resetRegistrationCount();
	});
