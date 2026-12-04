import nodemailer from 'nodemailer';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

export class MailUnavailableError extends Error {}

export type MailLanguage = 'es' | 'en';
export type AuthMailKind = 'verify-email' | 'reset-password';
export type VerificationMethod = 'email' | 'google' | 'existing';

function templatesDirectory(): string {
	return process.env.AUTH_EMAIL_TEMPLATES_DIR || join(process.cwd(), 'email-templates');
}

async function loadTemplate(
	name: string,
	language: MailLanguage
): Promise<{ subject: string; text: string }> {
	let template: string;
	try {
		template = await readFile(join(templatesDirectory(), language, `${name}.txt`), 'utf8');
	} catch {
		console.error('Authentication email template could not be read:', language, name);
		throw new MailUnavailableError('Authentication email template is unavailable');
	}
	const match = /^Subject: ([^\r\n]+)\r?\n\r?\n([\s\S]+)$/.exec(template);
	if (!match) {
		console.error('Authentication email template is invalid:', language, name);
		throw new MailUnavailableError('Authentication email template is invalid');
	}
	return { subject: match[1], text: match[2] };
}

async function loadSignature(): Promise<string> {
	try {
		return await readFile(join(templatesDirectory(), 'signature.html'), 'utf8');
	} catch {
		console.error('Authentication email signature template could not be read');
		throw new MailUnavailableError('Authentication email signature template is unavailable');
	}
}

export function mailLanguage(value: unknown, acceptLanguage: string | null): MailLanguage {
	if (value === 'es' || value === 'en') return value;
	const preferences = (acceptLanguage ?? '')
		.split(',')
		.map((part) => {
			const [tag, ...parameters] = part.trim().split(';');
			const qualityParameter = parameters
				.map((item) => item.trim())
				.find((item) => item.startsWith('q='));
			return {
				tag: tag.toLowerCase(),
				quality: qualityParameter === undefined ? 1 : Number(qualityParameter.slice(2))
			};
		})
		.filter(({ quality }) => quality > 0 && quality <= 1)
		.sort((a, b) => b.quality - a.quality);
	for (const { tag } of preferences) {
		if (tag === 'es' || tag.startsWith('es-')) return 'es';
		if (tag === 'en' || tag.startsWith('en-')) return 'en';
	}
	return 'es';
}

export async function renderAuthMail(
	kind: AuthMailKind,
	language: MailLanguage,
	verificationMethod: VerificationMethod,
	url: string
): Promise<{ subject: string; text: string }> {
	const name = kind === 'reset-password' ? 'reset-password' : `verify-email-${verificationMethod}`;
	const template = await loadTemplate(name, language);
	if (!template.text.includes('{{url}}')) {
		console.error('Authentication email template is invalid:', language, name);
		throw new MailUnavailableError('Authentication email template is invalid');
	}
	return {
		subject: template.subject,
		text: template.text.replaceAll('{{url}}', url).trimEnd() + '\n'
	};
}

export async function renderAccountDeletedMail(
	language: MailLanguage,
	contactEmail: string
): Promise<{ subject: string; text: string }> {
	const template = await loadTemplate('account-deleted', language);
	if (!template.text.includes('{{contactEmail}}')) {
		console.error('Authentication email template is invalid:', language, 'account-deleted');
		throw new MailUnavailableError('Authentication email template is invalid');
	}
	return {
		subject: template.subject,
		text: template.text.replaceAll('{{contactEmail}}', contactEmail).trimEnd() + '\n'
	};
}

export async function renderAccountSelfDeletedMail(
	language: MailLanguage,
	contactEmail: string
): Promise<{ subject: string; text: string }> {
	const template = await loadTemplate('account-self-deleted', language);
	if (!template.text.includes('{{contactEmail}}')) {
		console.error('Authentication email template is invalid:', language, 'account-self-deleted');
		throw new MailUnavailableError('Authentication email template is invalid');
	}
	return {
		subject: template.subject,
		text: template.text.replaceAll('{{contactEmail}}', contactEmail).trimEnd() + '\n'
	};
}

export async function renderWelcomeMail(
	language: MailLanguage,
	url: string
): Promise<{ subject: string; text: string }> {
	const template = await loadTemplate('welcome', language);
	if (!template.text.includes('{{url}}')) {
		console.error('Authentication email template is invalid:', language, 'welcome');
		throw new MailUnavailableError('Authentication email template is invalid');
	}
	return {
		subject: template.subject,
		text: template.text.replaceAll('{{url}}', url).trimEnd() + '\n'
	};
}

function escapeHtml(value: string): string {
	return value
		.replaceAll('&', '&amp;')
		.replaceAll('<', '&lt;')
		.replaceAll('>', '&gt;')
		.replaceAll('"', '&quot;');
}

function linkify(line: string): string {
	return line.replace(/https?:\/\/[^\s<>"']+/g, (match) => {
		const trail = /[.,!?]+$/.exec(match)?.[0] ?? '';
		const url = trail === '' ? match : match.slice(0, -trail.length);
		return `<a href="${url}">${url}</a>${trail}`;
	});
}

export async function renderMailHtml(text: string, origin: string): Promise<string> {
	const signature = (await loadSignature()).replaceAll('{{origin}}', origin);
	const paragraphs = text
		.replace(/\r\n/g, '\n')
		.trim()
		.split(/\n\s*\n+/)
		.map((paragraph) => {
			const lines = paragraph
				.split('\n')
				.map((line) => linkify(escapeHtml(line)))
				.join('<br />\n');
			return `<p style="margin: 0 0 12px">${lines}</p>`;
		})
		.join('\n');
	return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
</head>
<body style="margin: 0; font-family: Arial, Helvetica, sans-serif; font-size: 14px; line-height: 1.5; color: #041500">
${paragraphs}
${signature}
</body>
</html>`;
}

export function mailAvailable(): boolean {
	const port = Number(process.env.SMTP_PORT);
	return Boolean(
		process.env.SMTP_HOST &&
		Number.isInteger(port) &&
		port >= 1 &&
		port <= 65535 &&
		process.env.SMTP_USER &&
		process.env.SMTP_PASSWORD &&
		process.env.SMTP_FROM
	);
}

async function sendMail(to: string, subject: string, text: string, origin: string): Promise<void> {
	if (!mailAvailable()) throw new MailUnavailableError('Email delivery is not configured');
	const port = Number(process.env.SMTP_PORT);
	if (!Number.isInteger(port) || port < 1 || port > 65535) {
		throw new MailUnavailableError('SMTP_PORT must be a valid port');
	}
	const html = await renderMailHtml(text, origin);
	const secure = port === 465;
	const transport = nodemailer.createTransport({
		host: process.env.SMTP_HOST,
		port,
		secure,
		requireTLS: !secure,
		auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD }
	});
	try {
		await transport.sendMail({ from: process.env.SMTP_FROM, to, subject, text, html });
	} catch {
		console.error('Authentication email delivery failed');
		throw new MailUnavailableError('Could not send email. Try again later.');
	} finally {
		transport.close();
	}
}

export async function sendAuthMail(
	to: string,
	kind: AuthMailKind,
	token: string,
	origin: string,
	language: MailLanguage = 'es',
	verificationMethod: VerificationMethod = 'existing'
): Promise<void> {
	const url = new URL(kind === 'verify-email' ? '/verify-email' : '/reset-password', origin);
	url.searchParams.set('token', token);
	if (kind === 'verify-email') url.searchParams.set('method', verificationMethod);
	const { subject, text } = await renderAuthMail(
		kind,
		language,
		verificationMethod,
		url.toString()
	);
	await sendMail(to, subject, text, origin);
}

export async function sendAccountDeletedMail(
	to: string,
	language: MailLanguage,
	contactEmail: string,
	origin: string
): Promise<void> {
	const { subject, text } = await renderAccountDeletedMail(language, contactEmail);
	await sendMail(to, subject, text, origin);
}

export async function sendAccountSelfDeletedMail(
	to: string,
	language: MailLanguage,
	contactEmail: string,
	origin: string
): Promise<void> {
	const { subject, text } = await renderAccountSelfDeletedMail(language, contactEmail);
	await sendMail(to, subject, text, origin);
}

export async function sendWelcomeMail(
	to: string,
	origin: string,
	language: MailLanguage
): Promise<void> {
	const url = new URL('/app', origin);
	const { subject, text } = await renderWelcomeMail(language, url.toString());
	await sendMail(to, subject, text, origin);
}
