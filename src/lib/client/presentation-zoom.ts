import { isZoom, normalizeZoom } from './zoom-preference.js';

function storageKey(presentationId: string): string {
	return `chordrrific-presentation-zoom-${presentationId}`;
}

export function readPresentationZoom(presentationId: string): number | null {
	const stored = sessionStorage.getItem(storageKey(presentationId));
	if (stored === null) return null;
	const value = Number(stored);
	return isZoom(value) ? value : null;
}

export function savePresentationZoom(presentationId: string, value: number): number {
	const normalized = normalizeZoom(value);
	sessionStorage.setItem(storageKey(presentationId), String(normalized));
	return normalized;
}
