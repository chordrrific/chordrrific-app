import type { RequestHandler } from './$types';
import { readSession, requireUser } from '#lib/server/auth.js';
import { subscribePresentation } from '#lib/server/presentation-events.js';
import { getPresentation, type PresentationSnapshot } from '#lib/server/presentations.js';

const encoder = new TextEncoder();

export const GET: RequestHandler = async (event) => {
	const ownerId = requireUser(event).id;
	const initial = await getPresentation(ownerId, event.params.id);
	let close = (): void => {};
	const body = new ReadableStream<Uint8Array>({
		start(controller) {
			let closed = false;
			let timer: ReturnType<typeof setInterval> | null = null;
			let unsubscribe = (): void => {};
			const send = (snapshot: PresentationSnapshot | null): void => {
				if (closed) return;
				if (snapshot === null) {
					controller.enqueue(encoder.encode('event: ended\ndata: {}\n\n'));
					close();
					return;
				}
				controller.enqueue(encoder.encode(`data: ${JSON.stringify(snapshot)}\n\n`));
			};
			close = () => {
				if (closed) return;
				closed = true;
				if (timer) clearInterval(timer);
				unsubscribe();
				controller.close();
			};
			unsubscribe = subscribePresentation(event.params.id, send);
			send(initial);
			timer = setInterval(() => {
				void (async () => {
					try {
						const user = await readSession(event);
						if (!user || user.id !== ownerId) {
							close();
							return;
						}
						await getPresentation(ownerId, event.params.id);
						if (!closed) controller.enqueue(encoder.encode(': heartbeat\n\n'));
					} catch {
						close();
					}
				})();
			}, 15_000);
			event.request.signal.addEventListener('abort', close, { once: true });
		},
		cancel() {
			close();
		}
	});
	return new Response(body, {
		headers: {
			'Content-Type': 'text/event-stream; charset=utf-8',
			'Cache-Control': 'no-cache, no-transform',
			Connection: 'keep-alive'
		}
	});
};
