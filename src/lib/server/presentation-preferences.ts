import {
	cleanUserPreferencesPatch,
	defaultUserPreferences,
	type UserPreferences
} from '#lib/core/user-preferences.js';
import { ValidationError } from '#lib/core/validation.js';
import { db } from './db.js';

const visualKeys = [
	'metadataSeparator',
	'defaultNotation',
	'copyrightPosition',
	'accidentalMode',
	'minorChordDisplaySuffix',
	'extensionPosition',
	'defaultInstrument',
	'defaultChorusMode',
	'automaticNumbering',
	'defaultChordsMode',
	'defaultChordsSize',
	'defaultChordsRows',
	'defaultChordsScrollGlow',
	'showTranspose',
	'showInitialTranspose',
	'showTransposeArrow',
	'transposeTextTemplate',
	'bisMarkerTemplate',
	'viewerStyles'
] as const satisfies readonly (keyof UserPreferences)[];

export function isVisualPreferencePatch(patch: Partial<UserPreferences>): boolean {
	return visualKeys.some((key) => patch[key] !== undefined);
}

export function parsePresentationVisualPreferences(input: unknown): UserPreferences {
	if (input === null || typeof input !== 'object' || Array.isArray(input)) {
		throw new ValidationError('Presentation preferences must be an object');
	}
	const record = input as Record<string, unknown>;
	const picked: Record<string, unknown> = {};
	for (const key of visualKeys) {
		if (record[key] !== undefined) picked[key] = record[key];
	}
	if (picked.viewerStyles === null) picked.viewerStyles = defaultUserPreferences.viewerStyles;
	if (picked.automaticNumbering === null)
		picked.automaticNumbering = defaultUserPreferences.automaticNumbering;
	return { ...defaultUserPreferences, ...cleanUserPreferencesPatch(picked) };
}

export async function loadPresentationVisualPreferences(userId: string): Promise<UserPreferences> {
	const user = await db.user.findUniqueOrThrow({ where: { id: userId } });
	return parsePresentationVisualPreferences(user);
}
