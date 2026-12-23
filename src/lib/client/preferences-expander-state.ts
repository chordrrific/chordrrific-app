interface ExpanderPreference {
	userId: string | undefined;
	id: string;
}

function storageKey({ userId, id }: ExpanderPreference): string {
	return `chordrrific-preferences-expander:${userId}:${id}`;
}

export function rememberPreferencesExpander(
	node: HTMLDetailsElement,
	preference: ExpanderPreference
) {
	let current = preference;

	function restore(): void {
		if (!current.userId) return;
		try {
			const saved = localStorage.getItem(storageKey(current));
			if (saved === 'true' || saved === 'false') node.open = saved === 'true';
		} catch {
			// The current default remains usable when browser storage is unavailable.
		}
	}

	function remember(open: boolean): void {
		if (!current.userId) return;
		try {
			localStorage.setItem(storageKey(current), String(open));
		} catch {
			// The expander still responds to the current interaction.
		}
	}
	const onToggle = () => remember(node.open);
	function onClick(event: MouseEvent): void {
		if (!(event.target instanceof Element)) return;
		if (event.target.closest('summary')?.parentElement !== node) return;
		remember(!node.open);
	}

	restore();
	node.addEventListener('click', onClick, true);
	node.addEventListener('toggle', onToggle);
	return {
		update(next: ExpanderPreference): void {
			if (next.userId === current.userId && next.id === current.id) return;
			current = next;
			restore();
		},
		destroy(): void {
			node.removeEventListener('click', onClick, true);
			node.removeEventListener('toggle', onToggle);
		}
	};
}
