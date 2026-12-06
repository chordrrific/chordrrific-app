import { describe, expect, it } from 'vitest';
import { transposeDisplayText } from './transpose-presentation.js';

describe('transpose presentation', () => {
	it('expands key, signed offset, direction conditions and the contextual value', () => {
		const template = '%{transpose_up|Sube|Baja} %{} tonos (%{key})';
		expect(transposeDisplayText(template, 'D', 2)).toBe('Sube 2 tonos (D)');
		expect(transposeDisplayText(template, 'Bb', -2)).toBe('Baja -2 tonos (Bb)');
		expect(
			transposeDisplayText('%{transpose_down|Baja %{transpose_abs}|Sube %{transpose_abs}}', 'C', -3)
		).toBe('Baja 3');
		expect(transposeDisplayText('%{transpose_up|%{}|%{transpose_down|%{}}}', 'C', -2)).toBe('true');
	});
});
