import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
	mailLanguage,
	renderAccountDeletedMail,
	renderAuthMail,
	renderMailHtml,
	renderWelcomeMail,
	sendWelcomeMail,
	MailUnavailableError
} from './auth-mail';

const { sendMailMock } = vi.hoisted(() => ({
	sendMailMock: vi.fn((message: unknown) => Promise.resolve(message))
}));
vi.mock('nodemailer', () => ({
	default: {
		createTransport: () => ({ sendMail: sendMailMock, close: vi.fn() })
	}
}));

const previousTemplateDirectory = process.env.AUTH_EMAIL_TEMPLATES_DIR;
const previousSmtp = {
	SMTP_HOST: process.env.SMTP_HOST,
	SMTP_PORT: process.env.SMTP_PORT,
	SMTP_USER: process.env.SMTP_USER,
	SMTP_PASSWORD: process.env.SMTP_PASSWORD,
	SMTP_FROM: process.env.SMTP_FROM
};

afterEach(() => {
	if (previousTemplateDirectory === undefined) delete process.env.AUTH_EMAIL_TEMPLATES_DIR;
	else process.env.AUTH_EMAIL_TEMPLATES_DIR = previousTemplateDirectory;
	for (const [name, value] of Object.entries(previousSmtp)) {
		if (value === undefined) delete process.env[name];
		else process.env[name] = value;
	}
	sendMailMock.mockClear();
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

describe('authentication email HTML', () => {
	it('renders paragraphs, escaped markup and clickable links with the shared signature', async () => {
		const html = await renderMailHtml(
			'Línea con <b>etiquetas</b>:\nhttps://a.test/x?y=1&z=2\n\nSegundo párrafo.',
			'https://example.com'
		);
		expect(html).toContain('<p style="margin: 0 0 12px">');
		expect(html).toContain('Línea con &lt;b&gt;etiquetas&lt;/b&gt;:');
		expect(html).toContain(
			'<a href="https://a.test/x?y=1&amp;z=2">https://a.test/x?y=1&amp;z=2</a>'
		);
		expect(html).toContain('Segundo párrafo.');
		expect(html).toContain('Open-source songbook manager for ChordPro');
		expect(html).toContain('github.com/chordrrific/chordrrific-app');
		expect(html).not.toContain('{{origin}}');
	});

	it('expands the origin placeholder when the signature uses it', async () => {
		const directory = await mkdtemp(join(tmpdir(), 'chordrrific-mail-'));
		try {
			await writeFile(join(directory, 'signature.html'), '<img src="{{origin}}/logo.png" />');
			process.env.AUTH_EMAIL_TEMPLATES_DIR = directory;
			const html = await renderMailHtml('Hola', 'https://example.com');
			expect(html).toContain('src="https://example.com/logo.png"');
			expect(html).not.toContain('{{origin}}');
		} finally {
			await rm(directory, { recursive: true, force: true });
		}
	});

	it('fails when the signature template is missing', async () => {
		const directory = await mkdtemp(join(tmpdir(), 'chordrrific-mail-'));
		try {
			process.env.AUTH_EMAIL_TEMPLATES_DIR = directory;
			await expect(renderMailHtml('texto', 'https://example.com')).rejects.toBeInstanceOf(
				MailUnavailableError
			);
		} finally {
			await rm(directory, { recursive: true, force: true });
		}
	});

	it('accepts a signature without the origin placeholder', async () => {
		const directory = await mkdtemp(join(tmpdir(), 'chordrrific-mail-'));
		try {
			await writeFile(join(directory, 'signature.html'), '<div>Firma propia</div>');
			process.env.AUTH_EMAIL_TEMPLATES_DIR = directory;
			const html = await renderMailHtml('Hola', 'https://example.com');
			expect(html).toContain('<div>Firma propia</div>');
			expect(html).toContain('<p style="margin: 0 0 12px">Hola</p>');
		} finally {
			await rm(directory, { recursive: true, force: true });
		}
	});

	it('sends every message as text plus HTML containing the signature', async () => {
		process.env.SMTP_HOST = 'smtp.example.test';
		process.env.SMTP_PORT = '587';
		process.env.SMTP_USER = 'user';
		process.env.SMTP_PASSWORD = 'pass';
		process.env.SMTP_FROM = 'Chordrrific <no-reply@example.test>';
		await sendWelcomeMail('to@example.test', 'https://example.com', 'en');
		expect(sendMailMock).toHaveBeenCalledWith(
			expect.objectContaining({
				to: 'to@example.test',
				text: expect.stringContaining('https://example.com/app'),
				html: expect.stringContaining('Open-source songbook manager for ChordPro')
			})
		);
		expect(sendMailMock).toHaveBeenCalledWith(
			expect.objectContaining({
				html: expect.stringContaining('github.com/chordrrific/chordrrific-app')
			})
		);
	});
});
