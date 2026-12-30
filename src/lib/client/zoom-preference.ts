import { writable } from 'svelte/store';

export const zoomRange = { min: 50, max: 250, step: 5 } as const;

export function isZoom(value: number): boolean {
	return (
		Number.isInteger(value) &&
		value >= zoomRange.min &&
		value <= zoomRange.max &&
		(value - zoomRange.min) % zoomRange.step === 0
	);
}

export function normalizeZoom(value: number): number {
	return Number.isFinite(value)
		? Math.min(
				zoomRange.max,
				Math.max(zoomRange.min, Math.round(value / zoomRange.step) * zoomRange.step)
			)
		: 100;
}

export function createZoomPreference(storageKey: string) {
	const zoom = writable<number>(100);
	return {
		zoom,
		init(): void {
			const saved = localStorage.getItem(storageKey);
			const value = saved === null ? 100 : Number(saved);
			zoom.set(isZoom(value) ? value : 100);
		},
		set(value: number): void {
			const normalized = normalizeZoom(value);
			zoom.set(normalized);
			localStorage.setItem(storageKey, String(normalized));
		}
	};
}
