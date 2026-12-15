import { cleanIds, cleanText, ValidationError } from '#lib/core/validation.js';
import type { Prisma } from './generated/prisma/client';
import { db } from './db.js';
import { syncSongTags } from './catalog.js';

interface Changes {
	add: string[];
	remove: string[];
}

function key(name: string): string {
	return name.toLocaleLowerCase();
}

function cleanNames(value: unknown, label: string, maxLength: number): string[] {
	if (!Array.isArray(value) || value.length > 500) {
		throw new ValidationError(`${label} must be a list of at most 500 names`);
	}
	const seen = new Set<string>();
	return value.flatMap((entry) => {
		const name = cleanText(entry, label, maxLength);
		const normalized = key(name);
		if (seen.has(normalized)) return [];
		seen.add(normalized);
		return [name];
	});
}

function cleanChanges(value: unknown, label: string, maxLength: number): Changes {
	if (!value || typeof value !== 'object' || Array.isArray(value)) {
		throw new ValidationError(`${label} changes are required`);
	}
	const input = value as Record<string, unknown>;
	const add = cleanNames(input.add, `${label} to add`, maxLength);
	const remove = cleanNames(input.remove, `${label} to remove`, maxLength);
	const removed = new Set(remove.map(key));
	if (add.some((name) => removed.has(key(name)))) {
		throw new ValidationError(`${label} cannot be added and removed together`);
	}
	return { add, remove };
}

async function writeCollection(
	tx: Prisma.TransactionClient,
	collectionId: string,
	songIds: readonly string[]
) {
	const previous = await tx.collectionSong.findMany({ where: { collectionId } });
	const existing = new Set(previous.map((link) => link.songId));
	await tx.collectionSong.deleteMany({
		where: { collectionId, songId: { notIn: [...songIds] } }
	});
	for (const [position, songId] of songIds.entries()) {
		if (existing.has(songId)) {
			await tx.collectionSong.update({
				where: { collectionId_songId: { collectionId, songId } },
				data: { position }
			});
		} else {
			await tx.collectionSong.create({ data: { collectionId, songId, position } });
		}
	}
	if (!songIds.length) {
		await tx.collection.delete({ where: { id: collectionId } });
	}
}

export async function classifySongs(
	ownerId: string,
	input: Record<string, unknown>
): Promise<void> {
	const songIds = cleanIds(input.songIds, 'songIds');
	if (!songIds.length || songIds.length > 500) {
		throw new ValidationError('Classify 1–500 songs at a time');
	}
	const tags = cleanChanges(input.tags, 'Tags', 60);
	const collections = cleanChanges(input.collections, 'Collections', 100);
	const targets = new Set(songIds);
	await db.$transaction(async (tx) => {
		const ownedSongs = await tx.song.findMany({
			where: { ownerId, id: { in: songIds } },
			select: { id: true, tags: { include: { tag: true } } }
		});
		if (ownedSongs.length !== songIds.length) {
			throw new ValidationError('All songs must belong to your account');
		}

		if (tags.add.length || tags.remove.length) {
			const knownTags = await tx.tag.findMany({ where: { ownerId }, select: { name: true } });
			const canonical = new Map(knownTags.map((tag) => [key(tag.name), tag.name]));
			const toAdd = tags.add.map((name) => canonical.get(key(name)) ?? name);
			const toRemove = new Set(tags.remove.map(key));
			const byId = new Map(ownedSongs.map((song) => [song.id, song]));
			for (const id of songIds) {
				const song = byId.get(id)!;
				const current = song.tags.map((link) => link.tag.name);
				const next = current.filter((name) => !toRemove.has(key(name)));
				const present = new Set(next.map(key));
				for (const name of toAdd) {
					if (present.has(key(name))) continue;
					next.push(name);
					present.add(key(name));
				}
				if (
					next.length === current.length &&
					next.every((name, index) => key(name) === key(current[index]))
				)
					continue;
				await syncSongTags(tx, ownerId, song.id, next);
			}
		}

		if (collections.add.length || collections.remove.length) {
			const ownedCollections = await tx.collection.findMany({
				where: { ownerId },
				include: { songs: { orderBy: { position: 'asc' }, select: { songId: true } } }
			});
			const byName = new Map(
				ownedCollections.map((collection) => [key(collection.name), collection])
			);
			for (const name of collections.remove) {
				const collection = byName.get(key(name));
				if (!collection) continue;
				const previous = collection.songs.map((link) => link.songId);
				const next = previous.filter((id) => !targets.has(id));
				if (next.length !== previous.length || next.length === 0) {
					await writeCollection(tx, collection.id, next);
				}
			}
			for (const name of collections.add) {
				const existing = byName.get(key(name));
				const collection = existing ?? (await tx.collection.create({ data: { ownerId, name } }));
				const previous = existing?.songs.map((link) => link.songId) ?? [];
				const present = new Set(previous);
				const next = [...previous, ...songIds.filter((id) => !present.has(id))];
				if (next.length !== previous.length) await writeCollection(tx, collection.id, next);
			}
		}
		await tx.tag.deleteMany({ where: { ownerId, songs: { none: {} } } });
		await tx.collection.deleteMany({ where: { ownerId, songs: { none: {} } } });
	});
}
