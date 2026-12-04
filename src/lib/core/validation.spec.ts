import { describe, expect, it } from 'vitest';
import { cleanEmail, cleanText } from './validation';

describe('input validation', () => {
	it('normalizes email', () => {
		expect(cleanEmail('  Person@Example.COM ')).toBe('person@example.com');
	});
	it('rejects empty titles', () => {
		expect(() => cleanText('  ', 'Title', 160)).toThrow();
	});
});
