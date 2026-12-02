import type { PageServerLoad } from './$types';
import { mailAvailable } from '#lib/server/auth-mail.js';

export const load: PageServerLoad = () => ({
	googleClientId: process.env.GOOGLE_CLIENT_ID ?? '',
	emailAvailable: mailAvailable()
});
