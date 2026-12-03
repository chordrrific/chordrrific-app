import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
	mailLanguage,
	renderAccountDeletedMail,
	renderAuthMail,
	renderWelcomeMail
} from './auth-mail';

const previousTemplateDirectory = process.env.AUTH_EMAIL_TEMPLATES_DIR;

afterEach(() => {
	if (previousTemplateDirectory === undefined) delete process.env.AUTH_EMAIL_TEMPLATES_DIR;
	else process.env.AUTH_EMAIL_TEMPLATES_DIR = previousTemplateDirectory;
});

describe('authentication email templates', () => {
	it('uses the selected language before browser preferences', () => {
		expect(mailLanguage('en', 'es-ES,es;q=0.9')).toBe('en');
		expect(mailLanguage(undefined, 'en-US,en;q=0.9,es;q=0.8')).toBe('en');
		expect(mailLanguage(undefined, 'es;q=0,en;q=0.8')).toBe('en');
		expect(mailLanguage(undefined, null)).toBe('es');
	});

	it('renders every shipped template in Spanish and English with its link', async () => {
		const url = 'https://example.com/verify-email?token=abc&method=email';
		for (const language of ['es', 'en'] as const) {
			for (const method of ['email', 'google', 'existing'] as const) {
				const message = await renderAuthMail('verify-email', language, method, url);
				expect(message.subject.length).toBeGreaterThan(0);
				expect(message.text).toContain(url);
				expect(message.text).not.toContain('{{url}}');
			}
			const reset = await renderAuthMail('reset-password', language, 'existing', url);
			expect(reset.text).toContain(url);
			const deleted = await renderAccountDeletedMail(language, 'admin@example.com');
			expect(deleted.text).toContain('admin@example.com');
			expect(deleted.text).not.toContain('{{contactEmail}}');
			const welcome = await renderWelcomeMail(language, 'https://example.com/app');
			expect(welcome.text).toContain('https://example.com/app');
			expect(welcome.text).not.toContain('{{url}}');
		}
	});

	it('uses edits to a custom template on the next message', async () => {
		const directory = await mkdtemp(join(tmpdir(), 'chordrrific-mail-'));
		try {
			await mkdir(join(directory, 'es'));
			process.env.AUTH_EMAIL_TEMPLATES_DIR = directory;
			const path = join(directory, 'es', 'reset-password.txt');
			await writeFile(path, 'Subject: Primero\n\nEnlace: {{url}}\n');
			expect(
				(await renderAuthMail('reset-password', 'es', 'existing', 'https://a.test')).subject
			).toBe('Primero');
			await writeFile(path, 'Subject: Segundo\n\nNuevo enlace: {{url}}\n');
			expect(
				(await renderAuthMail('reset-password', 'es', 'existing', 'https://a.test')).subject
			).toBe('Segundo');
		} finally {
			await rm(directory, { recursive: true, force: true });
		}
	});
});
