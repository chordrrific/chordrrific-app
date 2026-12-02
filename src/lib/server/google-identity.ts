import { error } from '@sveltejs/kit';
import { OAuth2Client } from 'google-auth-library';
import { cleanEmail } from '#lib/core/validation.js';

const googleClient = new OAuth2Client();

export interface GoogleIdentity {
	subject: string;
	email: string;
	verifiedByGoogle: boolean;
}

export async function verifyGoogleCredential(value: unknown): Promise<GoogleIdentity> {
	if (!process.env.GOOGLE_CLIENT_ID) error(503, 'Google sign-in is not configured');
	if (typeof value !== 'string' || value.length < 20 || value.length > 10_000) {
		error(401, 'Invalid Google credential');
	}
	try {
		const ticket = await googleClient.verifyIdToken({
			idToken: value,
			audience: process.env.GOOGLE_CLIENT_ID
		});
		const payload = ticket.getPayload();
		if (!payload?.sub || !payload.email) error(401, 'Invalid Google credential');
		const email = cleanEmail(payload.email);
		return {
			subject: payload.sub,
			email,
			verifiedByGoogle:
				payload.email_verified === true && (email.endsWith('@gmail.com') || Boolean(payload.hd))
		};
	} catch {
		error(401, 'Invalid Google credential');
	}
}
