import { error } from '@sveltejs/kit';
import { cleanSongContent } from '#lib/core/validation.js';
import { titleFromChordPro } from '#lib/core/song-title.js';
import { formatChordPro } from '#lib/core/chordpro-format.js';
import { db } from './db.js';

type Scope = 'global' | 'user';

function templateContent(input: Record<string, unknown>) {
	const content = formatChordPro(cleanSongContent(input.content));
	return { content, title: titleFromChordPro(content) };
}

async function saveWithUniqueTitle<T>(save: () => Promise<T>): Promise<T> {
	try {
		return await save();
	} catch (cause) {
		if (cause && typeof cause === 'object' && 'code' in cause && cause.code === 'P2002') {
			error(409, 'A template with this name already exists in this group');
		}
		throw cause;
	}
}

export function listTemplates(userId: string) {
	return db.songTemplate.findMany({
		where: { OR: [{ ownerId: null }, { ownerId: userId }] },
		orderBy: [{ title: 'asc' }, { id: 'asc' }]
	});
}

export async function createTemplate(
	user: { id: string; isAdmin: boolean },
	scope: Scope,
	input: Record<string, unknown>
) {
	if (scope === 'global' && !user.isAdmin)
		error(403, 'Only administrators can manage global templates');
	const data = templateContent(input);
	const ownerId = scope === 'global' ? null : user.id;
	return saveWithUniqueTitle(() => db.songTemplate.create({ data: { ...data, ownerId } }));
}

async function editableTemplate(user: { id: string; isAdmin: boolean }, id: string) {
	const template = await db.songTemplate.findFirst({
		where: { id, OR: [{ ownerId: user.id }, ...(user.isAdmin ? [{ ownerId: null }] : [])] }
	});
	if (!template) error(404, 'Template not found');
	return template;
}

export async function updateTemplate(
	user: { id: string; isAdmin: boolean },
	id: string,
	input: Record<string, unknown>
) {
	await editableTemplate(user, id);
	const data = templateContent(input);
	return saveWithUniqueTitle(() => db.songTemplate.update({ where: { id }, data }));
}

export async function deleteTemplate(user: { id: string; isAdmin: boolean }, id: string) {
	const template = await editableTemplate(user, id);
	const preference = await db.user.findUniqueOrThrow({
		where: { id: user.id },
		select: { useTrash: true }
	});
	return db.$transaction(async (tx) => {
		let trashId: string | null = null;
		if (preference.useTrash)
			trashId = (
				await tx.trashItem.create({
					data: {
						ownerId: user.id,
						kind: 'template',
						title: template.title,
						content: template.content,
						snapshot: {
							global: template.ownerId === null,
							createdAt: template.createdAt.toISOString(),
							updatedAt: template.updatedAt.toISOString()
						}
					}
				})
			).id;
		await tx.songTemplate.delete({ where: { id } });
		return trashId;
	});
}
