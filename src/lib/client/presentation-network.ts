import { request } from './api.js';
import type { PresentationControllerApi } from './presentation-controller.js';
import type { PresentationView } from '../core/presentation.js';
import type { UserPreferences } from '../core/user-preferences.js';

export interface PresentationSnapshot {
	id: string;
	songId: string | null;
	view: PresentationView;
	visualPreferences?: UserPreferences;
	revision: number;
	appliedRevision: number;
	displayTabId: string | null;
	displayConnected: boolean;
	controllerTabId: string | null;
	controlEpoch: number;
	expiresAt: string;
}

export const presentationControllerTabStorageKey = 'chordrrific-presentation-controller-tab';
const currentTabs = new Map<'controller' | 'display', string>();

export function presentationTabId(kind: 'controller' | 'display'): string {
	const current = currentTabs.get(kind);
	if (current) return current;
	const key =
		kind === 'controller'
			? presentationControllerTabStorageKey
			: 'chordrrific-presentation-display-tab';
	const navigation =
		typeof performance.getEntriesByType === 'function'
			? (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined)
			: undefined;
	const stored = sessionStorage.getItem(key);
	const id = navigation?.type === 'reload' && stored ? stored : crypto.randomUUID();
	sessionStorage.setItem(key, id);
	currentTabs.set(kind, id);
	return id;
}

export function presentationControllerApi(id: string): PresentationControllerApi {
	const root = `/api/presentations/${encodeURIComponent(id)}`;
	return {
		async activate(tabId, viewer) {
			const state = await request<PresentationSnapshot>(`${root}/control`, 'POST', {
				tabId,
				viewer
			});
			return { controlEpoch: state.controlEpoch };
		},
		async release(tabId, epoch) {
			await request(`${root}/control`, 'DELETE', { tabId, epoch });
		},
		async showViewer(tabId, epoch, viewer) {
			await request(`${root}/commands`, 'POST', { type: 'showViewer', tabId, epoch, viewer });
		},
		async setView(tabId, epoch, view) {
			await request(`${root}/commands`, 'POST', { type: 'setView', tabId, epoch, view });
		},
		async advanceScroll(tabId, epoch) {
			await request(`${root}/commands`, 'POST', { type: 'advanceScroll', tabId, epoch });
		}
	};
}

export function watchPresentation(
	id: string,
	onSnapshot: (snapshot: PresentationSnapshot | null) => void,
	onConnectionError: () => void
): () => void {
	const source = new EventSource(`/api/presentations/${encodeURIComponent(id)}/events`);
	let connectionFailed = false;
	source.onmessage = (event) => {
		try {
			connectionFailed = false;
			onSnapshot(JSON.parse(event.data) as PresentationSnapshot);
		} catch {
			onConnectionError();
		}
	};
	source.addEventListener('ended', () => onSnapshot(null));
	source.onerror = () => {
		if (connectionFailed) return;
		connectionFailed = true;
		onConnectionError();
	};
	return () => source.close();
}
