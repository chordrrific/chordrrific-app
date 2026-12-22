export type EditorMode = 'assistant' | 'text';
export type TutorialEditorMode = EditorMode | 'restore';

export const tutorialEditorModeEvent = 'chordrrific:tutorial-editor-mode';

function storageKey(userId: string): string {
	return `chordrrific-editor-mode:${userId}`;
}

export function readEditorMode(userId: string | undefined): EditorMode {
	if (!userId) return 'assistant';
	try {
		return localStorage.getItem(storageKey(userId)) === 'text' ? 'text' : 'assistant';
	} catch {
		return 'assistant';
	}
}

export function rememberEditorMode(userId: string | undefined, mode: EditorMode): void {
	if (!userId) return;
	try {
		localStorage.setItem(storageKey(userId), mode);
	} catch {
		// The current editor can still use the chosen mode when storage is unavailable.
	}
}

export function requestTutorialEditorMode(mode: TutorialEditorMode): void {
	window.dispatchEvent(new CustomEvent(tutorialEditorModeEvent, { detail: { mode } }));
}
