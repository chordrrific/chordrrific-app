import { describe, expect, it } from 'vitest';
import {
	parseTutorialProgress,
	migrateTutorialProgress,
	migratePreviousTutorialProgress,
	legacyTutorialStorageKey,
	previousTutorialStorageKey,
	availableTutorialSections,
	tutorialIsComplete,
	tutorialSectionIds,
	tutorialStorageKey
} from './tutorial-progress.js';

describe('tutorial progress', () => {
	it('keeps progress separate for each user', () => {
		expect(tutorialStorageKey('alice')).not.toBe(tutorialStorageKey('bob'));
		expect(tutorialStorageKey('alice')).not.toBe(legacyTutorialStorageKey('alice'));
		expect(tutorialStorageKey('alice')).not.toBe(previousTutorialStorageKey('alice'));
	});

	it('accepts known completed sections and ignores malformed or unknown entries', () => {
		expect(
			parseTutorialProgress('["viewer","collections","tags","editing","viewer","library"]')
		).toEqual(['library', 'viewer', 'collections', 'editing']);
		expect(parseTutorialProgress('{broken')).toEqual([]);
		expect(parseTutorialProgress('{}')).toEqual([]);
	});

	it('autostarts only while a section remains unfinished', () => {
		expect(tutorialIsComplete(tutorialSectionIds, true)).toBe(true);
		expect(tutorialIsComplete(availableTutorialSections(false), false)).toBe(true);
		expect(availableTutorialSections(false, true)).toEqual([
			'library',
			'viewer',
			'presentation',
			'collections',
			'editing',
			'menus'
		]);
		expect(tutorialIsComplete(availableTutorialSections(false), false, true)).toBe(false);
		expect(
			tutorialIsComplete(
				tutorialSectionIds.filter((id) => id !== 'editing'),
				true
			)
		).toBe(false);
	});

	it('keeps previous completion but leaves the new presentation tour pending per user', () => {
		const previous = ['library', 'viewer', 'editing', 'menus'];
		expect(parseTutorialProgress(JSON.stringify(previous))).toEqual(previous);
		expect(tutorialIsComplete(previous, false)).toBe(false);
		expect(tutorialIsComplete([...previous, 'presentation'], false)).toBe(true);
		expect(tutorialStorageKey('alice')).not.toBe(tutorialStorageKey('bob'));
	});

	it('migrates the three old library tours only when all were completed', () => {
		expect(migrateTutorialProgress('["library","find","organize","viewer"]')).toEqual(['library']);
		expect(migrateTutorialProgress('["library","find","viewer"]')).toEqual([]);
	});

	it('keeps completed unchanged tours from the previous tutorial', () => {
		expect(
			migratePreviousTutorialProgress('["library","viewer","assistantEditor","admin"]')
		).toEqual(['library', 'admin']);
	});
});
