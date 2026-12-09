import { cleanSongContent, ValidationError } from '#lib/core/validation.js';
import { titleFromChordPro } from '#lib/core/song-title.js';
import { formatChordPro } from '#lib/core/chordpro-format.js';
import { cleanSharedCollection, type SharedCollection } from '#lib/core/song-sharing.js';
import {
	stripTransferMetadata,
	utcSeconds,
	type TransferDates
} from '#lib/core/song-transfer-metadata.js';
import { cleanText } from '#lib/core/validation.js';
import { db } from './db.js';
import { createSongInTransaction } from './catalog.js';

interface PreparedSong {
	content: string;
	title: string;
	collections: SharedCollection[];
	tags: string[];
	dates: TransferDates;
}

function cleanPreparedSong(value: unknown): PreparedSong {
	if (!value || typeof value !== 'object' || Array.isArray(value)) {
		throw new ValidationError('Each imported song must be an object');
	}
	const input = value as Record<string, unknown>;
	const source = stripTransferMetadata(cleanSongContent(input.content));
	const content = formatChordPro(cleanSongContent(source.content));
	const title = titleFromChordPro(content);
	const tags = source.tags.map((name) => {
		const tag = cleanText(name, 'Tag', 60);
		if (/[{}\r\n]/.test(tag)) throw new ValidationError('Invalid tag directive');
		return tag;
	});
	if (!Array.isArray(input.collections)) {
		throw new ValidationError('Song collections must be a list');
	}
	const collections = input.collections.map((collection): SharedCollection => {
		if (!collection || typeof collection !== 'object' || Array.isArray(collection)) {
			throw new ValidationError('Collection metadata must be an object');
		}
		const entry = collection as Record<string, unknown>;
		return cleanSharedCollection({ name: entry.name as string, order: entry.order as number });
	});
	if (new Set(collections.map((item) => item.name)).size !== collections.length) {
		throw new ValidationError('Duplicate collection metadata for a song');
	}
	return { content, title, collections, tags, dates: source.dates };
}

export async function importPreparedSongs(ownerId: string, input: Record<string, unknown>) {
	if (!Array.isArray(input.songs) || input.songs.length === 0 || input.songs.length > 500) {
		throw new ValidationError('Import must contain 1–500 songs');
	}
	const prepared = input.songs.map(cleanPreparedSong);
	const preferences = await db.user.findUniqueOrThrow({
		where: { id: ownerId },
		select: {
			preserveCreationDate: true,
			preserveModificationDate: true,
			preserveImportationDate: true
		}
	});
	const batchTime = new Date(utcSeconds(new Date()));
	return db.$transaction(async (tx) => {
		const created: { id: string; title: string }[] = [];
		for (const song of prepared) {
			created.push(
				await createSongInTransaction(tx, ownerId, song.content, song.title, {
					tags: song.tags,
					createdAt: new Date(
						preferences.preserveCreationDate && song.dates.creationDate
							? song.dates.creationDate
							: batchTime
					),
					updatedAt: new Date(
						preferences.preserveModificationDate && song.dates.modificationDate
							? song.dates.modificationDate
							: batchTime
					),
					importedAt: new Date(
						preferences.preserveImportationDate && song.dates.importationDate
							? song.dates.importationDate
							: batchTime
					)
				})
			);
		}
		const byCollection = new Map<
			string,
			{ songId: string; order: number; sourceIndex: number }[]
		>();
		for (const [sourceIndex, song] of prepared.entries()) {
			for (const collection of song.collections) {
				const links = byCollection.get(collection.name) ?? [];
				links.push({ songId: created[sourceIndex].id, order: collection.order, sourceIndex });
				byCollection.set(collection.name, links);
			}
		}
		for (const [name, links] of byCollection) {
			const collection = await tx.collection.upsert({
				where: { ownerId_name: { ownerId, name } },
				create: { ownerId, name },
				update: {}
			});
			const current = await tx.collectionSong.aggregate({
				where: { collectionId: collection.id },
				_max: { position: true }
			});
			const start = (current._max.position ?? -1) + 1;
			links.sort((a, b) => a.order - b.order || a.sourceIndex - b.sourceIndex);
			await tx.collectionSong.createMany({
				data: links.map((link, index) => ({
					collectionId: collection.id,
					songId: link.songId,
					position: start + index
				}))
			});
		}
		return created.map((song) => ({ id: song.id, title: song.title }));
	});
}
