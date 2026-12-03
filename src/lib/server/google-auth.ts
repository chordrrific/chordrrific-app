import { error } from '@sveltejs/kit';
import { checkAuthLimit } from './auth-limits';
import { mailAvailable, MailUnavailableError, sendAuthMail } from './auth-mail';
import { issueAuthToken } from './auth-tokens';
import { db } from './db';
import { verifyGoogleCredential } from './google-identity';
import { completeNewAccount } from './new-account';
import { countPublicRegistration, requireRegistrationOpen } from './registration-settings';

const hour = 60 * 60 * 1000;

export async function signInWithGoogle(
	credential: unknown,
	origin: string,
	language: 'es' | 'en',
	clientAddress: string
): Promise<{ status: 'signedIn'; userId: string } | { status: 'pending' }> {
	await checkAuthLimit('google-ip', clientAddress, 30, hour);
	const identity = await verifyGoogleCredential(credential);
	const prior = await db.user.findUnique({
		where: { googleSubject: identity.subject },
		select: { isActive: true }
	});
	if (prior ? !prior.isActive : !identity.verifiedByGoogle) {
		await checkAuthLimit('google-verify-email', identity.email, 5, hour);
	}
	const result = await db.$transaction(async (tx) => {
		const linked = await tx.user.findUnique({ where: { googleSubject: identity.subject } });
		if (linked?.isActive) {
			await tx.user.update({ where: { id: linked.id }, data: { preferredLocale: language } });
			return { status: 'signedIn' as const, userId: linked.id };
		}
		await requireRegistrationOpen(tx);
		if (linked) {
			if (!mailAvailable()) throw new MailUnavailableError('Email delivery is not configured');
			await tx.user.update({ where: { id: linked.id }, data: { preferredLocale: language } });
			const token = await issueAuthToken(tx, linked.id, 'verify-email', 24 * hour);
			return { status: 'pending' as const, email: linked.email, token };
		}
		const collision = await tx.user.findUnique({ where: { email: identity.email } });
		if (collision) error(409, 'Sign in with your password and link Google in Account settings');
		if (!identity.verifiedByGoogle && !mailAvailable()) {
			throw new MailUnavailableError('Email delivery is not configured');
		}
		const user = await tx.user.create({
			data: {
				email: identity.email,
				preferredLocale: language,
				googleSubject: identity.subject,
				emailVerifiedAt: identity.verifiedByGoogle ? new Date() : null,
				isActive: identity.verifiedByGoogle,
				isAdmin: false
			}
		});
		if (identity.verifiedByGoogle) {
			await countPublicRegistration(tx);
			return { status: 'signedIn' as const, userId: user.id, newAccount: true };
		}
		const token = await issueAuthToken(tx, user.id, 'verify-email', 24 * hour);
		return { status: 'pending' as const, email: user.email, token };
	});
	if (result.status === 'signedIn') {
		if ('newAccount' in result && result.newAccount) {
			await completeNewAccount(result.userId, identity.email, origin, language);
		}
		return { status: 'signedIn', userId: result.userId };
	}
	await sendAuthMail(result.email, 'verify-email', result.token, origin, language, 'google');
	return { status: 'pending' };
}

export async function linkGoogle(userId: string, credential: unknown): Promise<void> {
	const identity = await verifyGoogleCredential(credential);
	await db.$transaction(async (tx) => {
		const user = await tx.user.findUniqueOrThrow({ where: { id: userId } });
		if (identity.email !== user.email) error(409, 'Google email must match your account email');
		if (user.googleSubject && user.googleSubject !== identity.subject) {
			error(409, 'Unlink your current Google account first');
		}
		const other = await tx.user.findUnique({ where: { googleSubject: identity.subject } });
		if (other && other.id !== userId) error(409, 'This Google account is already linked');
		await tx.user.update({ where: { id: userId }, data: { googleSubject: identity.subject } });
	});
}

export async function unlinkGoogle(userId: string): Promise<void> {
	await db.$transaction(async (tx) => {
		const user = await tx.user.findUniqueOrThrow({ where: { id: userId } });
		if (!user.passwordHash) error(409, 'Set a password before unlinking Google');
		await tx.user.update({ where: { id: userId }, data: { googleSubject: null } });
	});
}
