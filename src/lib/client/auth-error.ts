import { ApiError } from './api';
import { t, type Locale, type TranslationKey } from './i18n';

const messages: Record<string, TranslationKey> = {
	'Invalid credentials': 'invalidCredentials',
	'Current password is incorrect': 'currentPasswordIncorrect',
	'User not found': 'accountNotFound',
	'Registration is closed': 'registrationClosed',
	'Invalid or expired link': 'invalidAuthLink',
	'Passwords do not match': 'passwordsDoNotMatch',
	'Registration password does not match': 'registrationPasswordMismatch',
	'Google account does not match registration': 'googleConfirmationMismatch',
	'Sign in with your password and link Google in Account settings': 'googleAccountExists',
	'Google email must match your account email': 'googleEmailMismatch',
	'Unlink your current Google account first': 'googleAlreadyLinked',
	'This Google account is already linked': 'googleAlreadyLinked',
	'Set a password before unlinking Google': 'setPasswordBeforeUnlink',
	'Email registration is not configured': 'emailRegistrationUnavailable',
	'Email delivery is not configured': 'emailUnavailable',
	'Could not send email. Try again later.': 'emailUnavailable',
	'Google sign-in is not configured': 'googleUnavailable',
	'Password is too short': 'passwordTooShort',
	'Password is too long': 'passwordTooLong',
	'Password is too common or predictable': 'passwordTooCommon'
};

export function authError(cause: unknown, language: Locale, fallback: TranslationKey): string {
	if (cause instanceof ApiError) {
		if (cause.status === 429) return t(language, 'tooManyRequests');
		const key = messages[cause.message];
		if (key) return t(language, key);
		return t(language, fallback);
	}
	return cause instanceof Error ? cause.message : t(language, fallback);
}
