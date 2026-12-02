import { createHash, randomBytes } from 'node:crypto';
import type { Prisma } from './generated/prisma/client';

export type AuthTokenKind = 'verify-email' | 'reset-password';

export function hashAuthToken(token: string): string {
	return createHash('sha256').update(token).digest('hex');
}

export async function issueAuthToken(
	tx: Prisma.TransactionClient,
	userId: string,
	kind: AuthTokenKind,
	lifetimeMs: number,
	pendingPasswordHash?: string
): Promise<string> {
	const token = randomBytes(32).toString('base64url');
	await tx.authToken.deleteMany({
		where:
			kind === 'reset-password' ? { userId, kind } : { userId, kind, expiresAt: { lt: new Date() } }
	});
	await tx.authToken.create({
		data: {
			tokenHash: hashAuthToken(token),
			userId,
			kind,
			pendingPasswordHash,
			expiresAt: new Date(Date.now() + lifetimeMs)
		}
	});
	return token;
}
