import { error } from '@sveltejs/kit';
import { cleanIds, cleanSongContent, cleanText } from '#lib/core/validation.js';
import { titleFromChordPro } from '#lib/core/song-title.js';
import { formatChordPro } from '#lib/core/chordpro-format.js';
import { stripTransferMetadata, utcSeconds } from '#lib/core/song-transfer-metadata.js';
import { cleanSongViewerPins, type ViewerPinContext } from '#lib/core/viewer-preferences.js';
import type { Prisma } from './generated/prisma/client';
import { db } from './db';
import { temporarySongKind, temporarySongRetentionMs } from './temporary-trash.js';

export async function syncSongTags(
	tx: Prisma.TransactionClient,
	ownerId: string,
	songId: string,
	names: readonly string[]
) {
	const previous = await tx.songTag.findMany({ where: { songId }, select: { tagId: true } });
	const known = await tx.tag.findMany({ where: { ownerId }, select: { name: true } });
	const canonical = new Map(known.map((tag) => [tag.name.toLocaleLowerCase(), tag.name]));
	const selectedTagIds: string[] = [];
	for (const name of names) {
		const cleaned = cleanText(name, 'Tag', 60);
		if (/[{}\r\n]/.test(cleaned)) throw new Error('Tag cannot contain braces or line breaks');
		const chosen = canonical.get(cleaned.toLocaleLowerCase()) ?? cleaned;
		canonical.set(cleaned.toLocaleLowerCase(), chosen);
		const tag = await tx.tag.upsert({
			where: { ownerId_name: { ownerId, name: chosen } },
			create: { ownerId, name: chosen },
			update: {}
		});
		selectedTagIds.push(tag.id);
		if (!previous.some((link) => link.tagId === tag.id)) {
			await tx.songTag.create({ data: { songId, tagId: tag.id } });
		}
	}
	await tx.songTag.deleteMany({
		where: { songId, tagId: { notIn: selectedTagIds } }
	});
	if (previous.length) {
		await tx.tag.deleteMany({
			where: {
				ownerId,
				id: { in: previous.map((link) => link.tagId) },
				songs: { none: {} }
			}
		});
	}
}

export async function createSongInTransaction(
	tx: Prisma.TransactionClient,
	ownerId: string,
	content: string,
	title: string,
	options: {
		tags?: readonly string[];
		createdAt?: Date;
		updatedAt?: Date;
		importedAt?: Date | null;
	} = {}
) {
	const song = await tx.song.create({
		data: {
			ownerId,
			title,
			content,
			...(options.createdAt ? { createdAt: options.createdAt } : {}),
			...(options.updatedAt ? { updatedAt: options.updatedAt } : {}),
			...(options.importedAt !== undefined ? { importedAt: options.importedAt } : {})
		}
	});
	if (options.tags?.length) await syncSongTags(tx, ownerId, song.id, options.tags);
	return song;
}

export function listSongs(ownerId: string, query?: string, tagId?: string, collectionId?: string) {
	return db.song.findMany({
		where: {
			ownerId,
			...(query ? { title: { contains: query } } : {}),
			...(tagId ? { tags: { some: { tagId, tag: { ownerId } } } } : {}),
			...(collectionId ? { collections: { some: { collectionId, collection: { ownerId } } } } : {})
		},
		include: { tags: { include: { tag: true } }, collections: { include: { collection: true } } },
		orderBy: { title: 'asc' }
	});
}

export async function getSong(ownerId: string, id: string) {
	const song = await db.song.findFirst({
		where: { id, ownerId },
		include: { tags: { include: { tag: true } }, collections: { include: { collection: true } } }
	});
	if (!song) error(404, 'Song not found');
	return song;
}

export function createSong(ownerId: string, input: Record<string, unknown>) {
	const content = formatChordPro(
		cleanSongContent(stripTransferMetadata(cleanSongContent(input.content)).content)
	);
	const title = titleFromChordPro(content);
	const now = new Date(utcSeconds(new Date()));
	return db.$transaction((tx) =>
		createSongInTransaction(tx, ownerId, content, title, { createdAt: now, updatedAt: now })
	);
}

export async function updateSong(ownerId: string, id: string, input: Record<string, unknown>) {
	const previous = await getSong(ownerId, id);
	const content =
		input.content === undefined
			? undefined
			: formatChordPro(
					cleanSongContent(stripTransferMetadata(cleanSongContent(input.content)).content)
				);
	const title = content === undefined ? undefined : titleFromChordPro(content);
	const pins = cleanSongViewerPins(input);
	return db.$transaction(async (tx) => {
		const song = await tx.song.update({
			where: { id },
			data: {
				title,
				content,
				...(content !== undefined && content !== stripTransferMetadata(previous.content).content
					? { updatedAt: new Date(utcSeconds(new Date())) }
					: {}),
				...pins
			}
		});
		return song;
	});
}

export async function updateContextViewerPins(
	ownerId: string,
	songId: string,
	context: Pick<ViewerPinContext, 'kind' | 'id'>,
	input: Record<string, unknown>
) {
	const pins = cleanSongViewerPins(input);
	if (context.kind === 'collection') {
		const membership = await db.collectionSong.findFirst({
			where: {
				collectionId: context.id,
				songId,
				collection: { ownerId },
				song: { ownerId }
			}
		});
		if (!membership) error(404, 'Collection membership not found');
		return db.collectionSong.update({
			where: { collectionId_songId: { collectionId: context.id, songId } },
			data: pins
		});
	}
	const membership = await db.songTag.findFirst({
		where: { tagId: context.id, songId, tag: { ownerId }, song: { ownerId } }
	});
	if (!membership) error(404, 'Tag membership not found');
	return db.songTag.update({
		where: { songId_tagId: { songId, tagId: context.id } },
		data: pins
	});
}

export async function deleteSongs(ownerId: string, input: unknown) {
	const ids = cleanIds(input, 'songs');
	if (!ids.length) return { trashIds: [], temporaryUndoUntil: null };
	const songs = await Promise.all(ids.map((id) => getSong(ownerId, id)));
	const user = await db.user.findUniqueOrThrow({
		where: { id: ownerId },
		select: { useTrash: true }
	});
	const temporaryUndoUntil = user.useTrash
		? null
		: new Date(Date.now() + temporarySongRetentionMs).toISOString();
	const trashIds = await db.$transaction(async (tx) => {
		const savedIds: string[] = [];
		for (const song of songs) {
			const item = await tx.trashItem.create({
				data: {
					ownerId,
					kind: user.useTrash ? 'song' : temporarySongKind,
					title: song.title,
					content: song.content,
					snapshot: {
						...(temporaryUndoUntil ? { undoUntil: temporaryUndoUntil } : {}),
						createdAt: song.createdAt.toISOString(),
						updatedAt: song.updatedAt.toISOString(),
						importedAt: song.importedAt?.toISOString() ?? null,
						pinnedTone: song.pinnedTone,
						pinnedNotation: song.pinnedNotation,
						pinnedInstrument: song.pinnedInstrument,
						pinnedChorusMode: song.pinnedChorusMode,
						pinnedChordsMode: song.pinnedChordsMode,
						pinnedChordsSize: song.pinnedChordsSize,
						pinnedChordsRows: song.pinnedChordsRows,
						pinnedChordsScrollGlow: song.pinnedChordsScrollGlow,
						tags: song.tags.map((link) => link.tag.name),
						tagPins: song.tags.map((link) => ({
							name: link.tag.name,
							pinnedTone: link.pinnedTone,
							pinnedNotation: link.pinnedNotation,
							pinnedInstrument: link.pinnedInstrument,
							pinnedChorusMode: link.pinnedChorusMode,
							pinnedChordsMode: link.pinnedChordsMode,
							pinnedChordsSize: link.pinnedChordsSize,
							pinnedChordsRows: link.pinnedChordsRows,
							pinnedChordsScrollGlow: link.pinnedChordsScrollGlow
						})),
						collections: song.collections.map((link) => ({
							name: link.collection.name,
							position: link.position,
							pinnedTone: link.pinnedTone,
							pinnedNotation: link.pinnedNotation,
							pinnedInstrument: link.pinnedInstrument,
							pinnedChorusMode: link.pinnedChorusMode,
							pinnedChordsMode: link.pinnedChordsMode,
							pinnedChordsSize: link.pinnedChordsSize,
							pinnedChordsRows: link.pinnedChordsRows,
							pinnedChordsScrollGlow: link.pinnedChordsScrollGlow
						}))
					}
				}
			});
			savedIds.push(item.id);
			await tx.song.delete({ where: { id: song.id } });
			if (song.tags.length) {
				await tx.tag.deleteMany({
					where: {
						ownerId,
						id: { in: song.tags.map((link) => link.tagId) },
						songs: { none: {} }
					}
				});
			}
			if (song.collections.length) {
				await tx.collection.deleteMany({
					where: {
						ownerId,
						id: { in: song.collections.map((link) => link.collectionId) },
						songs: { none: {} }
					}
				});
			}
		}
		return savedIds;
	});
	return { trashIds, temporaryUndoUntil };
}

export async function deleteSong(ownerId: string, id: string) {
	const result = await deleteSongs(ownerId, [id]);
	return result.trashIds[0] ?? null;
}

export function listCollections(ownerId: string) {
	return db.collection.findMany({
		where: { ownerId },
		include: {
			songs: {
				orderBy: { position: 'asc' },
				include: { song: { select: { id: true, title: true } } }
			}
		},
		orderBy: { name: 'asc' }
	});
}

export async function getCollection(ownerId: string, id: string) {
	const collection = await db.collection.findFirst({ where: { id, ownerId } });
	if (!collection) error(404, 'Collection not found');
	return collection;
}

export function createCollection(ownerId: string, input: Record<string, unknown>) {
	return db.collection.create({ data: { ownerId, name: cleanText(input.name, 'Name', 100) } });
}

export async function updateCollection(
	ownerId: string,
	id: string,
	input: Record<string, unknown>
) {
	await getCollection(ownerId, id);
	return db.collection.update({
		where: { id },
		data: { name: cleanText(input.name, 'Name', 100) }
	});
}

export async function deleteCollection(ownerId: string, id: string) {
	await getCollection(ownerId, id);
	await db.collection.delete({ where: { id } });
}

export async function setCollectionSongs(ownerId: string, id: string, idsInput: unknown) {
	await getCollection(ownerId, id);
	const songIds = cleanIds(idsInput, 'songIds');
	const owned = await db.song.count({ where: { ownerId, id: { in: songIds } } });
	if (owned !== songIds.length) error(400, 'All songs must belong to your account');
	await db.$transaction(async (tx) => {
		const previous = await tx.collectionSong.findMany({ where: { collectionId: id } });
		const existing = new Set(previous.map((link) => link.songId));
		await tx.collectionSong.deleteMany({
			where: { collectionId: id, songId: { notIn: songIds } }
		});
		for (const [position, songId] of songIds.entries()) {
			if (existing.has(songId)) {
				await tx.collectionSong.update({
					where: { collectionId_songId: { collectionId: id, songId } },
					data: { position }
				});
			} else {
				await tx.collectionSong.create({ data: { collectionId: id, songId, position } });
			}
		}
		if (!songIds.length) {
			await tx.collection.delete({ where: { id } });
		}
	});
	return songIds.length ? getCollection(ownerId, id) : null;
}

export function listTags(ownerId: string) {
	return db.tag.findMany({ where: { ownerId }, orderBy: { name: 'asc' } });
}

export async function getTag(ownerId: string, id: string) {
	const tag = await db.tag.findFirst({ where: { id, ownerId } });
	if (!tag) error(404, 'Tag not found');
	return tag;
}

export function createTag(ownerId: string, input: Record<string, unknown>) {
	const name = cleanText(input.name, 'Name', 60);
	if (/[{}\r\n]/.test(name)) throw new Error('Tag cannot contain braces or line breaks');
	return db.tag.create({ data: { ownerId, name } });
}

export async function updateTag(ownerId: string, id: string, input: Record<string, unknown>) {
	await getTag(ownerId, id);
	const name = cleanText(input.name, 'Name', 60);
	if (/[{}\r\n]/.test(name)) throw new Error('Tag cannot contain braces or line breaks');
	return db.tag.update({ where: { id }, data: { name } });
}

export async function deleteTag(ownerId: string, id: string) {
	await getTag(ownerId, id);
	await db.tag.delete({ where: { id } });
}

export async function setSongTags(ownerId: string, id: string, idsInput: unknown) {
	await getSong(ownerId, id);
	const tagIds = cleanIds(idsInput, 'tagIds');
	const tags = await db.tag.findMany({ where: { ownerId, id: { in: tagIds } } });
	if (tags.length !== tagIds.length) error(400, 'All tags must belong to your account');
	await db.$transaction((tx) =>
		syncSongTags(
			tx,
			ownerId,
			id,
			tags.map((tag) => tag.name)
		)
	);
	return getSong(ownerId, id);
}
