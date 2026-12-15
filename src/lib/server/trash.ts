import { error } from '@sveltejs/kit';
import { titleFromChordPro } from '#lib/core/song-title.js';
import { cleanIds } from '#lib/core/validation.js';
import { cleanSongViewerPins, type SongViewerPinUpdate } from '#lib/core/viewer-preferences.js';
import { db } from './db.js';
import { syncSongTags } from './catalog.js';
import { temporarySongKind, temporarySongRetentionMs } from './temporary-trash.js';

interface SongSnapshot {
	undoUntil?: string;
	createdAt: string;
	updatedAt: string;
	importedAt: string | null;
	pinnedTone: number | null;
	pinnedNotation: string | null;
	pinnedInstrument: string | null;
	pinnedChorusMode: string | null;
	pinnedChordsMode: string | null;
	pinnedChordsSize: number | null;
	pinnedChordsRows: number | null;
	pinnedChordsScrollGlow: boolean | null;
	tags: string[];
	tagPins?: ({ name: string } & SongViewerPinUpdate)[];
	collections: ({ name: string; position: number } & SongViewerPinUpdate)[];
}
interface TemplateSnapshot {
	global: boolean;
	createdAt: string;
	updatedAt: string;
}

export async function pruneExpiredTrash(userId: string) {
	const user = await db.user.findUniqueOrThrow({
		where: { id: userId },
		select: { trashRetentionDays: true }
	});
	const before = new Date(Date.now() - user.trashRetentionDays * 86400000);
	await db.trashItem.deleteMany({
		where: {
			ownerId: userId,
			OR: [
				{
					kind: temporarySongKind,
					deletedAt: { lte: new Date(Date.now() - temporarySongRetentionMs) }
				},
				{ kind: { not: temporarySongKind }, deletedAt: { lte: before } }
			]
		}
	});
}

export function pruneExpiredTemporaryTrash() {
	return db.trashItem.deleteMany({
		where: {
			kind: temporarySongKind,
			deletedAt: { lte: new Date(Date.now() - temporarySongRetentionMs) }
		}
	});
}

export async function pruneAllExpiredTrash() {
	const owners = await db.user.findMany({
		where: { trashItems: { some: {} } },
		select: { id: true }
	});
	for (const owner of owners) await pruneExpiredTrash(owner.id);
}

export async function listTrash(userId: string) {
	await pruneExpiredTrash(userId);
	return db.trashItem.findMany({
		where: { ownerId: userId, kind: { not: temporarySongKind } },
		orderBy: { deletedAt: 'desc' }
	});
}

function appendTitleSuffix(content: string, suffix: string): string {
	return content.replace(
		/(\{(?:title|t)\s*:\s*)([^}\r\n]*)(\})/i,
		(_match, start: string, value: string, end: string) =>
			`${start}${value.trimEnd()}${suffix}${end}`
	);
}

export async function restoreTrash(user: { id: string; isAdmin: boolean }, input: unknown) {
	const ids = cleanIds(input, 'items');
	await db.$transaction(async (tx) => {
		for (const id of ids) {
			const item = await tx.trashItem.findFirst({ where: { id, ownerId: user.id } });
			if (!item) error(404, 'Trash item not found');
			if (item.kind === 'song' || item.kind === temporarySongKind) {
				const snapshot = item.snapshot as unknown as SongSnapshot;
				if (item.kind === temporarySongKind && !(Date.parse(snapshot.undoUntil ?? '') > Date.now()))
					error(404, 'Trash item not found');
				const song = await tx.song.create({
					data: {
						ownerId: user.id,
						title: item.title,
						content: item.content,
						createdAt: new Date(snapshot.createdAt),
						updatedAt: new Date(snapshot.updatedAt),
						importedAt: snapshot.importedAt ? new Date(snapshot.importedAt) : null,
						pinnedTone: snapshot.pinnedTone,
						pinnedNotation: snapshot.pinnedNotation,
						pinnedInstrument: snapshot.pinnedInstrument,
						pinnedChorusMode: snapshot.pinnedChorusMode,
						pinnedChordsMode: snapshot.pinnedChordsMode,
						pinnedChordsSize: snapshot.pinnedChordsSize,
						pinnedChordsRows: snapshot.pinnedChordsRows,
						pinnedChordsScrollGlow: snapshot.pinnedChordsScrollGlow
					}
				});
				if (snapshot.tags.length) await syncSongTags(tx, user.id, song.id, snapshot.tags);
				for (const entry of snapshot.tagPins ?? []) {
					const tag = await tx.tag.findFirst({ where: { ownerId: user.id, name: entry.name } });
					if (!tag) continue;
					await tx.songTag.update({
						where: { songId_tagId: { songId: song.id, tagId: tag.id } },
						data: cleanSongViewerPins(entry)
					});
				}
				for (const entry of snapshot.collections) {
					const collection = await tx.collection.upsert({
						where: { ownerId_name: { ownerId: user.id, name: entry.name } },
						create: { ownerId: user.id, name: entry.name },
						update: {}
					});
					const count = await tx.collectionSong.count({ where: { collectionId: collection.id } });
					const position = Math.max(0, Math.min(entry.position, count));
					await tx.collectionSong.updateMany({
						where: { collectionId: collection.id, position: { gte: position } },
						data: { position: { increment: 1 } }
					});
					await tx.collectionSong.create({
						data: {
							collectionId: collection.id,
							songId: song.id,
							position,
							...cleanSongViewerPins(entry)
						}
					});
				}
			} else if (item.kind === 'template') {
				const snapshot = item.snapshot as unknown as TemplateSnapshot;
				if (snapshot.global && !user.isAdmin)
					error(403, 'Only administrators can restore global templates');
				const ownerId = snapshot.global ? null : user.id;
				let title = item.title;
				let content = item.content;
				let suffix = 0;
				while (
					await tx.songTemplate.findFirst({ where: { ownerId, title }, select: { id: true } })
				) {
					content = appendTitleSuffix(item.content, `-restored${suffix || ''}`);
					title = titleFromChordPro(content);
					suffix++;
				}
				await tx.songTemplate.create({
					data: {
						ownerId,
						title,
						content,
						createdAt: new Date(snapshot.createdAt),
						updatedAt: new Date(snapshot.updatedAt)
					}
				});
			} else error(400, 'Invalid trash item');
			await tx.trashItem.delete({ where: { id } });
		}
	});
}

export async function permanentlyDeleteTrash(userId: string, input: unknown) {
	const ids = cleanIds(input, 'items');
	await db.$transaction(async (tx) => {
		const count = await tx.trashItem.count({ where: { ownerId: userId, id: { in: ids } } });
		if (count !== ids.length) error(404, 'Trash item not found');
		await tx.trashItem.deleteMany({ where: { ownerId: userId, id: { in: ids } } });
	});
}

export async function emptyTrash(userId: string) {
	await db.trashItem.deleteMany({ where: { ownerId: userId } });
}
