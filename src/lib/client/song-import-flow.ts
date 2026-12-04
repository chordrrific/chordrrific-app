import { request } from './api.js';
import { t, type Locale } from './i18n.js';
import { notify } from './notifications.js';
import type { FileImporterRegistration } from '#lib/core/provider.js';
import { importChordProFiles, prepareSongFile } from './song-import.js';

async function convertFile(providerId: string, file: File): Promise<string> {
	const form = new FormData();
	form.set('file', file, file.name);
	const response = await fetch(`/api/import/providers/${encodeURIComponent(providerId)}/convert`, {
		method: 'POST',
		body: form,
		headers: { Accept: 'application/json' }
	});
	const data: unknown = await response.json().catch(() => null);
	if (!response.ok) {
		const message =
			data && typeof data === 'object' && 'message' in data && typeof data.message === 'string'
				? data.message
				: `Provider conversion failed (${response.status})`;
		throw new Error(message);
	}
	if (!data || typeof data !== 'object' || !('content' in data) || typeof data.content !== 'string')
		throw new Error('Provider returned no ChordPro content');
	return data.content;
}

export async function importSongsWithReport(
	files: readonly File[],
	language: Locale
): Promise<string | null> {
	try {
		const providers = await request<FileImporterRegistration[]>('/api/import/providers').catch(
			(): FileImporterRegistration[] => []
		);
		const results = await importChordProFiles(
			files,
			(songs) => request<{ id: string; title: string }[]>('/api/songs/import', 'POST', { songs }),
			() => import('chordsheetjs'),
			(file, library) => prepareSongFile(file, library, providers, convertFile)
		);
		const imported = results.filter((result) => result.status === 'imported').length;
		const failed = results.length - imported;
		let lastSongId: string | null = null;
		for (const result of results) {
			if (result.status === 'imported' && result.songIds.length)
				lastSongId = result.songIds[result.songIds.length - 1];
		}
		const report = results
			.map((result) =>
				result.status === 'imported'
					? `${result.fileName} → ${result.titles.join(', ')}`
					: `${result.fileName}: ${result.error}`
			)
			.join('\n');
		const body = report.length > 20_000 ? `${report.slice(0, 19_999)}…` : report;
		await notify(
			failed ? 'error' : 'success',
			`${t(language, 'importedCount')}: ${imported} · ${t(language, 'failedCount')}: ${failed}`,
			body
		);
		return lastSongId;
	} catch (cause) {
		void notify(
			'error',
			t(language, 'importSummary'),
			cause instanceof Error ? cause.message : String(cause)
		);
		return null;
	}
}
