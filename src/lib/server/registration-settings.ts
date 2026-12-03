import { error } from '@sveltejs/kit';
import type { Prisma } from './generated/prisma/client';
import { db } from './db';

type RegistrationFields = {
	registrationOpen: boolean;
	registrationLimit: number;
	registrationCount: number;
};

export type RegistrationStatus = {
	registrationOpen: boolean;
	registrationEnabled: boolean;
	registrationLimit: number;
	registrationCount: number;
};

export function registrationAvailable(settings: RegistrationFields | null): boolean {
	return (
		(settings?.registrationOpen ?? true) &&
		(!settings?.registrationLimit || settings.registrationCount < settings.registrationLimit)
	);
}

function statusFrom(settings: RegistrationFields | null): RegistrationStatus {
	return {
		registrationOpen: registrationAvailable(settings),
		registrationEnabled: settings?.registrationOpen ?? true,
		registrationLimit: settings?.registrationLimit ?? 0,
		registrationCount: settings?.registrationCount ?? 0
	};
}

export async function registrationStatus(): Promise<RegistrationStatus> {
	return statusFrom(await db.siteSettings.findUnique({ where: { id: 1 } }));
}

export async function registrationIsOpen(): Promise<boolean> {
	return (await registrationStatus()).registrationOpen;
}

export async function requireRegistrationOpen(tx: Prisma.TransactionClient): Promise<void> {
	if (!registrationAvailable(await tx.siteSettings.findUnique({ where: { id: 1 } }))) {
		error(403, 'Registration is closed');
	}
}

export async function countPublicRegistration(tx: Prisma.TransactionClient): Promise<void> {
	await requireRegistrationOpen(tx);
	await tx.siteSettings.upsert({
		where: { id: 1 },
		create: { id: 1, registrationCount: 1 },
		update: { registrationCount: { increment: 1 } }
	});
}

export async function setRegistrationOpen(value: unknown): Promise<RegistrationStatus> {
	if (typeof value !== 'boolean') error(400, 'registrationOpen must be a boolean');
	return statusFrom(
		await db.siteSettings.upsert({
			where: { id: 1 },
			create: { id: 1, registrationOpen: value },
			update: { registrationOpen: value }
		})
	);
}

export async function setRegistrationLimit(value: unknown): Promise<RegistrationStatus> {
	if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
		error(400, 'registrationLimit must be a non-negative integer');
	}
	return statusFrom(
		await db.siteSettings.upsert({
			where: { id: 1 },
			create: { id: 1, registrationLimit: value },
			update: { registrationLimit: value }
		})
	);
}

export async function resetRegistrationCount(): Promise<RegistrationStatus> {
	return statusFrom(
		await db.siteSettings.upsert({
			where: { id: 1 },
			create: { id: 1 },
			update: { registrationCount: 0 }
		})
	);
}
