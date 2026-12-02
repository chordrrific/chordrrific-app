import { createHash } from 'node:crypto';
import { error } from '@sveltejs/kit';
import { db } from './db';

export async function checkAuthLimit(
	scope: string,
	identity: string,
	maximum: number,
	windowMs: number
): Promise<void> {
	const key = createHash('sha256').update(`${scope}:${identity}`).digest('hex');
	const now = new Date();
	await db.$transaction(async (tx) => {
		const previous = await tx.authRateLimit.findUnique({ where: { key } });
		if (previous && now.getTime() - previous.windowStart.getTime() < windowMs) {
			if (previous.count >= maximum) error(429, 'Too many requests. Try again later.');
			await tx.authRateLimit.update({ where: { key }, data: { count: { increment: 1 } } });
		} else {
			await tx.authRateLimit.upsert({
				where: { key },
				create: { key, windowStart: now, count: 1 },
				update: { windowStart: now, count: 1 }
			});
		}
	});
	if (Math.random() < 0.01) await cleanExpiredAuthLimits();
}

export async function cleanExpiredAuthLimits(): Promise<void> {
	await db.authRateLimit.deleteMany({
		where: { windowStart: { lt: new Date(Date.now() - 24 * 60 * 60 * 1000) } }
	});
}
