import type { PresentationSnapshot } from './presentations.js';

type Listener = (snapshot: PresentationSnapshot | null) => void;
const listeners = new Map<string, Set<Listener>>();

export function subscribePresentation(id: string, listener: Listener): () => void {
	const group = listeners.get(id) ?? new Set<Listener>();
	group.add(listener);
	listeners.set(id, group);
	return () => {
		group.delete(listener);
		if (group.size === 0) listeners.delete(id);
	};
}

export function broadcastPresentation(id: string, snapshot: PresentationSnapshot | null): void {
	for (const listener of listeners.get(id) ?? []) listener(snapshot);
}
