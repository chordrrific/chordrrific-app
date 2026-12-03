import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { registrationStatus } from '#lib/server/registration-settings.js';

export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.user?.isAdmin) error(403, 'Administrator required');
	return { registration: await registrationStatus() };
};
