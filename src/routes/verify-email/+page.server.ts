import type { PageServerLoad } from './$types';

export const load: PageServerLoad = () => ({ googleClientId: process.env.GOOGLE_CLIENT_ID ?? '' });
