import 'dotenv/config';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

export class ProviderConfigurationError extends Error {}

function key(): Buffer {
	const encoded = process.env.PROVIDER_ENCRYPTION_KEY;
	if (!encoded || !/^[A-Za-z0-9+/]{43}=$/.test(encoded)) {
		throw new ProviderConfigurationError(
			'PROVIDER_ENCRYPTION_KEY must be a persistent base64-encoded 32-byte key'
		);
	}
	const decoded = Buffer.from(encoded, 'base64');
	if (decoded.length !== 32)
		throw new ProviderConfigurationError('Invalid PROVIDER_ENCRYPTION_KEY');
	return decoded;
}

export function encryptProviderToken(token: string): string {
	const iv = randomBytes(12);
	const cipher = createCipheriv('aes-256-gcm', key(), iv);
	const encrypted = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()]);
	return `v1:${iv.toString('base64url')}:${cipher.getAuthTag().toString('base64url')}:${encrypted.toString('base64url')}`;
}

export function decryptProviderToken(value: string): string {
	const [version, iv, tag, encrypted, extra] = value.split(':');
	if (version !== 'v1' || !iv || !tag || !encrypted || extra)
		throw new Error('Invalid provider token ciphertext');
	const decipher = createDecipheriv('aes-256-gcm', key(), Buffer.from(iv, 'base64url'));
	decipher.setAuthTag(Buffer.from(tag, 'base64url'));
	try {
		return Buffer.concat([
			decipher.update(Buffer.from(encrypted, 'base64url')),
			decipher.final()
		]).toString('utf8');
	} catch {
		throw new ProviderConfigurationError(
			'Unable to decrypt provider token; check PROVIDER_ENCRYPTION_KEY'
		);
	}
}
