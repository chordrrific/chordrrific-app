import { ValidationError } from './validation.js';

export interface PasswordPolicy {
	minLength: number;
}

export const defaultPasswordPolicy: PasswordPolicy = { minLength: 15 };
export const passwordMinLengthRange = { min: 8, max: 64 } as const;
export const passwordMaxLength = 256;

const commonPasswords = new Set([
	'123456789012345',
	'abcdefghijklmnop',
	'admin123456789',
	'chordrrific',
	'contrasena',
	'contraseña',
	'correcthorsebatterystaple',
	'iloveyou',
	'letmein',
	'password',
	'password123',
	'password123456',
	'password123456!',
	'qwerty',
	'qwertyuiop',
	'qwertyuiopasdfg',
	'welcome',
	'welcome123'
]);

function normalizedForComparison(value: string): string {
	return value.normalize('NFKC').toLocaleLowerCase();
}

function predictablePassword(value: string, email?: string): boolean {
	const normalized = normalizedForComparison(value);
	if (commonPasswords.has(normalized)) return true;
	if (
		/^(?:password|contrase(?:n|ñ)a|chordrrific|admin|welcome|qwerty|123456)(?:[0-9!?.@#]+)?$/.test(
			normalized
		)
	)
		return true;
	if ([...normalized].every((character) => character === normalized[0])) return true;
	if (email) {
		const local = normalizedForComparison(email.split('@')[0]);
		if (
			local.length >= 4 &&
			(normalized === local ||
				(normalized.startsWith(local) && /^[0-9!?.@#]+$/.test(normalized.slice(local.length))))
		)
			return true;
		if (normalized === normalizedForComparison(email)) return true;
	}
	return false;
}

export function cleanPasswordForPolicy(
	value: unknown,
	policy: PasswordPolicy,
	email?: string
): string {
	if (typeof value !== 'string') throw new ValidationError('Password is too short');
	const password = value.normalize('NFC');
	const length = [...password].length;
	if (length < policy.minLength) throw new ValidationError('Password is too short');
	if (length > passwordMaxLength) throw new ValidationError('Password is too long');
	if (predictablePassword(password, email))
		throw new ValidationError('Password is too common or predictable');
	return password;
}

export function cleanPasswordMinLength(value: unknown): number {
	if (
		typeof value !== 'number' ||
		!Number.isSafeInteger(value) ||
		value < passwordMinLengthRange.min ||
		value > passwordMinLengthRange.max
	) {
		throw new ValidationError('Password minimum length must be between 8 and 64');
	}
	return value;
}
