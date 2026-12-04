import type { LayoutServerLoad } from './$types';
import { passwordPolicy } from '#lib/server/password-policy.js';

export const load: LayoutServerLoad = async ({ locals }) => ({
	user: locals.user,
	passwordPolicy: await passwordPolicy()
});
