import type { PageServerLoad } from './$types';
import { mailAvailable } from '#lib/server/auth-mail.js';

export const load: PageServerLoad = () => ({ emailAvailable: mailAvailable() });
