import { afterAll, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { db } from '../../src/lib/server/db';
import { createUser, deleteUser, updateUser } from '../../src/lib/server/users';
import {
	createNotification,
	deleteAllNotifications,
	deleteNotification,
	listNotifications,
	markNotificationRead
} from '../../src/lib/server/notifications';
import {
	createCollection,
	createSong,
	createTag,
	deleteSong,
	deleteSongs,
	getSong,
	listCollections,
	listSongs,
	setCollectionSongs,
	setSongTags,
	updateContextViewerPins,
	updateSong
} from '../../src/lib/server/catalog';
import { importPreparedSongs } from '../../src/lib/server/song-import';
import { classifySongs } from '../../src/lib/server/classification';
import { updateOwnPreferences } from '../../src/lib/server/user-preferences';
import { defaultUserPreferences } from '../../src/lib/core/user-preferences';
import {
	emptyTrash,
	listTrash,
	permanentlyDeleteTrash,
	pruneExpiredTemporaryTrash,
	restoreTrash
} from '../../src/lib/server/trash';
import { prepareImportedChordPro } from '../../src/lib/core/song-import';
import {
	createTemplate,
	deleteTemplate,
	listTemplates,
	updateTemplate
} from '../../src/lib/server/song-templates';

afterAll(async () => {
	await db.$disconnect();
});

describe('SQLite integration', () => {
	it('keeps contextual pins across classification, ordering, and trash restoration', async () => {
		const owner = await createUser({
			email: 'context-pins@example.com',
			password: 'long-test-password-context'
		});
		const other = await createUser({
			email: 'context-pins-other@example.com',
			password: 'long-test-password-context'
		});
		const first = await createSong(owner.id, { content: '{title: Context first}' });
		const second = await createSong(owner.id, { content: '{title: Context second}' });
		const third = await createSong(owner.id, { content: '{title: Context third}' });
		const collection = await createCollection(owner.id, { name: 'Setlist' });
		const tag = await createTag(owner.id, { name: 'Slow' });
		await setCollectionSongs(owner.id, collection.id, [first.id, second.id]);
		await setSongTags(owner.id, first.id, [tag.id]);
		await updateSong(owner.id, first.id, { pinnedNotation: 'symbol' });
		await updateContextViewerPins(
			owner.id,
			first.id,
			{ kind: 'collection', id: collection.id },
			{
				pinnedNotation: 'solfege',
				pinnedChordsScrollGlow: false
			}
		);
		await updateContextViewerPins(
			owner.id,
			first.id,
			{ kind: 'tag', id: tag.id },
			{
				pinnedTone: 0
			}
		);
		await expect(
			updateContextViewerPins(
				other.id,
				first.id,
				{ kind: 'collection', id: collection.id },
				{
					pinnedTone: 1
				}
			)
		).rejects.toThrow();
		await expect(
			updateContextViewerPins(
				owner.id,
				second.id,
				{ kind: 'tag', id: tag.id },
				{
					pinnedTone: 1
				}
			)
		).rejects.toThrow();
		await setCollectionSongs(owner.id, collection.id, [second.id, first.id]);
		await setSongTags(owner.id, first.id, [tag.id]);
		await classifySongs(owner.id, {
			songIds: [third.id],
			tags: { add: [], remove: [] },
			collections: { add: ['Setlist'], remove: [] }
		});
		await classifySongs(owner.id, {
			songIds: [first.id],
			tags: { add: ['Loud'], remove: [] },
			collections: { add: [], remove: [] }
		});
		let saved = await getSong(owner.id, first.id);
		expect(saved.collections[0].pinnedNotation).toBe('solfege');
		expect(saved.collections[0].pinnedChordsScrollGlow).toBe(false);
		expect(saved.tags.find((link) => link.tag.name === 'Slow')?.pinnedTone).toBe(0);
		await deleteSong(owner.id, first.id);
		const trashed = (await listTrash(owner.id))[0];
		await restoreTrash({ id: owner.id, isAdmin: false }, [trashed.id]);
		saved = (await listSongs(owner.id)).find((song) => song.title === 'Context first')!;
		expect(saved.pinnedNotation).toBe('symbol');
		expect(saved.collections[0].pinnedNotation).toBe('solfege');
		expect(saved.collections[0].pinnedChordsScrollGlow).toBe(false);
		expect(saved.tags.find((link) => link.tag.name === 'Slow')?.pinnedTone).toBe(0);
		await deleteUser(owner.id);
		await deleteUser(other.id);
	});
	it('keeps deleted songs and templates in a private trash and restores their data', async () => {
		const owner = await createUser({
			email: 'trash-owner@example.com',
			password: 'long-test-password-trash'
		});
		const other = await createUser({
			email: 'trash-other@example.com',
			password: 'long-test-password-trash'
		});
		const member = { id: owner.id, isAdmin: false };
		const song = await createSong(owner.id, { content: '{title: Reprise}\n[C]Line' });
		const tag = await createTag(owner.id, { name: 'Set' });
		await setSongTags(owner.id, song.id, [tag.id]);
		const collection = await createCollection(owner.id, { name: 'Concert' });
		await setCollectionSongs(owner.id, collection.id, [song.id]);
		const deletedSongId = await deleteSong(owner.id, song.id);
		expect(await listSongs(owner.id)).toEqual([]);
		expect(await listCollections(owner.id)).toEqual([]);
		const trashedSong = (await listTrash(owner.id))[0];
		expect(deletedSongId).toBe(trashedSong.id);
		expect(trashedSong.kind).toBe('song');
		expect(await listTrash(other.id)).toEqual([]);
		await expect(
			restoreTrash({ id: other.id, isAdmin: false }, [trashedSong.id])
		).rejects.toThrow();
		await restoreTrash(member, [trashedSong.id]);
		const restoredSong = (await listSongs(owner.id))[0];
		expect(restoredSong.content).toBe(song.content);
		expect(restoredSong.tags.map((link) => link.tag.name)).toEqual(['Set']);
		expect(restoredSong.collections.map((link) => link.collection.name)).toEqual(['Concert']);

		for (let index = 0; index < 2; index++) {
			const template = await createTemplate(member, 'user', { content: '{title: Draft}' });
			const deletedTemplateId = await deleteTemplate(member, template.id);
			expect(deletedTemplateId).toBeTruthy();
		}
		await createTemplate(member, 'user', { content: '{title: Draft}' });
		const templateIds = (await listTrash(owner.id))
			.filter((item) => item.kind === 'template')
			.map((item) => item.id);
		await restoreTrash(member, templateIds);
		expect((await listTemplates(owner.id)).map((item) => item.title)).toEqual([
			'Draft',
			'Draft-restored',
			'Draft-restored1'
		]);
		expect((await listTemplates(owner.id)).map((item) => item.content)).toEqual([
			'{title: Draft}',
			'{title: Draft-restored}',
			'{title: Draft-restored1}'
		]);
		const admin = { id: owner.id, isAdmin: true };
		const global = await createTemplate(admin, 'global', { content: '{title: Shared trash}' });
		await deleteTemplate(admin, global.id);
		const globalTrashId = (await listTrash(owner.id)).find((item) => item.kind === 'template')?.id;
		expect(globalTrashId).toBeDefined();
		await expect(restoreTrash(member, [globalTrashId])).rejects.toThrow();
		await restoreTrash(admin, [globalTrashId]);
		expect((await listTemplates(other.id)).map((item) => item.title)).toContain('Shared trash');
		const restoredGlobal = (await listTemplates(owner.id)).find(
			(item) => item.ownerId === null && item.title === 'Shared trash'
		);
		if (restoredGlobal) await deleteTemplate(admin, restoredGlobal.id);
		await deleteUser(owner.id);
		await deleteUser(other.id);
	});

	it('permanently deletes only owned trash and applies retention and the disabled preference', async () => {
		const owner = await createUser({
			email: 'trash-policy@example.com',
			password: 'long-test-password-trash'
		});
		const other = await createUser({
			email: 'trash-policy-other@example.com',
			password: 'long-test-password-trash'
		});
		const first = await createSong(owner.id, { content: '{title: First}' });
		const foreign = await createSong(other.id, { content: '{title: Foreign}' });
		await deleteSong(owner.id, first.id);
		await deleteSong(other.id, foreign.id);
		const ownItem = (await listTrash(owner.id))[0];
		const foreignItem = (await listTrash(other.id))[0];
		await expect(permanentlyDeleteTrash(owner.id, [ownItem.id, foreignItem.id])).rejects.toThrow();
		expect((await listTrash(owner.id)).map((item) => item.id)).toEqual([ownItem.id]);
		await db.trashItem.update({
			where: { id: ownItem.id },
			data: { deletedAt: new Date(Date.now() - 31 * 86400000) }
		});
		expect(await listTrash(owner.id)).toEqual([]);
		await updateOwnPreferences(other.id, { useTrash: false });
		const second = await createSong(other.id, { content: '{title: Direct}' });
		const temporaryId = await deleteSong(other.id, second.id);
		if (!temporaryId) throw new Error('Temporary trash item was not created');
		expect((await db.trashItem.findUnique({ where: { id: temporaryId } }))?.kind).toBe(
			'temporary-song'
		);
		expect((await listTrash(other.id)).map((item) => item.id)).toEqual([foreignItem.id]);
		await restoreTrash({ id: other.id, isAdmin: false }, [temporaryId]);
		const restoredDirect = (await listSongs(other.id)).find((item) => item.title === 'Direct');
		if (!restoredDirect) throw new Error('Temporary song was not restored');
		const expired = await deleteSong(other.id, restoredDirect.id);
		if (!expired) throw new Error('Temporary trash item was not created');
		await db.trashItem.update({
			where: { id: expired },
			data: {
				snapshot: { undoUntil: new Date(Date.now() - 1000).toISOString() },
				deletedAt: new Date(Date.now() - 61_000)
			}
		});
		await expect(restoreTrash({ id: other.id, isAdmin: false }, [expired])).rejects.toThrow();
		await pruneExpiredTemporaryTrash();
		expect(await db.trashItem.findUnique({ where: { id: expired } })).toBeNull();
		await emptyTrash(other.id);
		expect(await listTrash(other.id)).toEqual([]);
		await deleteUser(owner.id);
		await deleteUser(other.id);
	});
	it('deletes a song selection atomically and restores every song in the batch', async () => {
		const owner = await createUser({
			email: 'trash-batch@example.com',
			password: 'long-test-password-trash'
		});
		const other = await createUser({
			email: 'trash-batch-other@example.com',
			password: 'long-test-password-trash'
		});
		await updateOwnPreferences(owner.id, { useTrash: false });
		const first = await createSong(owner.id, { content: '{title: First batch}' });
		const second = await createSong(owner.id, { content: '{title: Second batch}' });
		const foreign = await createSong(other.id, { content: '{title: Foreign batch}' });
		await expect(deleteSongs(owner.id, [first.id, foreign.id])).rejects.toThrow();
		expect((await listSongs(owner.id)).map((song) => song.id)).toEqual([first.id, second.id]);
		const deleted = await deleteSongs(owner.id, [first.id, second.id]);
		expect(deleted.trashIds).toHaveLength(2);
		expect(deleted.temporaryUndoUntil).toBeTruthy();
		expect(await listSongs(owner.id)).toEqual([]);
		expect(await listTrash(owner.id)).toEqual([]);
		await restoreTrash({ id: owner.id, isAdmin: false }, deleted.trashIds);
		expect((await listSongs(owner.id)).map((song) => song.title)).toEqual([
			'First batch',
			'Second batch'
		]);
		await deleteUser(owner.id);
		await deleteUser(other.id);
	});
	it('keeps personal templates private and restricts global changes to administrators', async () => {
		const first = await createUser({
			email: 'template-first@example.com',
			password: 'long-test-password-template'
		});
		const second = await createUser({
			email: 'template-second@example.com',
			password: 'long-test-password-template'
		});
		const member = { id: first.id, isAdmin: false };
		const other = { id: second.id, isAdmin: false };
		const admin = { id: first.id, isAdmin: true };
		const personal = await createTemplate(member, 'user', {
			content: '{title: Personal}\n{artist: Someone}'
		});
		const global = await createTemplate(admin, 'global', {
			content: '{title: Shared}\n{subtitle: Example}'
		});
		expect((await listTemplates(first.id)).map((item) => item.title)).toEqual([
			'Personal',
			'Shared'
		]);
		expect((await listTemplates(second.id)).map((item) => item.title)).toEqual(['Shared']);
		await expect(
			createTemplate(member, 'global', { content: '{title: Forbidden}' })
		).rejects.toThrow();
		await expect(
			updateTemplate(other, personal.id, { content: '{title: Stolen}' })
		).rejects.toThrow();
		await expect(deleteTemplate(other, personal.id)).rejects.toThrow();
		await expect(
			updateTemplate(other, global.id, { content: '{title: Stolen}' })
		).rejects.toThrow();
		await expect(deleteTemplate(member, global.id)).rejects.toThrow();
		await updateTemplate(admin, global.id, { content: '{title: Updated}\n[C]Line' });
		expect((await listTemplates(second.id))[0].content).toBe('{title: Updated}\n[C]Line');
		await deleteTemplate(admin, global.id);
		await deleteUser(first.id);
		await deleteUser(second.id);
	});
	it('keeps template titles unique within each group', async () => {
		const first = await createUser({
			email: 'template-unique-first@example.com',
			password: 'long-test-password-template'
		});
		const second = await createUser({
			email: 'template-unique-second@example.com',
			password: 'long-test-password-template'
		});
		const admin = { id: first.id, isAdmin: true };
		const member = { id: first.id, isAdmin: false };
		const other = { id: second.id, isAdmin: false };
		const shared = { content: '{title: Shared}' };
		const global = await createTemplate(admin, 'global', shared);
		const personal = await createTemplate(member, 'user', shared);
		await createTemplate(other, 'user', shared);
		await expect(createTemplate(admin, 'global', shared)).rejects.toMatchObject({ status: 409 });
		const namedLikeEmpty = await createTemplate(admin, 'global', {
			content: '{title: Plantilla Vacía}'
		});
		await createTemplate(member, 'user', { content: '{title: Plantilla Vacía}' });
		await expect(
			createTemplate(admin, 'global', { content: '{title: Plantilla Vacía}' })
		).rejects.toMatchObject({ status: 409 });
		await expect(
			updateTemplate(admin, global.id, { content: '{title: Blank Template}' })
		).resolves.toMatchObject({ title: 'Blank Template' });
		await expect(
			createTemplate(admin, 'global', { content: '{title: Blank Template}' })
		).rejects.toMatchObject({ status: 409 });
		await expect(createTemplate(member, 'user', shared)).rejects.toMatchObject({ status: 409 });
		const another = await createTemplate(member, 'user', { content: '{title: Another}' });
		await expect(updateTemplate(member, another.id, shared)).rejects.toMatchObject({ status: 409 });
		await expect(
			updateTemplate(member, personal.id, { content: '{title: Shared}\n[C]Line' })
		).resolves.toMatchObject({
			title: 'Shared'
		});
		await expect(
			updateTemplate(admin, global.id, { content: '{title: Shared}\n[G]Line' })
		).resolves.toMatchObject({
			title: 'Shared'
		});
		await deleteTemplate(admin, global.id);
		await deleteTemplate(admin, namedLikeEmpty.id);
		await deleteUser(first.id);
		await deleteUser(second.id);
	});
	it('keeps the order from the Spanish sample ChordPro file in a new collection', async () => {
		const owner = await createUser({
			email: 'sample-order@example.com',
			password: 'long-test-password-order'
		});
		const source = readFileSync(join(process.cwd(), 'samples/es/samples.chordpro'), 'utf8');
		const songs = prepareImportedChordPro(source, 'samples');
		await importPreparedSongs(owner.id, { songs });
		const collection = (await listCollections(owner.id)).find(
			(item) => item.name === 'Chordrrific'
		);
		expect(collection?.songs.map((entry) => [entry.position, entry.song.title])).toEqual([
			[0, 'ChordPro Básico'],
			[1, 'Importar canciones de PDF'],
			[2, 'Burrito Sabanero']
		]);
		await deleteUser(owner.id);
	});
	it('classifies songs across tags and collections in one transaction', async () => {
		const owner = await createUser({
			email: 'classify-owner@example.com',
			password: 'long-test-password-classify'
		});
		const other = await createUser({
			email: 'classify-other@example.com',
			password: 'long-test-password-classify'
		});
		const [first, second] = await importPreparedSongs(owner.id, {
			songs: [
				{ content: '{title: First}\n{tag: Shared}\n{tag: Partial}\n[C]First', collections: [] },
				{ content: '{title: Second}\n{tag: Shared}\n[G]Second', collections: [] }
			]
		});
		const foreign = await createSong(other.id, { content: '{title: Foreign}' });
		const collection = await createCollection(owner.id, { name: 'Prueba' });
		await setCollectionSongs(owner.id, collection.id, [first.id]);

		await expect(
			classifySongs(owner.id, {
				songIds: [first.id, foreign.id],
				tags: { add: ['Leak'], remove: [] },
				collections: { add: ['Leak'], remove: [] }
			})
		).rejects.toThrow('belong to your account');
		expect(await db.tag.count({ where: { ownerId: owner.id, name: 'Leak' } })).toBe(0);
		expect(await db.collection.count({ where: { ownerId: owner.id, name: 'Leak' } })).toBe(0);

		await classifySongs(owner.id, {
			songIds: [first.id, second.id],
			tags: { add: ['partial'], remove: ['Shared'] },
			collections: { add: ['Prueba'], remove: [] }
		});
		expect((await getSong(owner.id, first.id)).tags.map((link) => link.tag.name)).toEqual([
			'Partial'
		]);
		expect((await getSong(owner.id, second.id)).tags.map((link) => link.tag.name)).toEqual([
			'Partial'
		]);
		expect(
			(
				await db.collectionSong.findMany({
					where: { collectionId: collection.id },
					orderBy: { position: 'asc' }
				})
			).map((link) => link.songId)
		).toEqual([first.id, second.id]);
		expect(await db.tag.count({ where: { ownerId: owner.id, name: 'Shared' } })).toBe(0);

		await classifySongs(owner.id, {
			songIds: [first.id, second.id],
			tags: { add: [], remove: ['Partial'] },
			collections: { add: [], remove: ['Prueba'] }
		});
		expect(await db.tag.count({ where: { ownerId: owner.id, name: 'Partial' } })).toBe(0);
		expect(await db.collection.count({ where: { id: collection.id } })).toBe(0);
		expect((await getSong(owner.id, first.id)).content).toContain('{title: First}');
		await deleteUser(owner.id);
		await deleteUser(other.id);
	});

	it('rolls back both tabs if one song cannot accept the new tag', async () => {
		const owner = await createUser({
			email: 'classify-rollback@example.com',
			password: 'long-test-password-classify'
		});
		const short = await createSong(owner.id, { content: '{title: Short}' });
		const long = await createSong(owner.id, { content: '{title: Long}' });
		await expect(
			classifySongs(owner.id, {
				songIds: [short.id, long.id],
				tags: { add: ['Rollback{invalid}'], remove: [] },
				collections: { add: ['Rollback'], remove: [] }
			})
		).rejects.toThrow('braces');
		expect((await getSong(owner.id, short.id)).content).toBe('{title: Short}');
		expect(await db.tag.count({ where: { ownerId: owner.id, name: 'Rollback' } })).toBe(0);
		expect(await db.collection.count({ where: { ownerId: owner.id, name: 'Rollback' } })).toBe(0);
		await deleteUser(owner.id);
	});

	it('removes metadata when the last song is detached', async () => {
		const owner = await createUser({
			email: 'metadata-owner@example.com',
			password: 'long-test-password-metadata'
		});
		const other = await createUser({
			email: 'metadata-other@example.com',
			password: 'long-test-password-metadata'
		});
		const first = await createSong(owner.id, { content: '{title: One}' });
		const second = await createSong(owner.id, { content: '{title: Two}' });
		const tag = await createTag(owner.id, { name: 'Shared' });
		await setSongTags(owner.id, first.id, [tag.id]);
		await setSongTags(owner.id, second.id, [tag.id]);
		const collection = await createCollection(owner.id, { name: 'Shared' });
		await setCollectionSongs(owner.id, collection.id, [first.id, second.id]);
		const otherSong = await createSong(other.id, { content: '{title: Other}' });
		const otherTag = await createTag(other.id, { name: 'Shared' });
		await setSongTags(other.id, otherSong.id, [otherTag.id]);
		await updateSong(owner.id, first.id, { content: '{title: One}' });
		await setSongTags(owner.id, first.id, []);
		await setCollectionSongs(owner.id, collection.id, [second.id]);
		expect(await db.tag.count({ where: { ownerId: owner.id, name: 'Shared' } })).toBe(1);
		expect(await db.collection.count({ where: { id: collection.id } })).toBe(1);
		await setSongTags(owner.id, second.id, []);
		expect(await db.tag.count({ where: { ownerId: owner.id, name: 'Shared' } })).toBe(0);
		expect(await db.tag.count({ where: { ownerId: other.id, name: 'Shared' } })).toBe(1);
		expect(await setCollectionSongs(owner.id, collection.id, [])).toBeNull();
		expect(await db.collection.count({ where: { id: collection.id } })).toBe(0);
		await deleteUser(owner.id);
		await deleteUser(other.id);
	});

	it('removes metadata orphaned by deleting a song', async () => {
		const owner = await createUser({
			email: 'metadata-deletion@example.com',
			password: 'long-test-password-metadata'
		});
		const song = await createSong(owner.id, { content: '{title: Only}' });
		const tag = await createTag(owner.id, { name: 'Solo' });
		await setSongTags(owner.id, song.id, [tag.id]);
		const collection = await createCollection(owner.id, { name: 'Solo' });
		await setCollectionSongs(owner.id, collection.id, [song.id]);
		await deleteSong(owner.id, song.id);
		expect(await db.tag.count({ where: { ownerId: owner.id, name: 'Solo' } })).toBe(0);
		expect(await db.collection.count({ where: { ownerId: owner.id, name: 'Solo' } })).toBe(0);
		await deleteUser(owner.id);
	});

	it('imports collection memberships in source order and appends to existing collections', async () => {
		const owner = await createUser({
			email: 'share-owner@example.com',
			password: 'long-test-password-share'
		});
		const other = await createUser({
			email: 'share-other@example.com',
			password: 'long-test-password-other-share'
		});
		const existing = await createCollection(owner.id, { name: 'Prueba' });
		const previous = await createSong(owner.id, { content: '{title: Anterior}\n[C]Antes' });
		await setCollectionSongs(owner.id, existing.id, [previous.id]);
		await createCollection(other.id, { name: 'Nueva' });

		const imported = await importPreparedSongs(owner.id, {
			songs: [
				{
					content: '{title: Diez}\n[C]Diez',
					collections: [
						{ name: 'Prueba', order: 10 },
						{ name: 'Nueva', order: 10 }
					]
				},
				{
					content: '{title: Uno}\n[D]Uno',
					collections: [
						{ name: 'Prueba', order: 1 },
						{ name: 'Nueva', order: 1 }
					]
				},
				{
					content: '{title: Ocho}\n[E]Ocho',
					collections: [
						{ name: 'Prueba', order: 8 },
						{ name: 'Nueva', order: 8 }
					]
				}
			]
		});
		expect(imported.map((song) => song.title)).toEqual(['Diez', 'Uno', 'Ocho']);
		const all = await db.collection.findMany({
			where: { ownerId: owner.id },
			include: { songs: { orderBy: { position: 'asc' }, include: { song: true } } }
		});
		expect(
			all.find((collection) => collection.name === 'Prueba')?.songs.map((link) => link.song.title)
		).toEqual(['Anterior', 'Uno', 'Ocho', 'Diez']);
		expect(
			all
				.find((collection) => collection.name === 'Nueva')
				?.songs.map((link) => [link.song.title, link.position])
		).toEqual([
			['Uno', 0],
			['Ocho', 1],
			['Diez', 2]
		]);
		expect(await db.collection.count({ where: { ownerId: other.id, name: 'Nueva' } })).toBe(1);
		await expect(
			importPreparedSongs(owner.id, {
				songs: [{ content: '{title: Incorrecta}', collections: [{ name: 'Prueba', order: 0 }] }]
			})
		).rejects.toThrow('Collection order');
		expect(await db.song.count({ where: { ownerId: owner.id } })).toBe(4);
		await deleteUser(owner.id);
		await deleteUser(other.id);
	});

	it('keeps one import timestamp per batch and changes modification time only for text edits', async () => {
		const owner = await createUser({
			email: 'dates-owner@example.com',
			password: 'long-test-password-dates'
		});
		const imported = await importPreparedSongs(owner.id, {
			songs: [
				{
					content:
						'{title: One}\n{tag: Folk}\n{meta creation_date 2020-01-02T03:04:05Z}\n{meta modification_date 2020-02-03T04:05:06Z}\n[C]One',
					collections: []
				},
				{ content: '{title: Two}\n[G]Two', collections: [] }
			]
		});
		const first = await getSong(owner.id, imported[0].id);
		const second = await getSong(owner.id, imported[1].id);
		expect(first.importedAt?.toISOString()).toBe(second.importedAt?.toISOString());
		expect(first.createdAt.toISOString()).toBe('2020-01-02T03:04:05.000Z');
		expect(first.updatedAt.toISOString()).toBe('2020-02-03T04:05:06.000Z');
		expect(first.content).toBe('{title: One}\n[C]One');
		expect(first.tags.map((link) => link.tag.name)).toEqual(['Folk']);
		await classifySongs(owner.id, {
			songIds: [first.id],
			tags: { add: ['Another'], remove: [] },
			collections: { add: [], remove: [] }
		});
		expect((await getSong(owner.id, first.id)).updatedAt.toISOString()).toBe(
			'2020-02-03T04:05:06.000Z'
		);
		await updateSong(owner.id, first.id, {
			content: '{title: One}\n{tag: Ignored}\n{meta creation_date 2022-01-01T00:00:00Z}\n[C]One'
		});
		expect((await getSong(owner.id, first.id)).updatedAt.toISOString()).toBe(
			'2020-02-03T04:05:06.000Z'
		);
		await updateSong(owner.id, first.id, { content: '{title: One}\n[D]Changed' });
		expect((await getSong(owner.id, first.id)).updatedAt.getTime()).toBeGreaterThan(
			new Date('2020-02-03T04:05:06Z').getTime()
		);
		await updateOwnPreferences(owner.id, {
			preserveCreationDate: false,
			preserveModificationDate: false,
			preserveImportationDate: false
		});
		const [ignored] = await importPreparedSongs(owner.id, {
			songs: [
				{
					content:
						'{title: Ignored}\n{meta creation_date 2020-01-01T00:00:00Z}\n{meta modification_date 2020-01-01T00:00:00Z}\n{meta importation_date 2020-01-01T00:00:00Z}',
					collections: []
				}
			]
		});
		const current = await getSong(owner.id, ignored.id);
		expect(current.createdAt.getUTCFullYear()).toBeGreaterThan(2020);
		expect(current.updatedAt.toISOString()).toBe(current.createdAt.toISOString());
		expect(current.importedAt?.toISOString()).toBe(current.createdAt.toISOString());
		const manual = await createSong(owner.id, { content: '{title: Manual}' });
		expect(manual.importedAt).toBeNull();
		await deleteUser(owner.id);
	});

	it('stores the collection and tag export preferences per user', async () => {
		const user = await createUser({
			email: 'share-preference@example.com',
			password: 'long-test-password-preference'
		});
		expect((await db.user.findUniqueOrThrow({ where: { id: user.id } })).exportCollections).toBe(
			true
		);
		expect((await db.user.findUniqueOrThrow({ where: { id: user.id } })).exportTags).toBe(true);
		expect(
			await updateOwnPreferences(user.id, { exportCollections: false, exportTags: false })
		).toMatchObject({ exportCollections: false, exportTags: false });
		expect(await db.user.findUniqueOrThrow({ where: { id: user.id } })).toMatchObject({
			exportCollections: false,
			exportTags: false
		});
		await expect(updateOwnPreferences(user.id, { exportCollections: 'no' })).rejects.toThrow(
			'exportCollections must be a boolean'
		);
		await expect(updateOwnPreferences(user.id, { exportTags: 'no' })).rejects.toThrow(
			'exportTags must be a boolean'
		);
		await deleteUser(user.id);
	});

	it('persists display preferences without changing another user', async () => {
		const owner = await createUser({
			email: 'display-preference-owner@example.com',
			password: 'long-test-password-preference'
		});
		const other = await createUser({
			email: 'display-preference-other@example.com',
			password: 'long-test-password-preference'
		});
		expect(await db.user.findUniqueOrThrow({ where: { id: owner.id } })).toMatchObject({
			...defaultUserPreferences,
			viewerStyles: null
		});
		expect(
			await updateOwnPreferences(owner.id, {
				defaultNotation: 'roman',
				accidentalMode: 'directional',
				minorChordDisplaySuffix: 'min',
				defaultInstrument: 'piano',
				defaultChorusMode: 'expanded',
				defaultChordsMode: 'above',
				defaultChordsSize: 150,
				defaultChordsRows: 2,
				showTranspose: false,
				showInitialTranspose: true,
				showTransposeArrow: false,
				transposeTextTemplate: '%{transpose_up|Up|Down} %{}',
				bisMarkerTemplate: '%{chordrrific.bis.repeat|x%{}|bis}'
			})
		).toMatchObject({
			defaultNotation: 'roman',
			accidentalMode: 'directional',
			minorChordDisplaySuffix: 'min',
			defaultInstrument: 'piano',
			defaultChorusMode: 'expanded',
			defaultChordsMode: 'above',
			defaultChordsSize: 150,
			defaultChordsRows: 2,
			showTranspose: false,
			showInitialTranspose: true,
			showTransposeArrow: false,
			transposeTextTemplate: '%{transpose_up|Up|Down} %{}',
			bisMarkerTemplate: '%{chordrrific.bis.repeat|x%{}|bis}'
		});
		await expect(updateOwnPreferences(owner.id, { defaultChordsSize: 55 })).rejects.toThrow(
			'Invalid default chords size'
		);
		await expect(updateOwnPreferences(owner.id, { defaultChordsRows: 6 })).rejects.toThrow(
			'Invalid default chords rows'
		);
		expect(await db.user.findUniqueOrThrow({ where: { id: other.id } })).toMatchObject({
			...defaultUserPreferences,
			viewerStyles: null
		});
		await expect(
			updateOwnPreferences(owner.id, { chordPickerOrder: 'quality-first' })
		).rejects.toThrow('Unknown user preference');
		await expect(
			updateOwnPreferences(owner.id, { bisMarkerTemplate: '%{unknown}' })
		).rejects.toThrow('Unsupported metadata');
		await deleteUser(owner.id);
		await deleteUser(other.id);
	});

	it('persists optional viewer pins per song and protects their ownership', async () => {
		const owner = await createUser({
			email: 'viewer-owner@example.com',
			password: 'long-test-password-viewer'
		});
		const other = await createUser({
			email: 'viewer-other@example.com',
			password: 'long-test-password-other'
		});
		const song = await createSong(owner.id, { content: '{title: Viewer}\n[Am]Music' });
		expect(song.pinnedTone).toBeNull();
		expect(song.pinnedNotation).toBeNull();
		expect(song.pinnedInstrument).toBeNull();
		expect(song.pinnedChorusMode).toBeNull();
		expect(song.pinnedChordsMode).toBeNull();
		expect(song.pinnedChordsSize).toBeNull();
		expect(song.pinnedChordsRows).toBeNull();
		expect(song.pinnedChordsScrollGlow).toBeNull();
		await updateSong(owner.id, song.id, {
			pinnedTone: 9,
			pinnedNotation: 'special-solfege',
			pinnedInstrument: 'ukulele',
			pinnedChorusMode: 'expanded',
			pinnedChordsMode: 'above',
			pinnedChordsSize: 150,
			pinnedChordsRows: 3,
			pinnedChordsScrollGlow: false
		});
		expect(await getSong(owner.id, song.id)).toMatchObject({
			pinnedTone: 9,
			pinnedNotation: 'special-solfege',
			pinnedInstrument: 'ukulele',
			pinnedChorusMode: 'expanded',
			pinnedChordsMode: 'above',
			pinnedChordsSize: 150,
			pinnedChordsRows: 3,
			pinnedChordsScrollGlow: false
		});
		await expect(updateSong(other.id, song.id, { pinnedTone: 0 })).rejects.toMatchObject({
			status: 404
		});
		await expect(updateSong(owner.id, song.id, { pinnedTone: 12 })).rejects.toThrow('Pinned tone');
		await expect(updateSong(owner.id, song.id, { pinnedNotation: 'invalid' })).rejects.toThrow(
			'Pinned notation'
		);
		await expect(updateSong(owner.id, song.id, { pinnedInstrument: 'banjo' })).rejects.toThrow(
			'Pinned instrument'
		);
		await expect(updateSong(owner.id, song.id, { pinnedChordsMode: 'invalid' })).rejects.toThrow(
			'Pinned chords mode'
		);
		await expect(updateSong(owner.id, song.id, { pinnedChordsSize: 55 })).rejects.toThrow(
			'Pinned chords size'
		);
		await expect(updateSong(owner.id, song.id, { pinnedChordsRows: 6 })).rejects.toThrow(
			'Pinned chords rows'
		);
		await expect(updateSong(owner.id, song.id, { pinnedChordsScrollGlow: 'no' })).rejects.toThrow(
			'Pinned chords scroll glow'
		);
		await updateSong(owner.id, song.id, { pinnedInstrument: 'piano' });
		expect((await getSong(owner.id, song.id)).pinnedInstrument).toBe('piano');
		await updateSong(owner.id, song.id, {
			pinnedTone: null,
			pinnedNotation: null,
			pinnedInstrument: null,
			pinnedChorusMode: null,
			pinnedChordsMode: null,
			pinnedChordsSize: null,
			pinnedChordsRows: null,
			pinnedChordsScrollGlow: null
		});
		expect(await getSong(owner.id, song.id)).toMatchObject({
			pinnedTone: null,
			pinnedNotation: null,
			pinnedInstrument: null,
			pinnedChorusMode: null,
			pinnedChordsMode: null,
			pinnedChordsSize: null,
			pinnedChordsRows: null,
			pinnedChordsScrollGlow: null
		});
		await deleteUser(owner.id);
		await deleteUser(other.id);
	});

	it('indexes the ChordPro title and requires it on every content save', async () => {
		const user = await createUser({
			email: 'title@example.com',
			password: 'long-test-password-title'
		});
		expect(() => createSong(user.id, { content: '[C]No title' })).toThrow('{title: ...}');
		const song = await createSong(user.id, {
			title: 'Ignored',
			content: '{title: First}\n[C]Text'
		});
		expect(song.title).toBe('First');
		const updated = await updateSong(user.id, song.id, { content: '{t: Second}\n[D]Text' });
		expect(updated.title).toBe('Second');
		await expect(updateSong(user.id, song.id, { content: '[E]No title' })).rejects.toThrow(
			'{title: ...}'
		);
		expect((await getSong(user.id, song.id)).title).toBe('Second');
		const tagged = await updateSong(user.id, song.id, {
			content: '{title: Second}\n{tag: Acústico}\n[D]Text'
		});
		expect((await getSong(user.id, tagged.id)).tags).toEqual([]);
		expect((await getSong(user.id, tagged.id)).content).not.toContain('{tag:');
		await updateSong(user.id, song.id, { content: '{title: Second}\n[D]Text' });
		expect((await getSong(user.id, song.id)).tags).toEqual([]);
		await deleteUser(user.id);
	});

	it('stores letter chords even when a client saves solfege or Roman notation', async () => {
		const user = await createUser({
			email: 'letter-chords@example.com',
			password: 'long-test-password-letters'
		});
		const song = await createSong(user.id, {
			content: '{title: Notation}\n{key: Do}\n[la7] [V7]'
		});
		expect((await getSong(user.id, song.id)).content).toContain('{key: C}\n[Am7] [G7]');
		await updateSong(user.id, song.id, { content: '{title: Notation}\n[Solm7] [Do/Mi]' });
		expect((await getSong(user.id, song.id)).content).toContain('[Gm7] [C/E]');
		await deleteUser(user.id);
	});

	it('keeps libraries private, preserves collection order, and cascades user deletion', async () => {
		const a = await createUser({ email: 'a@example.com', password: 'long-test-password-a' });
		const b = await createUser({ email: 'b@example.com', password: 'long-test-password-b' });
		const song1 = await createSong(a.id, { content: '{title: Alpha}\n[C]One' });
		const song2 = await createSong(a.id, { content: '{title: Beta}\n[G]Two' });
		const collection = await createCollection(a.id, { name: 'Setlist' });
		const tag = await createTag(a.id, { name: 'Acoustic' });
		await setCollectionSongs(a.id, collection.id, [song2.id, song1.id]);
		await setSongTags(a.id, song1.id, [tag.id]);
		expect((await getSong(a.id, song1.id)).content).not.toContain('{tag: Acoustic}');
		expect((await getSong(a.id, song1.id)).tags.map((link) => link.tag.name)).toEqual(['Acoustic']);
		expect(
			(
				await db.collectionSong.findMany({
					where: { collectionId: collection.id },
					orderBy: { position: 'asc' }
				})
			).map((entry) => entry.songId)
		).toEqual([song2.id, song1.id]);
		await setCollectionSongs(a.id, collection.id, [song1.id, song2.id]);
		expect(
			(
				await db.collectionSong.findMany({
					where: { collectionId: collection.id },
					orderBy: { position: 'asc' }
				})
			).map((entry) => entry.songId)
		).toEqual([song1.id, song2.id]);
		expect(await listSongs(b.id)).toEqual([]);
		await expect(getSong(b.id, song1.id)).rejects.toMatchObject({ status: 404 });
		await expect(setCollectionSongs(b.id, collection.id, [song1.id])).rejects.toMatchObject({
			status: 404
		});
		await deleteUser(a.id);
		expect(await db.song.count({ where: { ownerId: a.id } })).toBe(0);
		expect(await db.collection.count({ where: { ownerId: a.id } })).toBe(0);
		expect(await db.tag.count({ where: { ownerId: a.id } })).toBe(0);
		await deleteUser(b.id);
	});

	it('protects the last administrator', async () => {
		const first = await db.user.findUniqueOrThrow({ where: { email: 'seed@example.com' } });
		expect(await db.user.count({ where: { isAdmin: true } })).toBe(1);
		await expect(deleteUser(first.id)).rejects.toMatchObject({ status: 409 });
		await expect(updateUser(first.id, { isAdmin: false })).rejects.toMatchObject({ status: 409 });
		const second = await createUser({
			email: 'admin2@example.com',
			password: 'long-test-password-b',
			isAdmin: true
		});
		await updateUser(first.id, { isAdmin: false });
		await deleteUser(first.id);
		expect((await db.user.findUnique({ where: { id: second.id } }))?.isAdmin).toBe(true);
	});

	it('keeps notifications private, marks them read, deletes them and cascades with the user', async () => {
		const owner = await createUser({
			email: 'alerts@example.com',
			password: 'long-test-password-a'
		});
		const other = await createUser({
			email: 'other-alerts@example.com',
			password: 'long-test-password-b'
		});
		const entry = await createNotification(owner.id, {
			kind: 'success',
			title: 'Imported',
			body: 'One song'
		});
		expect((await listNotifications(owner.id)).map((item) => item.id)).toEqual([entry.id]);
		expect(await listNotifications(other.id)).toEqual([]);
		await expect(markNotificationRead(other.id, entry.id)).rejects.toMatchObject({ status: 404 });
		await expect(deleteNotification(other.id, entry.id)).rejects.toMatchObject({ status: 404 });
		expect((await markNotificationRead(owner.id, entry.id)).readAt).not.toBeNull();
		await deleteNotification(owner.id, entry.id);
		expect(await listNotifications(owner.id)).toEqual([]);
		await createNotification(owner.id, { kind: 'error', title: 'Failed', body: 'Bad file' });
		await createNotification(owner.id, { kind: 'info', title: 'Another', body: '' });
		const otherEntry = await createNotification(other.id, {
			kind: 'info',
			title: 'Private',
			body: ''
		});
		await deleteAllNotifications(owner.id);
		expect(await listNotifications(owner.id)).toEqual([]);
		expect((await listNotifications(other.id)).map((item) => item.id)).toEqual([otherEntry.id]);
		await createNotification(owner.id, { kind: 'error', title: 'Failed', body: 'Bad file' });
		await deleteUser(owner.id);
		expect(await db.notification.count({ where: { ownerId: owner.id } })).toBe(0);
		await deleteUser(other.id);
	});
});
