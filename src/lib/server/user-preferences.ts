import { cleanUserPreferencesPatch, defaultUserPreferences } from '#lib/core/user-preferences.js';
import { numberedSectionKinds } from '#lib/core/automatic-numbering.js';
import { db } from './db.js';
import { pruneExpiredTrash } from './trash.js';
import {
	isVisualPreferencePatch,
	parsePresentationVisualPreferences
} from './presentation-preferences.js';
import { refreshActivePresentationPreferences } from './presentations.js';

export async function updateOwnPreferences(userId: string, input: Record<string, unknown>) {
	const patch = cleanUserPreferencesPatch(input);
	const automaticNumbering = patch.automaticNumbering;
	const data = {
		...patch,
		automaticNumbering: automaticNumbering
			? Object.fromEntries(
					numberedSectionKinds.map((kind) => [
						kind,
						{
							enabled: automaticNumbering[kind].enabled,
							format: automaticNumbering[kind].format,
							labelSeparator: automaticNumbering[kind].labelSeparator
						}
					])
				)
			: undefined,
		viewerStyles: patch.viewerStyles ?? undefined
	};
	const user = await db.user.update({
		where: { id: userId },
		data,
		select: {
			useTrash: true,
			trashRetentionDays: true,
			defaultNotation: true,
			copyrightPosition: true,
			accidentalMode: true,
			minorChordDisplaySuffix: true,
			extensionPosition: true,
			defaultInstrument: true,
			defaultChorusMode: true,
			automaticNumbering: true,
			defaultChordsMode: true,
			defaultChordsSize: true,
			defaultChordsRows: true,
			defaultChordsScrollGlow: true,
			showTranspose: true,
			showInitialTranspose: true,
			showTransposeArrow: true,
			transposeTextTemplate: true,
			metadataSeparator: true,
			bisMarkerTemplate: true,
			exportCollections: true,
			exportTags: true,
			preserveCreationDate: true,
			preserveModificationDate: true,
			preserveImportationDate: true,
			timeZone: true,
			viewerStyles: true
		}
	});
	if (patch.trashRetentionDays !== undefined) await pruneExpiredTrash(userId);
	if (isVisualPreferencePatch(patch)) {
		await refreshActivePresentationPreferences(userId, parsePresentationVisualPreferences(user));
	}
	return {
		...user,
		automaticNumbering: user.automaticNumbering ?? defaultUserPreferences.automaticNumbering,
		viewerStyles: user.viewerStyles ?? defaultUserPreferences.viewerStyles
	};
}
