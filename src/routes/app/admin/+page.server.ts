import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { registrationStatus } from '#lib/server/registration-settings.js';
import { adminContactSettings } from '#lib/server/admin-contact.js';

export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.user?.isAdmin) error(403, 'Administrator required');
	return {
		registration: await registrationStatus(),
		adminContact: await adminContactSettings()
	};
};
