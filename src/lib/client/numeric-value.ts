export function stepNumericValue(
	value: number | null,
	direction: -1 | 1,
	min: number,
	max: number,
	step = 1
): number | null {
	if (value === null) {
		if (min > 0) return direction > 0 ? min : null;
		if (max < 0) return direction < 0 ? max : null;
		return Math.max(min, Math.min(max, direction * step));
	}
	const next = Math.round((value + direction * step) * 1e8) / 1e8;
	return Math.max(min, Math.min(max, next));
}

export function numericScrubRate(distance: number): number {
	const beyondCenter = Math.abs(distance) - 14;
	if (beyondCenter <= 0) return 0;
	return Math.sign(distance) * Math.min(24, 1.2 + Math.pow(beyondCenter / 30, 1.4));
}

export type NumericScrubAxis = 'horizontal' | 'vertical';

export function numericScrubPosition(x: number, y: number, axis: NumericScrubAxis): number {
	return axis === 'vertical' ? -y : x;
}

export function numericScrubMovement(
	deltaX: number,
	deltaY: number,
	primary: NumericScrubAxis,
	allowPerpendicular: boolean
): number {
	const primaryMovement = primary === 'vertical' ? -deltaY : deltaX;
	const perpendicularMovement = primary === 'vertical' ? deltaX : -deltaY;
	return allowPerpendicular && Math.abs(perpendicularMovement) > Math.abs(primaryMovement)
		? perpendicularMovement
		: primaryMovement;
}
