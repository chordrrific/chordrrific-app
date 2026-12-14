let opener: (() => void) | null = null;

export function registerTutorialOpener(open: () => void): () => void {
	opener = open;
	return () => {
		if (opener === open) opener = null;
	};
}

export function openTutorial(): void {
	opener?.();
}
