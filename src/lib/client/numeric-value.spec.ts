import { describe, expect, it } from 'vitest';
import { numericScrubRate, stepNumericValue } from './numeric-value.js';

describe('numeric value control', () => {
	it('starts from null, stays within bounds, and steps through negative values', () => {
		expect(stepNumericValue(null, 1, 2, 99)).toBe(2);
		expect(stepNumericValue(null, -1, 2, 99)).toBeNull();
		expect(stepNumericValue(2, -1, 2, 99)).toBe(2);
		expect(stepNumericValue(99, 1, 2, 99)).toBe(99);
		expect(stepNumericValue(null, -1, -12, 12)).toBe(-1);
		expect(stepNumericValue(null, 1, -12, 12)).toBe(1);
		expect(stepNumericValue(-12, -1, -12, 12)).toBe(-12);
		expect(stepNumericValue(0.1, 1, 0, 1, 0.1)).toBe(0.2);
	});
	it('holds still near the center and accelerates as the pointer moves away', () => {
		expect(numericScrubRate(10)).toBe(0);
		expect(numericScrubRate(30)).toBeGreaterThan(0);
		expect(numericScrubRate(90)).toBeGreaterThan(numericScrubRate(30));
		expect(numericScrubRate(-90)).toBe(-numericScrubRate(90));
		expect(numericScrubRate(1000)).toBe(24);
	});
});
