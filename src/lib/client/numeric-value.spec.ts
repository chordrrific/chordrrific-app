import { describe, expect, it } from 'vitest';
import {
	numericScrubMovement,
	numericScrubPosition,
	numericScrubRate,
	stepNumericValue
} from './numeric-value.js';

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
	it('accepts horizontal and vertical movement within one drag without locking an axis', () => {
		expect(numericScrubMovement(40, -2, 'horizontal', true)).toBe(40);
		expect(numericScrubMovement(2, -30, 'horizontal', true)).toBe(30);
		expect(numericScrubMovement(-35, 1, 'horizontal', true)).toBe(-35);
		expect(numericScrubMovement(2, 30, 'horizontal', true)).toBe(-30);
		expect(numericScrubMovement(40, -2, 'vertical', true)).toBe(40);
		expect(numericScrubMovement(2, -30, 'vertical', true)).toBe(30);
		expect(numericScrubMovement(2, -30, 'horizontal', false)).toBe(2);
		expect(numericScrubMovement(40, -2, 'vertical', false)).toBe(2);
		expect(numericScrubMovement(20, -20, 'vertical', true)).toBe(20);
		expect(
			numericScrubPosition(20, 100, 'horizontal') - numericScrubPosition(0, 100, 'horizontal')
		).toBe(20);
		expect(
			numericScrubPosition(100, 80, 'vertical') - numericScrubPosition(100, 100, 'vertical')
		).toBe(20);
	});
});
