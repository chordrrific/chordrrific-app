import { error } from '@sveltejs/kit';
import type { Handle } from '@sveltejs/kit/hooks';
import { readSession } from '#lib/server/auth.js';
import { shouldRedirectNotFoundPage } from '#lib/server/not-found-page.js';
import {
	pruneAllExpiredTrash,
	pruneExpiredTemporaryTrash,
	pruneExpiredTrash
} from '#lib/server/trash.js';

const lastTrashPrune = new Map<string, number>();
const trashTimerState = globalThis as typeof globalThis & {
	chordrrificTrashTimer?: ReturnType<typeof setInterval>;
	chordrrificTemporaryTrashTimer?: ReturnType<typeof setInterval>;
};
if (!trashTimerState.chordrrificTrashTimer) {
	trashTimerState.chordrrificTrashTimer = setInterval(
		() => {
			void pruneAllExpiredTrash().catch((cause: unknown) =>
				console.error('Trash cleanup failed', cause)
			);
		},
		60 * 60 * 1000
	);
	trashTimerState.chordrrificTrashTimer.unref();
}
if (!trashTimerState.chordrrificTemporaryTrashTimer) {
	trashTimerState.chordrrificTemporaryTrashTimer = setInterval(() => {
		void pruneExpiredTemporaryTrash().catch((cause: unknown) =>
			console.error('Temporary trash cleanup failed', cause)
		);
	}, 30_000);
	trashTimerState.chordrrificTemporaryTrashTimer.unref();
}

export const handle: Handle = async ({ event, resolve }) => {
	if (!['GET', 'HEAD', 'OPTIONS'].includes(event.request.method)) {
		const origin = event.request.headers.get('origin');
		const site = event.request.headers.get('sec-fetch-site');
		if ((origin && origin !== event.url.origin) || site === 'cross-site') {
			error(403, 'Cross-origin write denied');
		}
	}
	event.locals.user = await readSession(event);
	if (event.locals.user) {
		const userId = event.locals.user.id;
		const now = Date.now();
		if (now - (lastTrashPrune.get(userId) ?? 0) >= 60 * 60 * 1000) {
			await pruneExpiredTrash(userId);
			lastTrashPrune.set(userId, now);
		}
	}
	const response = await resolve(event);
	if (
		shouldRedirectNotFoundPage({
			status: response.status,
			method: event.request.method,
			pathname: event.url.pathname,
			accept: event.request.headers.get('accept'),
			isDataRequest: event.isDataRequest
		})
	) {
		return new Response(null, { status: 302, headers: { location: '/app' } });
	}
	return response;
};
