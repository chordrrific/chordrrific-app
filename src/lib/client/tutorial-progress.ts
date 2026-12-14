export const tutorialSectionIds = [
	'library',
	'viewer',
	'assistantEditor',
	'textEditor',
	'chordPicker',
	'import',
	'preferences',
	'admin'
] as const;

export type TutorialSectionId = (typeof tutorialSectionIds)[number];

export function availableTutorialSections(isAdmin: boolean): readonly TutorialSectionId[] {
	return isAdmin ? tutorialSectionIds : tutorialSectionIds.filter((id) => id !== 'admin');
}

export function tutorialStorageKey(userId: string): string {
	return `chordrrific-tutorial-v2:${userId}`;
}

export function legacyTutorialStorageKey(userId: string): string {
	return `chordrrific-tutorial-v1:${userId}`;
}

export function parseTutorialProgress(raw: string | null): TutorialSectionId[] {
	if (!raw) return [];
	try {
		const value: unknown = JSON.parse(raw);
		if (!Array.isArray(value)) return [];
		return tutorialSectionIds.filter((id) => value.includes(id));
	} catch {
		return [];
	}
}

export function migrateTutorialProgress(raw: string | null): TutorialSectionId[] {
	if (!raw) return [];
	try {
		const value: unknown = JSON.parse(raw);
		if (!Array.isArray(value)) return [];
		return tutorialSectionIds.filter(
			(id) =>
				value.includes(id) &&
				(id !== 'library' || (value.includes('find') && value.includes('organize')))
		);
	} catch {
		return [];
	}
}

export function tutorialIsComplete(completed: readonly string[], isAdmin: boolean): boolean {
	return availableTutorialSections(isAdmin).every((id) => completed.includes(id));
}
