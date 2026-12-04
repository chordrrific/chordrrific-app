import { cleanEmail, ValidationError } from '#lib/core/validation.js';
import { db } from './db.js';

function contactEmail(value: string): string {
	if (/[<>,;"\\]/.test(value)) throw new ValidationError('Invalid email address');
	return cleanEmail(value);
}

export function smtpContactEmail(): string | null {
	const from = process.env.SMTP_FROM?.trim();
	if (!from) return null;
	const address = /<([^<>]+)>$/.exec(from)?.[1] ?? from;
	try {
		return contactEmail(address);
	} catch {
		return null;
	}
}

export async function adminContactSettings(): Promise<{
	overrideEmail: string | null;
	effectiveEmail: string | null;
}> {
	const settings = await db.siteSettings.findUnique({
		where: { id: 1 },
		select: { adminContactEmail: true }
	});
	const overrideEmail = settings?.adminContactEmail ?? null;
	return { overrideEmail, effectiveEmail: overrideEmail ?? smtpContactEmail() };
}

export async function setAdminContactEmail(value: unknown) {
	if (typeof value !== 'string') throw new ValidationError('Contact email must be a string');
	const overrideEmail = value.trim() ? contactEmail(value) : null;
	await db.siteSettings.upsert({
		where: { id: 1 },
		create: { id: 1, adminContactEmail: overrideEmail },
		update: { adminContactEmail: overrideEmail }
	});
	return adminContactSettings();
}

export async function requireAdminContactEmail(): Promise<string> {
	const { effectiveEmail } = await adminContactSettings();
	if (!effectiveEmail) throw new Error('Administrator contact email is not configured');
	return effectiveEmail;
}
