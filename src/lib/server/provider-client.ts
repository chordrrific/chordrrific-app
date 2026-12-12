import { ValidationError } from '#lib/core/validation.js';
import {
	parseConversion,
	parseDiscovery,
	parseFormats,
	type ProviderFormat
} from '#lib/core/provider.js';

const requestTimeout = 60_000;
const healthTimeout = 3_000;
const responseLimit = 1_000_000;

export function normalizeProviderUrl(value: unknown): string {
	if (typeof value !== 'string' || value.length > 2048)
		throw new ValidationError('Invalid provider URL');
	let url: URL;
	try {
		url = new URL(value.trim());
	} catch {
		throw new ValidationError('Invalid provider URL');
	}
	if (
		!['http:', 'https:'].includes(url.protocol) ||
		!url.hostname ||
		url.username ||
		url.password ||
		url.search ||
		url.hash
	)
		throw new ValidationError(
			'Provider URL must be an HTTP(S) base URL without credentials or query'
		);
	return url.toString().replace(/\/+$/, '');
}

function endpoint(baseUrl: string, path: string): string {
	return `${baseUrl}/${path.replace(/^\/+/, '')}`;
}

async function readLimitedJson(response: Response): Promise<unknown> {
	const reader = response.body?.getReader();
	if (!reader) throw new ValidationError('Provider returned an empty response');
	const chunks: Uint8Array[] = [];
	let length = 0;
	try {
		while (true) {
			const { done, value } = await reader.read();
			if (done) break;
			length += value.byteLength;
			if (length > responseLimit) throw new ValidationError('Provider response is too large');
			chunks.push(value);
		}
	} finally {
		reader.releaseLock();
	}
	try {
		return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)));
	} catch {
		throw new ValidationError('Provider returned invalid JSON');
	}
}

async function callProvider(
	baseUrl: string,
	path: string,
	token?: string,
	file?: File,
	timeout = requestTimeout
): Promise<Response> {
	const body = file ? new FormData() : undefined;
	if (body && file) body.set('file', file, file.name);
	let response: Response;
	try {
		response = await fetch(endpoint(baseUrl, path), {
			method: file ? 'POST' : 'GET',
			redirect: 'error',
			signal: AbortSignal.timeout(timeout),
			headers: {
				Accept: 'application/json',
				...(token ? { Authorization: `Bearer ${token}` } : {})
			},
			body
		});
	} catch {
		throw new ValidationError('Provider is unavailable or timed out');
	}
	if (!response.ok) throw new ValidationError(`Provider request failed (${response.status})`);
	return response;
}

export async function fetchProviderFormats(
	baseUrl: string,
	token: string
): Promise<ProviderFormat[]> {
	return parseFormats(
		await readLimitedJson(
			await callProvider(baseUrl, 'api/importer/file/v0/formats', token, undefined, healthTimeout)
		)
	);
}

export async function inspectFileImporter(baseUrl: string, token: string) {
	const discovery = parseDiscovery(await readLimitedJson(await callProvider(baseUrl, 'api')));
	if (!discovery.fileImporter)
		throw new ValidationError('Provider does not support file importer v0');
	const auth = await callProvider(baseUrl, 'api/auth/v0', token);
	if (auth.status !== 204) throw new ValidationError('Provider auth check must return 204');
	const formats = await fetchProviderFormats(baseUrl, token);
	if (!formats.length) throw new ValidationError('Provider has no supported file formats');
	return { name: discovery.name, formats };
}

async function healthStatus(baseUrl: string, token: string, path: string): Promise<number | null> {
	try {
		const response = await fetch(endpoint(baseUrl, path), {
			method: 'GET',
			redirect: 'error',
			signal: AbortSignal.timeout(healthTimeout),
			headers: { Authorization: `Bearer ${token}` }
		});
		return response.status;
	} catch {
		return null;
	}
}

export async function checkProviderHealth(baseUrl: string, token: string): Promise<boolean> {
	const status = await healthStatus(baseUrl, token, 'api/health/v0');
	if (status === 204) return true;
	if (status === 404) return (await healthStatus(baseUrl, token, 'api/auth/v0')) === 204;
	return false;
}

export async function convertWithProvider(
	baseUrl: string,
	token: string,
	file: File
): Promise<string> {
	return parseConversion(
		await readLimitedJson(await callProvider(baseUrl, 'api/importer/file/v0/convert', token, file))
	);
}
