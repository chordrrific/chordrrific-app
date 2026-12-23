import { afterAll, describe, expect, it } from 'vitest';
import { db } from '../../src/lib/server/db';
import { updateOwnPreferences } from '../../src/lib/server/user-preferences';
import { createUser } from '../../src/lib/server/users';

afterAll(async () => {
	await db.$disconnect();
});

describe('PREF-002-C02: persistencia SQLite de la posición de la extensión', () => {
	it('conserva la elección de una cuenta sin cambiar la de otra', async () => {
		const owner = await createUser({
			email: 'extension-position-owner@example.com',
			password: 'integration-password-123'
		});
		const other = await createUser({
			email: 'extension-position-other@example.com',
			password: 'integration-password-123'
		});
		expect(await db.user.findUniqueOrThrow({ where: { id: owner.id } })).toHaveProperty(
			'extensionPosition',
			'normal'
		);
		expect(await updateOwnPreferences(owner.id, { extensionPosition: 'midline' })).toHaveProperty(
			'extensionPosition',
			'midline'
		);
		expect(await db.user.findUniqueOrThrow({ where: { id: owner.id } })).toHaveProperty(
			'extensionPosition',
			'midline'
		);
		expect(await db.user.findUniqueOrThrow({ where: { id: other.id } })).toHaveProperty(
			'extensionPosition',
			'normal'
		);
		await expect(updateOwnPreferences(owner.id, { extensionPosition: 'higher' })).rejects.toThrow();
	});
});
