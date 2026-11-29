import { ValidationError } from '#lib/core/validation.js';
import { db } from './db.js';

export async function updateOwnPreferences(userId: string, input: Record<string, unknown>) {
	if (typeof input.exportCollections !== 'boolean') {
		throw new ValidationError('exportCollections must be a boolean');
	}
	const user = await db.user.update({
		where: { id: userId },
		data: { exportCollections: input.exportCollections },
		select: { exportCollections: true }
	});
	return user;
}
