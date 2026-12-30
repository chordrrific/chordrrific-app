import type { PresentationView } from '../core/presentation.js';

export interface PresentationViewerEnvelope {
	songId: string;
	view: PresentationView;
}

export interface PresentationControllerApi {
	activate(
		tabId: string,
		viewer: PresentationViewerEnvelope | null
	): Promise<{ controlEpoch: number }>;
	release(tabId: string, epoch: number): Promise<void>;
	showViewer(tabId: string, epoch: number, viewer: PresentationViewerEnvelope): Promise<void>;
	setView(tabId: string, epoch: number, view: PresentationView): Promise<void>;
	advanceScroll?(tabId: string, epoch: number): Promise<void>;
}

interface PendingWork {
	kind: 'show' | 'view';
	viewer?: PresentationViewerEnvelope;
	view?: PresentationView;
	waiters: Array<{ resolve: () => void; reject: (cause: unknown) => void }>;
}

export function createPresentationController(
	api: PresentationControllerApi,
	tabId: string,
	onError?: (cause: unknown) => void
) {
	let active = false;
	let controlEpoch: number | null = null;
	let viewerOpen = false;
	let pending: PendingWork | null = null;
	let running = false;
	let lastViewSentAt = 0;

	function clearPending(): void {
		if (pending) {
			for (const waiter of pending.waiters) waiter.resolve();
			pending = null;
		}
	}

	async function drain(): Promise<void> {
		while (active && controlEpoch !== null && pending) {
			if (pending.kind === 'view' && lastViewSentAt > 0) {
				const pause = 100 - (Date.now() - lastViewSentAt);
				if (pause > 0) {
					await new Promise<void>((resolve) => setTimeout(resolve, pause));
					continue;
				}
			}
			const work = pending;
			pending = null;
			try {
				if (work.kind === 'show' && work.viewer) {
					await api.showViewer(tabId, controlEpoch, work.viewer);
				} else if (work.kind === 'view' && work.view) {
					await api.setView(tabId, controlEpoch, work.view);
					lastViewSentAt = Date.now();
				}
				for (const waiter of work.waiters) waiter.resolve();
			} catch (cause) {
				for (const waiter of work.waiters) waiter.reject(cause);
				onError?.(cause);
			}
		}
		running = false;
		if (active && pending) startDrain();
	}

	function startDrain(): void {
		if (running) return;
		running = true;
		void drain();
	}

	function enqueue(kind: 'show' | 'view', input: PresentationViewerEnvelope | PresentationView) {
		return new Promise<void>((resolve, reject) => {
			const waiters = pending?.waiters ?? [];
			waiters.push({ resolve, reject });
			if (kind === 'show') {
				pending = { kind, viewer: input as PresentationViewerEnvelope, waiters };
			} else if (pending?.kind === 'show' && pending.viewer) {
				pending.viewer = { ...pending.viewer, view: input as PresentationView };
			} else {
				pending = { kind, view: input as PresentationView, waiters };
			}
			startDrain();
		});
	}

	return {
		isActive: () => active,
		controlEpoch: () => controlEpoch,
		async activate(viewer: PresentationViewerEnvelope | null): Promise<void> {
			const result = await api.activate(tabId, viewer);
			controlEpoch = result.controlEpoch;
			active = true;
			viewerOpen = viewer !== null;
		},
		async deactivate(): Promise<void> {
			if (!active || controlEpoch === null) return;
			const previousEpoch = controlEpoch;
			active = false;
			controlEpoch = null;
			clearPending();
			await api.release(tabId, previousEpoch);
		},
		viewerClosed(): void {
			viewerOpen = false;
			if (pending?.kind === 'view') clearPending();
		},
		viewerOpened(viewer: PresentationViewerEnvelope): Promise<void> {
			viewerOpen = true;
			if (!active) return Promise.resolve();
			return enqueue('show', viewer);
		},
		viewerChanged(view: PresentationView): Promise<void> {
			if (!active || !viewerOpen) return Promise.resolve();
			return enqueue('view', view);
		},
		async advanceScroll(): Promise<void> {
			if (!active || controlEpoch === null) return;
			if (!api.advanceScroll) throw new Error('Presentation advance unavailable');
			await api.advanceScroll(tabId, controlEpoch);
		},
		acceptControlOwner(ownerTabId: string | null, epoch: number): void {
			if (ownerTabId === tabId) {
				active = true;
				controlEpoch = epoch;
			} else {
				active = false;
				controlEpoch = null;
				clearPending();
			}
		}
	};
}
