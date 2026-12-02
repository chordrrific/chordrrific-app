import type { PageServerLoad } from './$types';
import { mailAvailable } from '#lib/server/auth-mail.js';
import { registrationIsOpen } from '#lib/server/registration-settings.js';

export const load: PageServerLoad = async () => ({
	registrationOpen: await registrationIsOpen(),
	emailAvailable: mailAvailable(),
	googleClientId: process.env.GOOGLE_CLIENT_ID ?? ''
});
