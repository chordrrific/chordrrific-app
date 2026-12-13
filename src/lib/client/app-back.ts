type BackHandler = () => boolean;

interface BackRegistration {
	handler: BackHandler;
	priority: number;
	order: number;
}

const registrations = new Set<BackRegistration>();
let nextOrder = 0;

export function registerAppBackHandler(handler: BackHandler, priority = 0): () => void {
	const registration = { handler, priority, order: nextOrder++ };
	registrations.add(registration);
	return () => registrations.delete(registration);
}

export function handleAppBack(): boolean {
	const ordered = [...registrations].sort(
		(left, right) => right.priority - left.priority || right.order - left.order
	);
	for (const registration of ordered) {
		if (registrations.has(registration) && registration.handler()) return true;
	}
	return false;
}

/** Use the same close callback as the dialog's close button and cancel event. */
export function appBackDialog(node: HTMLDialogElement, onClose: () => void) {
	let close = onClose;
	const unregister = registerAppBackHandler(() => {
		if (!node.isConnected || !node.open) return false;
		close();
		return true;
	}, 100);
	return {
		update(next: () => void) {
			close = next;
		},
		destroy: unregister
	};
}
