import { ValidationError } from './validation.js';

export interface ProviderFormat {
	id: string;
	extensions: string[];
	mediaTypes: string[];
}

export interface Provider {
	id: string;
	name: string;
}

export interface ImporterProvider extends Provider {
	outputFormat: 'chordpro';
}

export interface FileImporterProvider extends ImporterProvider {
	formats: ProviderFormat[];
}

export type FileImporterRegistration = FileImporterProvider;

export interface ProviderView extends FileImporterProvider {
	baseUrl: string;
	enabled: boolean;
	position: number;
	available: boolean;
}

function record(value: unknown): Record<string, unknown> {
	if (!value || typeof value !== 'object' || Array.isArray(value)) {
		throw new ValidationError('Invalid provider response');
	}
	return value as Record<string, unknown>;
}

function supportsVersion(value: unknown): boolean {
	const versions = record(value).versions;
	return Array.isArray(versions) && versions.includes(0);
}

export function parseDiscovery(value: unknown): { name: string; fileImporter: boolean } {
	const discovery = record(value);
	if (typeof discovery.name !== 'string' || !discovery.name.trim() || discovery.name.length > 160)
		throw new ValidationError('Provider discovery has no valid name');
	if (!supportsVersion(discovery.auth))
		throw new ValidationError('Provider does not support authentication v0');
	const types = record(discovery.types);
	const importer = types.importer;
	const fileImporter =
		importer !== undefined &&
		supportsVersion(importer) &&
		record(importer).file !== undefined &&
		supportsVersion(record(importer).file);
	return { name: discovery.name.trim(), fileImporter };
}

export function parseFormats(value: unknown): ProviderFormat[] {
	const formats = record(value).formats;
	if (!Array.isArray(formats) || formats.length > 50)
		throw new ValidationError('Invalid provider format list');
	const result = formats.map((value): ProviderFormat => {
		const format = record(value);
		if (typeof format.id !== 'string' || !/^[a-z0-9_-]{1,40}$/.test(format.id))
			throw new ValidationError('Invalid provider format identifier');
		if (
			!Array.isArray(format.extensions) ||
			format.extensions.length === 0 ||
			format.extensions.length > 30 ||
			!format.extensions.every(
				(extension) =>
					typeof extension === 'string' &&
					extension.length <= 32 &&
					/^\.[a-z0-9]+(?:\.[a-z0-9]+)*$/.test(extension)
			)
		)
			throw new ValidationError('Invalid provider extensions');
		if (
			!Array.isArray(format.mediaTypes) ||
			format.mediaTypes.length > 30 ||
			!format.mediaTypes.every(
				(mediaType) =>
					typeof mediaType === 'string' && /^[a-z0-9.+-]+\/[a-z0-9.+-]+$/.test(mediaType)
			)
		)
			throw new ValidationError('Invalid provider media types');
		return {
			id: format.id,
			extensions: [...new Set(format.extensions as string[])],
			mediaTypes: [...new Set(format.mediaTypes as string[])]
		};
	});
	if (new Set(result.map((format) => format.id)).size !== result.length)
		throw new ValidationError('Duplicate provider format identifier');
	return result;
}

export function parseConversion(value: unknown): string {
	const response = record(value);
	if (
		typeof response.content !== 'string' ||
		!response.content.trim() ||
		response.content.length > 200_000 ||
		/(?:^|\n)\s*\{new_song(?:\s*:[^}]*)?\}\s*(?:\n|$)/i.test(response.content)
	)
		throw new ValidationError('Provider returned invalid single-song ChordPro');
	return response.content;
}

export function matchingProviders(
	fileName: string,
	providers: readonly FileImporterRegistration[]
): FileImporterRegistration[] {
	const lowerName = fileName.toLowerCase();
	return providers.filter((provider) =>
		provider.formats.some((format) =>
			format.extensions.some((extension) => lowerName.endsWith(extension))
		)
	);
}
