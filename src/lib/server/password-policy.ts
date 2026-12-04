import argon2 from 'argon2';
import {
	cleanPasswordForPolicy,
	cleanPasswordMinLength,
	defaultPasswordPolicy,
	type PasswordPolicy
} from '#lib/core/password-policy.js';
import { db } from './db.js';

export async function passwordPolicy(): Promise<PasswordPolicy> {
	const settings = await db.siteSettings.findUnique({
		where: { id: 1 },
		select: { passwordMinLength: true }
	});
	return { minLength: settings?.passwordMinLength ?? defaultPasswordPolicy.minLength };
}

export async function setPasswordMinLength(value: unknown): Promise<PasswordPolicy> {
	const passwordMinLength = cleanPasswordMinLength(value);
	const settings = await db.siteSettings.upsert({
		where: { id: 1 },
		create: { id: 1, passwordMinLength },
		update: { passwordMinLength },
		select: { passwordMinLength: true }
	});
	return { minLength: settings.passwordMinLength };
}

export async function cleanNewPassword(value: unknown, email?: string): Promise<string> {
	return cleanPasswordForPolicy(value, await passwordPolicy(), email);
}

export async function verifyStoredPassword(hash: string, password: string): Promise<boolean> {
	if (await argon2.verify(hash, password)) return true;
	const normalized = password.normalize('NFC');
	return normalized !== password && (await argon2.verify(hash, normalized));
}
