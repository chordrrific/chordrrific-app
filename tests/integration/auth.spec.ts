import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../src/lib/server/auth-mail', () => ({
	mailAvailable: () => true,
	sendAuthMail: vi.fn(),
	sendWelcomeMail: vi.fn(),
	sendAccountDeletedMail: vi.fn(),
	sendAccountSelfDeletedMail: vi.fn(),
	mailLanguage: (value: unknown) => (value === 'en' ? 'en' : 'es'),
	MailUnavailableError: class MailUnavailableError extends Error {}
}));
vi.mock('../../src/lib/server/google-identity', () => ({ verifyGoogleCredential: vi.fn() }));

import {
	sendAccountDeletedMail,
	sendAccountSelfDeletedMail,
	sendAuthMail,
	sendWelcomeMail
} from '../../src/lib/server/auth-mail';
import { db } from '../../src/lib/server/db';
import { signInWithGoogle, linkGoogle, unlinkGoogle } from '../../src/lib/server/google-auth';
import { verifyGoogleCredential } from '../../src/lib/server/google-identity';
import {
	registrationIsOpen,
	registrationStatus,
	resetRegistrationCount,
	setRegistrationLimit,
	setRegistrationOpen
} from '../../src/lib/server/registration-settings';
import {
	confirmEmail,
	confirmPasswordReset,
	registerWithEmail,
	requestOwnEmailVerification,
	requestPasswordReset
} from '../../src/lib/server/self-registration';
import { authenticate, changeOwnPassword, createUser } from '../../src/lib/server/users';
import { passwordPolicy, setPasswordMinLength } from '../../src/lib/server/password-policy';
import { adminContactSettings, setAdminContactEmail } from '../../src/lib/server/admin-contact';
import { PATCH as patchAdminContact } from '../../src/routes/api/admin/contact-email/+server';
import {
	PATCH as patchRegistration,
	POST as postRegistration
} from '../../src/routes/api/admin/registration/+server';
import { PATCH as patchPasswordPolicy } from '../../src/routes/api/admin/password-policy/+server';
import { POST as postVerifyEmail } from '../../src/routes/api/auth/verify-email/+server';
import { POST as postResetPassword } from '../../src/routes/api/auth/reset-password/+server';
import { PATCH as patchLocale } from '../../src/routes/api/auth/locale/+server';
import { DELETE as deleteAdminUser } from '../../src/routes/api/users/[id]/+server';
import { DELETE as deleteOwnAccountRequest } from '../../src/routes/api/account/+server';

const origin = 'http://localhost:3000';
const password = 'integration-password-123';
const originalSmtpFrom = process.env.SMTP_FROM;

function lastMailToken(): string {
	const token = vi.mocked(sendAuthMail).mock.lastCall?.[2];
	if (!token) throw new Error('Expected an authentication email');
	return token;
}

beforeEach(async () => {
	process.env.SMTP_FROM = 'Chordrrific <no-reply@example.test>';
	vi.mocked(sendAuthMail).mockClear();
	vi.mocked(sendWelcomeMail).mockClear();
	vi.mocked(sendAccountDeletedMail).mockReset();
	vi.mocked(sendAccountSelfDeletedMail).mockReset();
	await setRegistrationLimit(0);
	await resetRegistrationCount();
	await setRegistrationOpen(true);
	await setPasswordMinLength(15);
	await setAdminContactEmail('');
});

afterAll(async () => {
	if (originalSmtpFrom === undefined) delete process.env.SMTP_FROM;
	else process.env.SMTP_FROM = originalSmtpFrom;
	await setRegistrationOpen(true);
	await db.$disconnect();
});

describe('self-registration and account access', () => {
	it('uses the SMTP sender by default and lets only administrators override the contact email', async () => {
		expect(await adminContactSettings()).toEqual({
			overrideEmail: null,
			effectiveEmail: 'no-reply@example.test'
		});
		const url = new URL('/api/admin/contact-email', origin);
		type ContactEvent = Parameters<typeof patchAdminContact>[0];
		const request = new Request(url, {
			method: 'PATCH',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ email: 'Help@Example.com' })
		});
		await expect(
			patchAdminContact({ request, url, locals: { user: null } } as ContactEvent)
		).rejects.toMatchObject({ status: 401 });
		await expect(
			patchAdminContact({ request, url, locals: { user: { isAdmin: false } } } as ContactEvent)
		).rejects.toMatchObject({ status: 403 });
		const response = await patchAdminContact({
			request,
			url,
			locals: { user: { isAdmin: true } }
		} as ContactEvent);
		expect(await response.json()).toEqual({
			overrideEmail: 'help@example.com',
			effectiveEmail: 'help@example.com'
		});
		const invalidRequest = new Request(url, {
			method: 'PATCH',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ email: 'bad@example.com,other@example.com' })
		});
		await expect(
			patchAdminContact({
				request: invalidRequest,
				url,
				locals: { user: { isAdmin: true } }
			} as ContactEvent)
		).rejects.toMatchObject({ status: 400 });
		expect((await setAdminContactEmail('')).effectiveEmail).toBe('no-reply@example.test');
	});

	it('lets only administrators change the password minimum and applies it to new passwords', async () => {
		const legacy = await createUser({ email: 'legacy-policy@example.com', password });
		const url = new URL('/api/admin/password-policy', origin);
		type PolicyEvent = Parameters<typeof patchPasswordPolicy>[0];
		const request = new Request(url, {
			method: 'PATCH',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ minLength: 20 })
		});
		await expect(
			patchPasswordPolicy({ request, url, locals: { user: null } } as PolicyEvent)
		).rejects.toMatchObject({ status: 401 });
		await expect(
			patchPasswordPolicy({ request, url, locals: { user: { isAdmin: false } } } as PolicyEvent)
		).rejects.toMatchObject({ status: 403 });
		const response = await patchPasswordPolicy({
			request,
			url,
			locals: { user: { isAdmin: true } }
		} as PolicyEvent);
		expect(await response.json()).toEqual({ minLength: 20 });
		expect(await passwordPolicy()).toEqual({ minLength: 20 });
		const tooShort = 'a reasonable phrase';
		await expect(
			registerWithEmail('new-policy@example.com', tooShort, origin, 'es', 'policy-ip')
		).rejects.toThrow('Password is too short');
		await expect(
			createUser({ email: 'admin-policy@example.com', password: tooShort })
		).rejects.toThrow('Password is too short');
		await expect(changeOwnPassword(legacy.id, password, tooShort)).rejects.toThrow(
			'Password is too short'
		);
		expect((await authenticate(legacy.email, password)).id).toBe(legacy.id);
		await requestOwnEmailVerification(legacy.id, origin, 'es');
		await confirmEmail(lastMailToken(), origin);
		await requestPasswordReset(legacy.email, origin, 'es', 'policy-reset-ip');
		const token = lastMailToken();
		await expect(confirmPasswordReset(token, tooShort, tooShort)).rejects.toThrow(
			'Password is too short'
		);
		const acceptable = 'a sufficiently long unique phrase';
		await confirmPasswordReset(token, acceptable, acceptable);
		expect((await authenticate(legacy.email, acceptable)).id).toBe(legacy.id);
		await expect(setPasswordMinLength(7)).rejects.toThrow();
	});
	it('signs in immediately after password-confirmed registration', async () => {
		await registerWithEmail(
			'immediate-login@example.com',
			password,
			origin,
			'es',
			'register-ip-login'
		);
		const url = new URL('/api/auth/verify-email', origin);
		const request = new Request(url, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ token: lastMailToken(), password })
		});
		const setCookie = vi.fn();
		type VerifyEvent = Parameters<typeof postVerifyEmail>[0];
		const response = await postVerifyEmail({
			request,
			url,
			getClientAddress: () => 'confirm-ip-login',
			cookies: { set: setCookie },
			locals: { user: null }
		} as unknown as VerifyEvent);
		expect(await response.json()).toEqual({ ok: true, signedIn: true });
		expect(setCookie).toHaveBeenCalledWith(
			'chordrrific_session',
			expect.any(String),
			expect.objectContaining({ httpOnly: true, path: '/' })
		);
		const user = await db.user.findUniqueOrThrow({
			where: { email: 'immediate-login@example.com' }
		});
		expect(await db.session.count({ where: { userId: user.id } })).toBe(1);
		expect(sendWelcomeMail).toHaveBeenCalledWith(user.email, origin, 'es');
	});

	it('imports the sample files of each language for new users and sends welcome after activation', async () => {
		const previousDirectory = process.env.SAMPLE_SONGS_DIR;
		const directory = await mkdtemp(join(tmpdir(), 'chordrrific-samples-'));
		process.env.SAMPLE_SONGS_DIR = directory;
		try {
			const emptyUser = await createUser({ email: 'empty-samples@example.com', password });
			expect(await db.song.count({ where: { ownerId: emptyUser.id } })).toBe(0);
			await mkdir(join(directory, 'es'), { recursive: true });
			await mkdir(join(directory, 'en'), { recursive: true });
			await writeFile(join(directory, 'es', 'first.chordpro'), '[C]First sample');
			await writeFile(join(directory, 'es', 'second.chordpro'), '{title: Second sample}\n[G]Two');
			await writeFile(
				join(directory, 'en', 'english.chordpro'),
				'{title: English sample}\n[D]English'
			);
			await writeFile(join(directory, 'en', 'ignored.txt'), '{title: Ignored}');
			await registerWithEmail('samples-email@example.com', password, origin, 'en', 'sample-ip');
			const pending = await db.user.findUniqueOrThrow({
				where: { email: 'samples-email@example.com' }
			});
			expect(await db.song.count({ where: { ownerId: pending.id } })).toBe(0);
			expect(sendWelcomeMail).not.toHaveBeenCalled();
			await confirmEmail(lastMailToken(), origin, password);
			const emailSongs = await db.song.findMany({ where: { ownerId: pending.id } });
			expect(emailSongs).toHaveLength(1);
			expect(emailSongs).toEqual(
				expect.arrayContaining([
					expect.objectContaining({
						title: 'English sample',
						content: '{title: English sample}\n[D]English'
					})
				])
			);
			expect(sendWelcomeMail).toHaveBeenCalledWith(pending.email, origin, 'en');
			await writeFile(
				join(directory, 'es', 'first.chordpro'),
				'{title: Updated sample}\n[D]Updated'
			);
			await writeFile(join(directory, 'es', 'third.chordpro'), '{title: Third sample}\n[A]Three');
			vi.mocked(verifyGoogleCredential).mockResolvedValue({
				subject: 'samples-google-subject',
				email: 'samples-google@gmail.com',
				verifiedByGoogle: true
			});
			const google = await signInWithGoogle('credential', origin, 'es', 'sample-google-ip');
			if (google.status !== 'signedIn') throw new Error('Expected Google sign-in');
			expect(
				(await db.song.findMany({ where: { ownerId: google.userId } }))
					.map((song) => song.title)
					.sort()
			).toEqual(['Second sample', 'Third sample', 'Updated sample'].sort());
			expect(sendWelcomeMail).toHaveBeenCalledWith('samples-google@gmail.com', origin, 'es');
			const adminCreated = await createUser({
				email: 'samples-admin-created@example.com',
				password
			});
			expect(await db.song.count({ where: { ownerId: adminCreated.id } })).toBe(3);
			expect(sendWelcomeMail).toHaveBeenCalledTimes(2);
			expect(await db.song.count({ where: { ownerId: pending.id } })).toBe(1);
			await rm(join(directory, 'en'), { recursive: true });
			await registerWithEmail('samples-email-2@example.com', password, origin, 'en', 'sample-ip-2');
			const withoutSamples = await db.user.findUniqueOrThrow({
				where: { email: 'samples-email-2@example.com' }
			});
			await confirmEmail(lastMailToken(), origin, password);
			expect(await db.song.count({ where: { ownerId: withoutSamples.id } })).toBe(0);
			expect(sendWelcomeMail).toHaveBeenCalledTimes(3);
		} finally {
			if (previousDirectory === undefined) delete process.env.SAMPLE_SONGS_DIR;
			else process.env.SAMPLE_SONGS_DIR = previousDirectory;
			await rm(directory, { recursive: true, force: true });
		}
	});

	it('confirms an existing account and signs in from its verification link', async () => {
		const user = await createUser({ email: 'verify-existing@example.com', password });
		await requestOwnEmailVerification(user.id, origin, 'en');
		await setRegistrationOpen(false);
		const url = new URL('/api/auth/verify-email', origin);
		const request = new Request(url, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ token: lastMailToken() })
		});
		const setCookie = vi.fn();
		type VerifyEvent = Parameters<typeof postVerifyEmail>[0];
		const response = await postVerifyEmail({
			request,
			url,
			getClientAddress: () => 'confirm-ip-existing',
			cookies: { set: setCookie },
			locals: { user: null }
		} as unknown as VerifyEvent);
		expect(await response.json()).toEqual({ ok: true, signedIn: true });
		expect(setCookie).toHaveBeenCalledWith(
			'chordrrific_session',
			expect.any(String),
			expect.objectContaining({ httpOnly: true, path: '/' })
		);
		expect(await db.session.count({ where: { userId: user.id } })).toBe(1);
		expect(
			(await db.user.findUniqueOrThrow({ where: { id: user.id } })).emailVerifiedAt
		).not.toBeNull();
		expect(sendWelcomeMail).not.toHaveBeenCalled();
	});

	it('pauses pending confirmation when registration closes and preserves administrator creation', async () => {
		expect(await registrationIsOpen()).toBe(true);
		const existingUser = await createUser({ email: 'existing-auth@example.com', password });
		expect(existingUser.isActive).toBe(true);
		expect(existingUser.emailVerifiedAt).toBeNull();

		await registerWithEmail('new-user@example.com', password, origin, 'es', 'register-ip-1');
		const token = lastMailToken();
		await registerWithEmail(
			'new-user@example.com',
			'different-integration-password',
			origin,
			'es',
			'register-ip-1'
		);
		const otherToken = lastMailToken();
		await expect(confirmEmail(otherToken, origin, password)).rejects.toMatchObject({ status: 401 });
		await expect(authenticate('new-user@example.com', password)).rejects.toThrow();
		await setRegistrationOpen(false);
		await expect(confirmEmail(token, origin, password)).rejects.toMatchObject({ status: 403 });
		await expect(
			registerWithEmail('blocked@example.com', password, origin, 'es', 'register-ip-2')
		).rejects.toMatchObject({ status: 403 });
		const adminCreated = await createUser({ email: 'admin-created@example.com', password });
		expect((await authenticate(adminCreated.email, password)).id).toBe(adminCreated.id);

		await setRegistrationOpen(true);
		await confirmEmail(token, origin, password);
		expect((await authenticate('new-user@example.com', password)).isActive).toBe(true);
		await expect(confirmEmail(token, origin, password)).rejects.toMatchObject({ status: 400 });
	});

	it('counts confirmed public sign-ups and reopens after a counter reset', async () => {
		await setRegistrationLimit(1);
		await registerWithEmail('quota-first@example.com', password, origin, 'en', 'quota-ip-1');
		const firstToken = lastMailToken();
		await registerWithEmail('quota-second@example.com', password, origin, 'es', 'quota-ip-2');
		const secondToken = lastMailToken();
		expect(await registrationStatus()).toMatchObject({
			registrationOpen: true,
			registrationCount: 0,
			registrationLimit: 1
		});
		await confirmEmail(firstToken, origin, password);
		expect(await registrationStatus()).toMatchObject({
			registrationOpen: false,
			registrationEnabled: true,
			registrationCount: 1
		});
		await expect(confirmEmail(secondToken, origin, password)).rejects.toMatchObject({
			status: 403
		});
		expect(await setRegistrationOpen(true)).toMatchObject({ registrationOpen: false });
		await resetRegistrationCount();
		expect(await registrationIsOpen()).toBe(true);
		await confirmEmail(secondToken, origin, password);
		expect((await registrationStatus()).registrationCount).toBe(1);
		const administratorCreated = await createUser({
			email: 'quota-admin-created@example.com',
			password
		});
		expect(administratorCreated.isActive).toBe(true);
		expect((await registrationStatus()).registrationCount).toBe(1);
		await expect(setRegistrationLimit(-1)).rejects.toMatchObject({ status: 400 });
		await setRegistrationLimit(0);
		expect(await registrationIsOpen()).toBe(true);
	});

	it('counts direct Google sign-ups but still accepts linked accounts at the limit', async () => {
		await setRegistrationLimit(1);
		vi.mocked(verifyGoogleCredential).mockResolvedValue({
			subject: 'quota-google-subject',
			email: 'quota-google@gmail.com',
			verifiedByGoogle: true
		});
		const first = await signInWithGoogle('credential', origin, 'en', 'quota-google-ip');
		expect(first.status).toBe('signedIn');
		expect((await registrationStatus()).registrationCount).toBe(1);
		expect(await registrationIsOpen()).toBe(false);
		expect((await signInWithGoogle('credential', origin, 'en', 'quota-google-ip')).status).toBe(
			'signedIn'
		);
		vi.mocked(verifyGoogleCredential).mockResolvedValue({
			subject: 'quota-other-subject',
			email: 'quota-other@gmail.com',
			verifiedByGoogle: true
		});
		await expect(
			signInWithGoogle('credential', origin, 'en', 'quota-other-ip')
		).rejects.toMatchObject({
			status: 403
		});
	});

	it('requires matching passwords, revokes old sessions and signs in after recovery', async () => {
		const user = await createUser({ email: 'recovery@example.com', password });
		await requestPasswordReset(user.email, origin, 'en', 'recovery-ip-1');
		expect(sendAuthMail).not.toHaveBeenCalled();
		await requestOwnEmailVerification(user.id, origin, 'en');
		await setRegistrationOpen(false);
		await confirmEmail(lastMailToken(), origin);
		await requestPasswordReset(user.email, origin, 'en', 'recovery-ip-2');
		const token = lastMailToken();
		await db.session.create({
			data: { id: 'recovery-session', userId: user.id, secretHash: 'secret' }
		});
		const newPassword = 'new-integration-password-123';
		await expect(confirmPasswordReset(token, newPassword, password)).rejects.toThrow(
			'Passwords do not match'
		);
		await expect(confirmPasswordReset(token, newPassword, undefined)).rejects.toThrow(
			'Passwords do not match'
		);
		expect(await db.session.findUnique({ where: { id: 'recovery-session' } })).not.toBeNull();
		expect((await authenticate(user.email, password)).id).toBe(user.id);
		const url = new URL('/api/auth/reset-password', origin);
		const request = new Request(url, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ token, password: newPassword, passwordConfirmation: newPassword })
		});
		const setCookie = vi.fn();
		type ResetEvent = Parameters<typeof postResetPassword>[0];
		const response = await postResetPassword({
			request,
			url,
			getClientAddress: () => 'confirm-reset-ip',
			cookies: { set: setCookie }
		} as unknown as ResetEvent);
		expect(await response.json()).toEqual({ ok: true });
		expect(setCookie).toHaveBeenCalledWith(
			'chordrrific_session',
			expect.any(String),
			expect.objectContaining({ httpOnly: true, path: '/' })
		);
		expect(await db.session.findUnique({ where: { id: 'recovery-session' } })).toBeNull();
		expect(await db.session.count({ where: { userId: user.id } })).toBe(1);
		await expect(authenticate(user.email, password)).rejects.toThrow();
		expect((await authenticate(user.email, newPassword)).id).toBe(user.id);
		await expect(confirmPasswordReset(token, password, password)).rejects.toMatchObject({
			status: 400
		});
	});

	it('restricts the registration switch to administrators', async () => {
		const url = new URL('/api/admin/registration', origin);
		const request = new Request(url, {
			method: 'PATCH',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ registrationOpen: false })
		});
		const base = { request, url };
		type RegistrationEvent = Parameters<typeof patchRegistration>[0];
		await expect(
			patchRegistration({ ...base, locals: { user: null } } as RegistrationEvent)
		).rejects.toMatchObject({ status: 401 });
		await expect(
			patchRegistration({ ...base, locals: { user: { isAdmin: false } } } as RegistrationEvent)
		).rejects.toMatchObject({ status: 403 });
		expect(await registrationIsOpen()).toBe(true);
		const response = await patchRegistration({
			...base,
			locals: { user: { isAdmin: true } }
		} as RegistrationEvent);
		expect(response.status).toBe(200);
		expect(await registrationIsOpen()).toBe(false);
	});

	it('restricts quota changes and counter resets to administrators', async () => {
		const url = new URL('/api/admin/registration', origin);
		type RegistrationEvent = Parameters<typeof patchRegistration>[0];
		const limitRequest = new Request(url, {
			method: 'PATCH',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ registrationLimit: 2 })
		});
		await expect(
			patchRegistration({ request: limitRequest, url, locals: { user: null } } as RegistrationEvent)
		).rejects.toMatchObject({ status: 401 });
		const response = await patchRegistration({
			request: limitRequest,
			url,
			locals: { user: { isAdmin: true } }
		} as RegistrationEvent);
		expect(await response.json()).toMatchObject({ registrationLimit: 2 });
		await db.siteSettings.update({ where: { id: 1 }, data: { registrationCount: 2 } });
		const resetRequest = new Request(url, { method: 'POST' });
		await expect(
			postRegistration({
				request: resetRequest,
				url,
				locals: { user: { isAdmin: false } }
			} as RegistrationEvent)
		).rejects.toMatchObject({ status: 403 });
		const resetResponse = await postRegistration({
			request: resetRequest,
			url,
			locals: { user: { isAdmin: true } }
		} as RegistrationEvent);
		expect(await resetResponse.json()).toMatchObject({
			registrationOpen: true,
			registrationCount: 0
		});
	});

	it('removes Google linkage and sends a localized notice after administrator deletion', async () => {
		const user = await createUser({ email: 'delete-linked@example.com', password });
		await db.user.update({
			where: { id: user.id },
			data: { googleSubject: 'deleted-google-subject' }
		});
		const localeUrl = new URL('/api/auth/locale', origin);
		type LocaleEvent = Parameters<typeof patchLocale>[0];
		const localeResponse = await patchLocale({
			request: new Request(localeUrl, {
				method: 'PATCH',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ locale: 'en' })
			}),
			url: localeUrl,
			locals: { user: { id: user.id } }
		} as LocaleEvent);
		expect(localeResponse.status).toBe(200);
		await db.session.create({
			data: { id: 'deleted-user-session', userId: user.id, secretHash: 'secret' }
		});
		const url = new URL(`/api/users/${user.id}`, origin);
		type DeleteEvent = Parameters<typeof deleteAdminUser>[0];
		const response = await deleteAdminUser({
			request: new Request(url, { method: 'DELETE' }),
			url,
			params: { id: user.id },
			locals: { user: { id: 'admin', email: 'contact@example.com', isAdmin: true } }
		} as DeleteEvent);
		expect(await response.json()).toEqual({ ok: true, notificationSent: true });
		expect(sendAccountDeletedMail).toHaveBeenCalledWith(
			user.email,
			'en',
			'no-reply@example.test',
			origin
		);
		expect(await db.user.findUnique({ where: { id: user.id } })).toBeNull();
		expect(
			await db.user.findUnique({ where: { googleSubject: 'deleted-google-subject' } })
		).toBeNull();
		expect(await db.session.count({ where: { userId: user.id } })).toBe(0);
	});

	it('reports email delivery failure without pretending the deleted account still exists', async () => {
		const user = await createUser({ email: 'delete-mail-failure@example.com', password });
		vi.mocked(sendAccountDeletedMail).mockRejectedValueOnce(new Error('SMTP unavailable'));
		const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
		try {
			const url = new URL(`/api/users/${user.id}`, origin);
			type DeleteEvent = Parameters<typeof deleteAdminUser>[0];
			const response = await deleteAdminUser({
				request: new Request(url, { method: 'DELETE' }),
				url,
				params: { id: user.id },
				locals: { user: { id: 'admin', email: 'contact@example.com', isAdmin: true } }
			} as DeleteEvent);
			expect(await response.json()).toEqual({ ok: true, notificationSent: false });
			expect(await db.user.findUnique({ where: { id: user.id } })).toBeNull();
		} finally {
			log.mockRestore();
		}
	});

	it('removes the account, Google linkage and sends a notice after self-deletion', async () => {
		const user = await createUser({ email: 'self-delete@example.com', password });
		await db.user.update({
			where: { id: user.id },
			data: { googleSubject: 'self-google-subject', preferredLocale: 'en' }
		});
		await db.session.create({
			data: { id: 'self-delete-session', userId: user.id, secretHash: 'secret' }
		});
		await setAdminContactEmail('support@example.test');
		const url = new URL('/api/account', origin);
		type DeleteOwnEvent = Parameters<typeof deleteOwnAccountRequest>[0];
		const response = await deleteOwnAccountRequest({
			request: new Request(url, { method: 'DELETE' }),
			url,
			locals: { user: { id: user.id, email: user.email, isAdmin: false } }
		} as DeleteOwnEvent);
		expect(await response.json()).toEqual({ ok: true, notificationSent: true });
		expect(sendAccountSelfDeletedMail).toHaveBeenCalledWith(
			user.email,
			'en',
			'support@example.test',
			origin
		);
		expect(await db.user.findUnique({ where: { id: user.id } })).toBeNull();
		expect(
			await db.user.findUnique({ where: { googleSubject: 'self-google-subject' } })
		).toBeNull();
		expect(await db.session.count({ where: { userId: user.id } })).toBe(0);
	});

	it('keeps the last administrator who tries to delete their own account', async () => {
		const admin = await db.user.findFirstOrThrow({ where: { isAdmin: true } });
		const url = new URL('/api/account', origin);
		type DeleteOwnEvent = Parameters<typeof deleteOwnAccountRequest>[0];
		await expect(
			deleteOwnAccountRequest({
				request: new Request(url, { method: 'DELETE' }),
				url,
				locals: { user: { id: admin.id, email: admin.email, isAdmin: true } }
			} as DeleteOwnEvent)
		).rejects.toMatchObject({ status: 409 });
		expect(await db.user.findUnique({ where: { id: admin.id } })).not.toBeNull();
	});

	it('reports email delivery failure without pretending the self-deleted account still exists', async () => {
		const user = await createUser({ email: 'self-delete-mail-failure@example.com', password });
		vi.mocked(sendAccountSelfDeletedMail).mockRejectedValueOnce(new Error('SMTP unavailable'));
		const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
		try {
			const url = new URL('/api/account', origin);
			type DeleteOwnEvent = Parameters<typeof deleteOwnAccountRequest>[0];
			const response = await deleteOwnAccountRequest({
				request: new Request(url, { method: 'DELETE' }),
				url,
				locals: { user: { id: user.id, email: user.email, isAdmin: false } }
			} as DeleteOwnEvent);
			expect(await response.json()).toEqual({ ok: true, notificationSent: false });
			expect(await db.user.findUnique({ where: { id: user.id } })).toBeNull();
		} finally {
			log.mockRestore();
		}
	});

	it('requires a session to delete the current account', async () => {
		const url = new URL('/api/account', origin);
		type DeleteOwnEvent = Parameters<typeof deleteOwnAccountRequest>[0];
		await expect(
			deleteOwnAccountRequest({
				request: new Request(url, { method: 'DELETE' }),
				url,
				locals: {}
			} as DeleteOwnEvent)
		).rejects.toMatchObject({ status: 401 });
	});

	it('allows established Google accounts when closed and requires explicit linking on collision', async () => {
		vi.mocked(verifyGoogleCredential).mockResolvedValue({
			subject: 'google-subject-1',
			email: 'new-google@gmail.com',
			verifiedByGoogle: true
		});
		const first = await signInWithGoogle('credential', origin, 'es', 'google-ip-1');
		expect(first.status).toBe('signedIn');
		await setRegistrationOpen(false);
		const again = await signInWithGoogle('credential', origin, 'es', 'google-ip-2');
		expect(again).toEqual(first);
		if (first.status !== 'signedIn') throw new Error('Expected Google sign-in');
		await expect(unlinkGoogle(first.userId)).rejects.toMatchObject({ status: 409 });
		vi.mocked(verifyGoogleCredential).mockResolvedValue({
			subject: 'google-subject-2',
			email: 'blocked-google@gmail.com',
			verifiedByGoogle: true
		});
		await expect(signInWithGoogle('credential', origin, 'es', 'google-ip-3')).rejects.toMatchObject(
			{ status: 403 }
		);
		await setRegistrationOpen(true);
		const existing = await createUser({ email: 'existing-google@gmail.com', password });
		vi.mocked(verifyGoogleCredential).mockResolvedValue({
			subject: 'google-subject-3',
			email: existing.email,
			verifiedByGoogle: true
		});
		await expect(signInWithGoogle('credential', origin, 'es', 'google-ip-4')).rejects.toMatchObject(
			{ status: 409 }
		);
		await linkGoogle(existing.id, 'credential');
		expect(await signInWithGoogle('credential', origin, 'es', 'google-ip-5')).toEqual({
			status: 'signedIn',
			userId: existing.id
		});
		await unlinkGoogle(existing.id);
		expect(
			(await db.user.findUniqueOrThrow({ where: { id: existing.id } })).googleSubject
		).toBeNull();
	});

	it('verifies a non-authoritative Google email before activating its account', async () => {
		vi.mocked(verifyGoogleCredential).mockResolvedValue({
			subject: 'google-subject-unhosted',
			email: 'unhosted@example.com',
			verifiedByGoogle: false
		});
		expect(await signInWithGoogle('credential', origin, 'en', 'google-ip-6')).toEqual({
			status: 'pending'
		});
		expect(sendWelcomeMail).not.toHaveBeenCalled();
		const token = lastMailToken();
		vi.mocked(verifyGoogleCredential).mockResolvedValueOnce({
			subject: 'another-google-subject',
			email: 'unhosted@example.com',
			verifiedByGoogle: false
		});
		await expect(confirmEmail(token, origin, undefined, 'credential')).rejects.toMatchObject({
			status: 401
		});
		await setRegistrationOpen(false);
		await expect(confirmEmail(token, origin, undefined, 'credential')).rejects.toMatchObject({
			status: 403
		});
		await setRegistrationOpen(true);
		await confirmEmail(token, origin, undefined, 'credential');
		expect(sendWelcomeMail).toHaveBeenCalledWith('unhosted@example.com', origin, 'en');
		expect(await signInWithGoogle('credential', origin, 'en', 'google-ip-7')).toMatchObject({
			status: 'signedIn'
		});
	});

	it('lets the mailbox owner claim a pending Google registration without keeping its Google link', async () => {
		vi.mocked(verifyGoogleCredential).mockResolvedValue({
			subject: 'untrusted-google-subject',
			email: 'mailbox-owner@example.com',
			verifiedByGoogle: false
		});
		await signInWithGoogle('credential', origin, 'es', 'google-ip-claim');
		const googleToken = lastMailToken();
		await registerWithEmail(
			'mailbox-owner@example.com',
			password,
			origin,
			'es',
			'register-ip-claim'
		);
		const emailToken = lastMailToken();
		await confirmEmail(emailToken, origin, password);
		const owner = await authenticate('mailbox-owner@example.com', password);
		expect(owner.googleSubject).toBeNull();
		await expect(confirmEmail(googleToken, origin, undefined, 'credential')).rejects.toMatchObject({
			status: 400
		});
	});
});
