import { cleanUserPreferencesPatch, defaultUserPreferences } from '#lib/core/user-preferences.js';
import { db } from './db.js';
import { pruneExpiredTrash } from './trash.js';

export async function updateOwnPreferences(userId: string, input: Record<string, unknown>) {
	const patch = cleanUserPreferencesPatch(input);
	const data = { ...patch, viewerStyles: patch.viewerStyles ?? undefined };
	const user = await db.user.update({
		where: { id: userId },
		data,
		select: {
			useTrash: true,
			trashRetentionDays: true,
			majorChordExtensions: true,
			minorChordExtensions: true,
			chordPickerOrder: true,
			defaultNotation: true,
			copyrightPosition: true,
			accidentalMode: true,
			defaultInstrument: true,
			defaultChorusMode: true,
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
	return {
		...user,
		majorChordExtensions: (user.majorChordExtensions ??
			defaultUserPreferences.majorChordExtensions) as string[],
		minorChordExtensions: (user.minorChordExtensions ??
			defaultUserPreferences.minorChordExtensions) as string[],
		viewerStyles: user.viewerStyles ?? defaultUserPreferences.viewerStyles
	};
}
