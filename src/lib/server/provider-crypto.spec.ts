import { afterEach, describe, expect, it } from 'vitest';
import { decryptProviderToken, encryptProviderToken } from './provider-crypto.js';

const previous = process.env.PROVIDER_ENCRYPTION_KEY;
afterEach(() => {
	if (previous === undefined) delete process.env.PROVIDER_ENCRYPTION_KEY;
	else process.env.PROVIDER_ENCRYPTION_KEY = previous;
});

describe('provider token encryption', () => {
	it('encrypts with a random nonce and authenticates the ciphertext', () => {
		process.env.PROVIDER_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString('base64');
		const first = encryptProviderToken('secret-token');
		const second = encryptProviderToken('secret-token');
		expect(first).not.toBe(second);
		expect(first).not.toContain('secret-token');
		expect(decryptProviderToken(first)).toBe('secret-token');
		const parts = first.split(':');
		parts[3] = Buffer.from('forged').toString('base64url');
		expect(() => decryptProviderToken(parts.join(':'))).toThrow();
	});

	it('requires a persistent correctly sized key', () => {
		delete process.env.PROVIDER_ENCRYPTION_KEY;
		expect(() => encryptProviderToken('token')).toThrow('PROVIDER_ENCRYPTION_KEY');
		process.env.PROVIDER_ENCRYPTION_KEY = Buffer.alloc(16).toString('base64');
		expect(() => encryptProviderToken('token')).toThrow('PROVIDER_ENCRYPTION_KEY');
	});
});
