import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { getPresentation } from '#lib/server/presentations.js';

export const load: PageServerLoad = async ({ locals, params }) => {
	if (!locals.user) redirect(302, '/login');
	const ownerId = locals.user.id;
	const presentation = await getPresentation(ownerId, params.id);
	return { presentation };
};
