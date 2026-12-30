export const tutorialSectionIds = [
	'library',
	'viewer',
	'presentation',
	'collections',
	'editing',
	'menus',
	'admin'
] as const;

export type TutorialSectionId = (typeof tutorialSectionIds)[number];

export function availableTutorialSections(
	isAdmin: boolean,
	hasCollections = false
): readonly TutorialSectionId[] {
	return tutorialSectionIds.filter(
		(id) => (isAdmin || id !== 'admin') && (hasCollections || id !== 'collections')
	);
}

export function tutorialStorageKey(userId: string): string {
	return `chordrrific-tutorial-v3:${userId}`;
}

export function previousTutorialStorageKey(userId: string): string {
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
				(id === 'library' || id === 'admin') &&
				value.includes(id) &&
				(id !== 'library' || (value.includes('find') && value.includes('organize')))
		);
	} catch {
		return [];
	}
}

export function migratePreviousTutorialProgress(raw: string | null): TutorialSectionId[] {
	if (!raw) return [];
	try {
		const value: unknown = JSON.parse(raw);
		if (!Array.isArray(value)) return [];
		return tutorialSectionIds.filter(
			(id) => (id === 'library' || id === 'admin') && value.includes(id)
		);
	} catch {
		return [];
	}
}

export function tutorialIsComplete(
	completed: readonly string[],
	isAdmin: boolean,
	hasCollections = false
): boolean {
	return availableTutorialSections(isAdmin, hasCollections).every((id) => completed.includes(id));
}
