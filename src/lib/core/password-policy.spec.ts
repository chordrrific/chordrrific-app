import { describe, expect, it } from 'vitest';
import {
	cleanPasswordForPolicy,
	cleanPasswordMinLength,
	defaultPasswordPolicy
} from './password-policy.js';

describe('password policy', () => {
	it('uses a 15-character default, counts Unicode code points, and preserves spaces', () => {
		expect(defaultPasswordPolicy.minLength).toBe(15);
		expect(cleanPasswordForPolicy('  una frase larga  ', defaultPasswordPolicy)).toBe(
			'  una frase larga  '
		);
		expect(() => cleanPasswordForPolicy('🔑'.repeat(14), defaultPasswordPolicy)).toThrow(
			'Password is too short'
		);
		expect(cleanPasswordForPolicy('🔑'.repeat(15), defaultPasswordPolicy)).toBe('🔑'.repeat(15));
		expect(cleanPasswordForPolicy('Cafe\u0301 de la mañana', defaultPasswordPolicy)).toBe(
			'Café de la mañana'
		);
	});

	it('rejects common, repeated, and account-specific passwords without composition rules', () => {
		const relaxed = { minLength: 8 };
		expect(() => cleanPasswordForPolicy('password123', relaxed)).toThrow('common or predictable');
		expect(() => cleanPasswordForPolicy('aaaaaaaaaaaaaaa', relaxed)).toThrow(
			'common or predictable'
		);
		expect(() =>
			cleanPasswordForPolicy('person@example.com', relaxed, 'person@example.com')
		).toThrow('common or predictable');
		expect(() => cleanPasswordForPolicy('person123456789', relaxed, 'person@example.com')).toThrow(
			'common or predictable'
		);
		expect(cleanPasswordForPolicy('my long personal phrase', relaxed)).toBe(
			'my long personal phrase'
		);
	});

	it('allows administrators to choose a minimum of 8 to 64 characters', () => {
		expect(cleanPasswordMinLength(8)).toBe(8);
		expect(cleanPasswordMinLength(64)).toBe(64);
		for (const value of [7, 65, 12.5, '15', null]) {
			expect(() => cleanPasswordMinLength(value)).toThrow();
		}
	});
});
