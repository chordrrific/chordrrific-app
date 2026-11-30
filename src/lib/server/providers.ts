import { ValidationError } from '#lib/core/validation.js';
import {
	parseFormats,
	type FileImporterRegistration,
	type ProviderView
} from '#lib/core/provider.js';
import { db } from './db.js';
import { decryptProviderToken, encryptProviderToken } from './provider-crypto.js';
import {
	checkProviderHealth,
	convertWithProvider,
	inspectFileImporter,
	normalizeProviderUrl
} from './provider-client.js';

function view(
	provider: {
		id: string;
		name: string;
		baseUrl: string;
		enabled: boolean;
		position: number;
		formatsJson: string;
	},
	available: boolean
): ProviderView {
	return {
		id: provider.id,
		name: provider.name,
		outputFormat: 'chordpro',
		baseUrl: provider.baseUrl,
		enabled: provider.enabled,
		position: provider.position,
		available,
		formats: parseFormats(JSON.parse(provider.formatsJson))
	};
}

async function available(provider: { baseUrl: string; tokenCiphertext: string }): Promise<boolean> {
	try {
		return await checkProviderHealth(
			provider.baseUrl,
			decryptProviderToken(provider.tokenCiphertext)
		);
	} catch {
		return false;
	}
}

export async function listProviders(): Promise<ProviderView[]> {
	const providers = await db.provider.findMany({ orderBy: [{ position: 'asc' }, { id: 'asc' }] });
	return Promise.all(providers.map(async (provider) => view(provider, await available(provider))));
}

export async function listEnabledFileImporters(): Promise<FileImporterRegistration[]> {
	const providers = await db.provider.findMany({
		where: { enabled: true },
		orderBy: [{ position: 'asc' }, { id: 'asc' }]
	});
	return (
		await Promise.all(providers.map(async (provider) => view(provider, await available(provider))))
	)
		.filter((provider) => provider.available)
		.map(({ id, name, formats, outputFormat }) => ({ id, name, formats, outputFormat }));
}

export async function refreshProviderStatus(id: string): Promise<{ available: boolean }> {
	const provider = await db.provider.findUnique({ where: { id } });
	if (!provider) throw new ValidationError('Provider not found');
	return { available: await available(provider) };
}

export async function createProvider(input: Record<string, unknown>): Promise<ProviderView> {
	const baseUrl = normalizeProviderUrl(input.baseUrl);
	const token = cleanToken(input.token);
	const tokenCiphertext = encryptProviderToken(token);
	const inspected = await inspectFileImporter(baseUrl, token);
	const count = await db.provider.count();
	const provider = await db.provider.create({
		data: {
			name: inspected.name,
			baseUrl,
			tokenCiphertext,
			formatsJson: JSON.stringify({ formats: inspected.formats }),
			position: count
		}
	});
	return view(provider, await available(provider));
}

function cleanToken(value: unknown): string {
	if (typeof value !== 'string' || !value.trim() || value.length > 4096 || /[\r\n]/.test(value))
		throw new ValidationError('Provider token is required (1–4096 characters)');
	return value.trim();
}

export async function updateProvider(
	id: string,
	input: Record<string, unknown>
): Promise<ProviderView> {
	const current = await db.provider.findUnique({ where: { id } });
	if (!current) throw new ValidationError('Provider not found');
	const enabled = input.enabled;
	if (enabled !== undefined && typeof enabled !== 'boolean')
		throw new ValidationError('Enabled must be a boolean');
	const baseUrl =
		input.baseUrl === undefined ? current.baseUrl : normalizeProviderUrl(input.baseUrl);
	const token =
		input.token === undefined
			? decryptProviderToken(current.tokenCiphertext)
			: cleanToken(input.token);
	const refreshConnection = input.baseUrl !== undefined || input.token !== undefined;
	const inspected = refreshConnection ? await inspectFileImporter(baseUrl, token) : null;
	const provider = await db.provider.update({
		where: { id },
		data: {
			baseUrl,
			enabled: enabled ?? current.enabled,
			...(inspected
				? {
						name: inspected.name,
						formatsJson: JSON.stringify({ formats: inspected.formats }),
						tokenCiphertext: encryptProviderToken(token)
					}
				: {})
		}
	});
	return view(provider, await available(provider));
}

export async function deleteProvider(id: string): Promise<void> {
	const current = await db.provider.findUnique({ where: { id } });
	if (!current) throw new ValidationError('Provider not found');
	await db.$transaction(async (tx) => {
		await tx.provider.delete({ where: { id } });
		await tx.provider.updateMany({
			where: { position: { gt: current.position } },
			data: { position: { decrement: 1 } }
		});
	});
}

export async function reorderProviders(ids: unknown): Promise<ProviderView[]> {
	if (!Array.isArray(ids) || !ids.every((id) => typeof id === 'string'))
		throw new ValidationError('Expected an ordered list of provider IDs');
	const current = await db.provider.findMany({ select: { id: true } });
	if (
		ids.length !== current.length ||
		new Set(ids).size !== ids.length ||
		current.some((provider) => !ids.includes(provider.id))
	)
		throw new ValidationError('Provider order must include every provider exactly once');
	await db.$transaction(
		ids.map((id, position) => db.provider.update({ where: { id }, data: { position } }))
	);
	return listProviders();
}

export async function convertProviderFile(id: string, file: File): Promise<string> {
	const provider = await db.provider.findUnique({ where: { id } });
	if (!provider || !provider.enabled) throw new ValidationError('Provider unavailable');
	if (!file.name || file.size === 0 || file.size > 20_000_000)
		throw new ValidationError('File must be between 1 byte and 20 MB');
	const formats = parseFormats(JSON.parse(provider.formatsJson));
	if (
		!formats.some((format) =>
			format.extensions.some((extension) => file.name.toLowerCase().endsWith(extension))
		)
	)
		throw new ValidationError('Provider does not support this file extension');
	if (!(await available(provider))) throw new ValidationError('Provider unavailable');
	return convertWithProvider(
		provider.baseUrl,
		decryptProviderToken(provider.tokenCiphertext),
		file
	);
}
