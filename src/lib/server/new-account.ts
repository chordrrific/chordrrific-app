import { sendWelcomeMail, type MailLanguage } from './auth-mail.js';
import { importSampleSongs } from './sample-songs.js';

export async function completeNewAccount(
	userId: string,
	email: string,
	origin: string,
	language: MailLanguage
): Promise<void> {
	try {
		await importSampleSongs(userId);
	} catch (cause) {
		console.error('Sample songs could not be imported for a new account:', cause);
	}
	try {
		await sendWelcomeMail(email, origin, language);
	} catch (cause) {
		console.error('Welcome email could not be sent:', cause);
	}
}
