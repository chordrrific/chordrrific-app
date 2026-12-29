import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';
import { db } from '../../src/lib/server/db';
import {
	convertProviderFile,
	createProvider,
	deleteProvider,
	listEnabledFileImporters,
	listProviders,
	refreshProviderStatus,
	reorderProviders,
	updateProvider
} from '../../src/lib/server/providers';

const oldKey = process.env.PROVIDER_ENCRYPTION_KEY;
afterEach(() => {
	vi.unstubAllGlobals();
	if (oldKey === undefined) delete process.env.PROVIDER_ENCRYPTION_KEY;
	else process.env.PROVIDER_ENCRYPTION_KEY = oldKey;
});
afterAll(async () => {
	await db.$disconnect();
});

describe('global file importers in SQLite', () => {
	it('registers, encrypts, orders, disables and converts without exposing tokens', async () => {
		process.env.PROVIDER_ENCRYPTION_KEY = Buffer.alloc(32, 5).toString('base64');
		let firstAvailable = true;
		let documentAvailable = true;
		let formatsAvailable = true;
		const pdfFormat = { id: 'pdf', extensions: ['.pdf'], mediaTypes: ['application/pdf'] };
		const docxFormat = {
			id: 'docx',
			extensions: ['.docx'],
			mediaTypes: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document']
		};
		const requests: { path: string; authorization: string | null }[] = [];
		vi.stubGlobal('fetch', async (input: string, init?: RequestInit) => {
			const url = new URL(input);
			const headers = new Headers(init?.headers);
			requests.push({ path: url.pathname, authorization: headers.get('Authorization') });
			if (url.pathname.endsWith('/api')) {
				return Response.json({
					name: 'PDF service',
					auth: { versions: [0] },
					types: { importer: { versions: [0], file: { versions: [0] } } }
				});
			}
			if (url.pathname.endsWith('/api/auth/v0')) return new Response(null, { status: 204 });
			if (url.pathname.endsWith('/api/health/v0')) {
				if (url.hostname === 'converter-two.test') return new Response(null, { status: 404 });
				return new Response(null, { status: firstAvailable ? 204 : 503 });
			}
			if (url.pathname.endsWith('/api/importer/file/v0/formats')) {
				if (url.hostname === 'converter-one.test' && !formatsAvailable)
					return new Response(null, { status: 503 });
				return Response.json({
					formats:
						url.hostname === 'converter-one.test' && documentAvailable
							? [pdfFormat, docxFormat]
							: [pdfFormat]
				});
			}
			if (url.pathname.endsWith('/api/importer/file/v0/convert')) {
				const form = init?.body as FormData;
				expect(['example.pdf', 'example.docx']).toContain((form.get('file') as File).name);
				return Response.json({ content: '{title: Converted}\n[C]Lyrics' });
			}
			return new Response(null, { status: 404 });
		});

		const first = await createProvider({
			baseUrl: 'http://converter-one.test/base',
			token: 'one-token'
		});
		const second = await createProvider({
			baseUrl: 'http://converter-two.test/base',
			token: 'two-token'
		});
		expect(requests[0]).toEqual({ path: '/base/api', authorization: null });
		expect(requests[1]).toEqual({ path: '/base/api/auth/v0', authorization: 'Bearer one-token' });
		expect(JSON.stringify(await listProviders())).not.toContain('one-token');
		expect(
			(await db.provider.findUniqueOrThrow({ where: { id: first.id } })).tokenCiphertext
		).not.toContain('one-token');
		expect((await listEnabledFileImporters()).map((provider) => provider.id)).toEqual([
			first.id,
			second.id
		]);
		expect((await listEnabledFileImporters())[0].formats).toEqual([pdfFormat, docxFormat]);
		documentAvailable = false;
		expect((await listEnabledFileImporters())[0].formats).toEqual([pdfFormat]);
		expect((await listProviders())[0].formats).toEqual([pdfFormat]);
		expect(await refreshProviderStatus(first.id)).toEqual({
			available: true,
			formats: [pdfFormat]
		});
		await expect(convertProviderFile(first.id, new File(['docx'], 'example.docx'))).rejects.toThrow(
			'Provider does not support this file extension'
		);
		expect(await convertProviderFile(first.id, new File(['pdf'], 'example.pdf'))).toBe(
			'{title: Converted}\n[C]Lyrics'
		);
		documentAvailable = true;
		expect((await listEnabledFileImporters())[0].formats).toEqual([pdfFormat, docxFormat]);
		expect(await convertProviderFile(first.id, new File(['docx'], 'example.docx'))).toBe(
			'{title: Converted}\n[C]Lyrics'
		);
		formatsAvailable = false;
		expect((await listEnabledFileImporters()).map((provider) => provider.id)).toEqual([second.id]);
		await expect(convertProviderFile(first.id, new File(['pdf'], 'example.pdf'))).rejects.toThrow(
			'Provider unavailable'
		);
		formatsAvailable = true;
		expect((await reorderProviders([second.id, first.id])).map((provider) => provider.id)).toEqual([
			second.id,
			first.id
		]);
		firstAvailable = false;
		expect(await refreshProviderStatus(first.id)).toEqual({
			available: false,
			formats: [pdfFormat, docxFormat]
		});
		expect((await listEnabledFileImporters()).map((provider) => provider.id)).toEqual([second.id]);
		await expect(convertProviderFile(first.id, new File(['pdf'], 'example.pdf'))).rejects.toThrow(
			'Provider unavailable'
		);
		firstAvailable = true;
		expect(await refreshProviderStatus(first.id)).toEqual({
			available: true,
			formats: [pdfFormat, docxFormat]
		});
		expect((await listEnabledFileImporters()).map((provider) => provider.id)).toEqual([
			second.id,
			first.id
		]);
		expect(
			await convertProviderFile(
				first.id,
				new File(['pdf'], 'example.pdf', { type: 'application/pdf' })
			)
		).toBe('{title: Converted}\n[C]Lyrics');
		await updateProvider(second.id, { enabled: false });
		expect((await listEnabledFileImporters()).map((provider) => provider.id)).toEqual([first.id]);
		await expect(convertProviderFile(second.id, new File(['pdf'], 'example.pdf'))).rejects.toThrow(
			'Provider unavailable'
		);
		await deleteProvider(first.id);
		expect((await listProviders()).map(({ id, position }) => [id, position])).toEqual([
			[second.id, 0]
		]);
		await deleteProvider(second.id);
	});

	it('passes through a conversion that contains several songs', async () => {
		process.env.PROVIDER_ENCRYPTION_KEY = Buffer.alloc(32, 6).toString('base64');
		const several = '{title: Una}\n[C]A\n\n{new_song: Coro}\n\n{title: Dos}\n[D]B';
		vi.stubGlobal('fetch', async (input: string) => {
			const url = new URL(input);
			if (url.pathname.endsWith('/api'))
				return Response.json({
					name: 'Multi',
					auth: { versions: [0] },
					types: { importer: { versions: [0], file: { versions: [0] } } }
				});
			if (url.pathname.endsWith('/api/auth/v0')) return new Response(null, { status: 204 });
			if (url.pathname.endsWith('/api/health/v0')) return new Response(null, { status: 204 });
			if (url.pathname.endsWith('/api/importer/file/v0/formats'))
				return Response.json({
					formats: [{ id: 'pdf', extensions: ['.pdf'], mediaTypes: ['application/pdf'] }]
				});
			if (url.pathname.endsWith('/api/importer/file/v0/convert'))
				return Response.json({ content: several });
			return new Response(null, { status: 404 });
		});
		const provider = await createProvider({ baseUrl: 'http://multi.test', token: 'multi-token' });
		expect(await convertProviderFile(provider.id, new File(['pdf'], 'songs.pdf'))).toBe(several);
		await deleteProvider(provider.id);
	});

	it('rejects conversion responses above the size limits', async () => {
		process.env.PROVIDER_ENCRYPTION_KEY = Buffer.alloc(32, 8).toString('base64');
		let content = '';
		vi.stubGlobal('fetch', async (input: string) => {
			const url = new URL(input);
			if (url.pathname.endsWith('/api'))
				return Response.json({
					name: 'Limits',
					auth: { versions: [0] },
					types: { importer: { versions: [0], file: { versions: [0] } } }
				});
			if (url.pathname.endsWith('/api/auth/v0')) return new Response(null, { status: 204 });
			if (url.pathname.endsWith('/api/health/v0')) return new Response(null, { status: 204 });
			if (url.pathname.endsWith('/api/importer/file/v0/formats'))
				return Response.json({
					formats: [{ id: 'pdf', extensions: ['.pdf'], mediaTypes: ['application/pdf'] }]
				});
			if (url.pathname.endsWith('/api/importer/file/v0/convert')) return Response.json({ content });
			return new Response(null, { status: 404 });
		});
		const provider = await createProvider({ baseUrl: 'http://limits.test', token: 'limits-token' });
		const file = new File(['pdf'], 'songs.pdf');

		content = 'a'.repeat(1_500_000);
		expect(await convertProviderFile(provider.id, file)).toBe(content);

		content = 'a'.repeat(4_000_001);
		await expect(convertProviderFile(provider.id, file)).rejects.toThrow(
			'Provider returned invalid ChordPro'
		);

		content = 'a'.repeat(8_000_001);
		await expect(convertProviderFile(provider.id, file)).rejects.toThrow(
			'Provider response is too large'
		);
		await deleteProvider(provider.id);
	});
});
