import 'dotenv/config';
import argon2 from 'argon2';
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';
import { PrismaClient } from '../src/lib/server/generated/prisma/client';
import { databaseUrl } from '../database-url';
import { cleanEmail } from '../src/lib/core/validation';
import { cleanPasswordForPolicy, defaultPasswordPolicy } from '../src/lib/core/password-policy';

const db = new PrismaClient({ adapter: new PrismaBetterSqlite3({ url: databaseUrl() }) });

try {
	if (await db.user.findFirst({ where: { isAdmin: true } })) {
		console.log('Administrator already exists; seed skipped.');
	} else {
		if (!process.env.ADMIN_EMAIL || !process.env.ADMIN_PASSWORD) {
			throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD to create the first administrator.');
		}
		const email = cleanEmail(process.env.ADMIN_EMAIL);
		const password = cleanPasswordForPolicy(
			process.env.ADMIN_PASSWORD,
			defaultPasswordPolicy,
			email
		);
		await db.user.create({
			data: { email, passwordHash: await argon2.hash(password), isAdmin: true }
		});
		console.log(`Administrator created: ${email}`);
	}
} finally {
	await db.$disconnect();
}
