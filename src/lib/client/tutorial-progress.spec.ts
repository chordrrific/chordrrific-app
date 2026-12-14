import { describe, expect, it } from 'vitest';
import {
	parseTutorialProgress,
	migrateTutorialProgress,
	legacyTutorialStorageKey,
	availableTutorialSections,
	tutorialIsComplete,
	tutorialSectionIds,
	tutorialStorageKey
} from './tutorial-progress.js';

describe('tutorial progress', () => {
	it('keeps progress separate for each user', () => {
		expect(tutorialStorageKey('alice')).not.toBe(tutorialStorageKey('bob'));
		expect(tutorialStorageKey('alice')).not.toBe(legacyTutorialStorageKey('alice'));
	});

	it('accepts known completed sections and ignores malformed or obsolete entries', () => {
		expect(
			parseTutorialProgress('["viewer","collections","tags","editor","viewer","library"]')
		).toEqual(['library', 'viewer']);
		expect(parseTutorialProgress('{broken')).toEqual([]);
		expect(parseTutorialProgress('{}')).toEqual([]);
	});

	it('autostarts only while a section remains unfinished', () => {
		expect(tutorialIsComplete(tutorialSectionIds, true)).toBe(true);
		expect(tutorialIsComplete(availableTutorialSections(false), false)).toBe(true);
		expect(
			tutorialIsComplete(
				tutorialSectionIds.filter((id) => id !== 'assistantEditor'),
				true
			)
		).toBe(false);
	});

	it('migrates the three old library tours only when all were completed', () => {
		expect(migrateTutorialProgress('["library","find","organize","viewer"]')).toEqual([
			'library',
			'viewer'
		]);
		expect(migrateTutorialProgress('["library","find","viewer"]')).toEqual(['viewer']);
	});
});
