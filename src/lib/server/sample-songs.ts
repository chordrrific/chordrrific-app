import type { Dirent } from 'node:fs';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { prepareImportedChordPro } from '#lib/core/song-import.js';
import { db } from './db';
import { importPreparedSongs } from './song-import.js';

export async function importSampleSongs(ownerId: string): Promise<number> {
	const user = await db.user.findUnique({
		where: { id: ownerId },
		select: { preferredLocale: true }
	});
	const locale = user?.preferredLocale === 'en' ? 'en' : 'es';
	const root = process.env.SAMPLE_SONGS_DIR || join(process.cwd(), 'samples');
	const directory = join(root, locale);
	let entries: Dirent[];
	try {
		entries = await readdir(directory, { withFileTypes: true });
	} catch (cause) {
		if (cause && typeof cause === 'object' && 'code' in cause && cause.code === 'ENOENT') {
			return 0;
		}
		throw cause;
	}
	const files = entries
		.filter((entry) => entry.isFile() && entry.name.toLowerCase().endsWith('.chordpro'))
		.map((entry) => entry.name)
		.sort();
	let imported = 0;
	for (const name of files) {
		try {
			const content = await readFile(join(directory, name), 'utf8');
			const songs = prepareImportedChordPro(content, name.slice(0, -'.chordpro'.length));
			const created = await importPreparedSongs(ownerId, { songs });
			imported += created.length;
		} catch (cause) {
			console.error('Sample ChordPro file could not be imported:', name, cause);
		}
	}
	return imported;
}
