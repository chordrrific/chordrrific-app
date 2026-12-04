import argon2 from 'argon2';
import { error } from '@sveltejs/kit';
import { cleanEmail, ValidationError } from '#lib/core/validation.js';
import { checkAuthLimit } from './auth-limits';
import { mailAvailable, mailLanguage, sendAuthMail, MailUnavailableError } from './auth-mail';
import { hashAuthToken, issueAuthToken } from './auth-tokens';
import { db } from './db';
import { verifyGoogleCredential } from './google-identity';
import { completeNewAccount } from './new-account';
import { cleanNewPassword, verifyStoredPassword } from './password-policy';
import {
	countPublicRegistration,
	registrationIsOpen,
	requireRegistrationOpen
} from './registration-settings';

const hour = 60 * 60 * 1000;
const verificationLifetime = 24 * hour;
const resetLifetime = 30 * 60 * 1000;
type Language = 'es' | 'en';

export async function registerWithEmail(
	emailInput: unknown,
	passwordInput: unknown,
	origin: string,
	language: Language,
	clientAddress: string
): Promise<void> {
	const email = cleanEmail(emailInput);
	const password = await cleanNewPassword(passwordInput, email);
	if (!(await registrationIsOpen())) error(403, 'Registration is closed');
	if (!mailAvailable()) throw new MailUnavailableError('Email registration is not configured');
	await checkAuthLimit('register-ip', clientAddress, 10, hour);
	await checkAuthLimit('register-email', email, 5, hour);
	const passwordHash = await argon2.hash(password);
	const token = await db.$transaction(async (tx) => {
		await requireRegistrationOpen(tx);
		const existing = await tx.user.findUnique({ where: { email } });
		if (existing) {
			if (existing.isActive) return null;
			await tx.user.update({ where: { id: existing.id }, data: { preferredLocale: language } });
			return issueAuthToken(tx, existing.id, 'verify-email', verificationLifetime, passwordHash);
		}
		const user = await tx.user.create({
			data: {
				email,
				preferredLocale: language,
				isActive: false,
				isAdmin: false
			}
		});
		return issueAuthToken(tx, user.id, 'verify-email', verificationLifetime, passwordHash);
	});
	if (token) {
		try {
			await sendAuthMail(email, 'verify-email', token, origin, language, 'email');
		} catch (cause) {
			if (!(cause instanceof MailUnavailableError)) throw cause;
		}
	}
}

export async function requestOwnEmailVerification(
	userId: string,
	origin: string,
	language: Language
): Promise<void> {
	if (!mailAvailable()) throw new MailUnavailableError('Email delivery is not configured');
	const user = await db.user.findUniqueOrThrow({ where: { id: userId } });
	if (user.emailVerifiedAt) return;
	await checkAuthLimit('verify-email', user.email, 5, hour);
	const token = await db.$transaction((tx) =>
		issueAuthToken(tx, userId, 'verify-email', verificationLifetime)
	);
	await sendAuthMail(user.email, 'verify-email', token, origin, language);
}

export async function confirmEmail(
	tokenInput: unknown,
	origin: string,
	passwordInput?: unknown,
	googleCredential?: unknown
): Promise<string> {
	if (typeof tokenInput !== 'string' || tokenInput.length < 20 || tokenInput.length > 200) {
		error(400, 'Invalid or expired link');
	}
	const tokenHash = hashAuthToken(tokenInput);
	const preflight = await db.authToken.findUnique({
		where: { tokenHash },
		include: { user: true }
	});
	if (!preflight || preflight.kind !== 'verify-email' || preflight.expiresAt <= new Date()) {
		error(400, 'Invalid or expired link');
	}
	if (preflight.pendingPasswordHash) {
		if (
			typeof passwordInput !== 'string' ||
			!(await verifyStoredPassword(preflight.pendingPasswordHash, passwordInput))
		) {
			error(401, 'Registration password does not match');
		}
	} else if (!preflight.user.isActive && preflight.user.googleSubject) {
		const identity = await verifyGoogleCredential(googleCredential);
		if (identity.subject !== preflight.user.googleSubject) {
			error(401, 'Google account does not match registration');
		}
	}
	const result = await db.$transaction(async (tx) => {
		const token = await tx.authToken.findUnique({
			where: { tokenHash },
			include: { user: true }
		});
		if (!token || token.kind !== 'verify-email' || token.expiresAt <= new Date()) {
			error(400, 'Invalid or expired link');
		}
		if (
			token.pendingPasswordHash !== preflight.pendingPasswordHash ||
			token.user.googleSubject !== preflight.user.googleSubject
		) {
			error(400, 'Invalid or expired link');
		}
		if (!token.user.isActive) {
			await countPublicRegistration(tx);
		}
		await tx.user.update({
			where: { id: token.userId },
			data: {
				emailVerifiedAt: new Date(),
				isActive: true,
				passwordHash: token.pendingPasswordHash ?? undefined,
				googleSubject: token.pendingPasswordHash ? null : undefined
			}
		});
		await tx.authToken.deleteMany({ where: { userId: token.userId, kind: 'verify-email' } });
		return {
			userId: token.userId,
			email: token.user.email,
			preferredLocale: token.user.preferredLocale,
			newAccount: !token.user.isActive
		};
	});
	if (result.newAccount) {
		await completeNewAccount(
			result.userId,
			result.email,
			origin,
			mailLanguage(result.preferredLocale, null)
		);
	}
	return result.userId;
}

export async function requestPasswordReset(
	emailInput: unknown,
	origin: string,
	language: Language,
	clientAddress: string
): Promise<void> {
	if (!mailAvailable()) throw new MailUnavailableError('Email delivery is not configured');
	const email = cleanEmail(emailInput);
	await checkAuthLimit('reset-ip', clientAddress, 10, hour);
	await checkAuthLimit('reset-email', email, 5, hour);
	const user = await db.user.findUnique({ where: { email } });
	if (!user?.isActive || !user.emailVerifiedAt) return;
	const token = await db.$transaction((tx) =>
		issueAuthToken(tx, user.id, 'reset-password', resetLifetime)
	);
	try {
		await sendAuthMail(email, 'reset-password', token, origin, language);
	} catch (cause) {
		if (!(cause instanceof MailUnavailableError)) throw cause;
	}
}

export async function confirmPasswordReset(
	tokenInput: unknown,
	passwordInput: unknown,
	passwordConfirmationInput: unknown
): Promise<string> {
	if (typeof tokenInput !== 'string' || tokenInput.length < 20 || tokenInput.length > 200) {
		error(400, 'Invalid or expired link');
	}
	const tokenHash = hashAuthToken(tokenInput);
	const preflight = await db.authToken.findUnique({
		where: { tokenHash },
		include: { user: true }
	});
	if (
		!preflight ||
		preflight.kind !== 'reset-password' ||
		preflight.expiresAt <= new Date() ||
		!preflight.user.isActive ||
		!preflight.user.emailVerifiedAt
	) {
		error(400, 'Invalid or expired link');
	}
	const password = await cleanNewPassword(passwordInput, preflight.user.email);
	if (
		password !==
		(typeof passwordConfirmationInput === 'string'
			? passwordConfirmationInput.normalize('NFC')
			: passwordConfirmationInput)
	)
		throw new ValidationError('Passwords do not match');
	const passwordHash = await argon2.hash(password);
	return db.$transaction(async (tx) => {
		const token = await tx.authToken.findUnique({
			where: { tokenHash },
			include: { user: true }
		});
		if (
			!token ||
			token.kind !== 'reset-password' ||
			token.expiresAt <= new Date() ||
			!token.user.isActive ||
			!token.user.emailVerifiedAt
		) {
			error(400, 'Invalid or expired link');
		}
		await tx.user.update({ where: { id: token.userId }, data: { passwordHash } });
		await tx.authToken.deleteMany({ where: { userId: token.userId, kind: 'reset-password' } });
		await tx.session.deleteMany({ where: { userId: token.userId } });
		return token.userId;
	});
}
