import { describe, expect, it } from 'vitest';
import { handleAppBack, registerAppBackHandler } from './app-back.js';

describe('application back handlers', () => {
	it('closes the newest visible dialog before its parent and the page', () => {
		const closed: string[] = [];
		const unregisterPage = registerAppBackHandler(() => {
			closed.push('page');
			return true;
		});
		const unregisterParent = registerAppBackHandler(() => {
			closed.push('parent');
			return true;
		}, 100);
		const unregisterChild = registerAppBackHandler(() => {
			closed.push('child');
			return true;
		}, 100);
		try {
			expect(handleAppBack()).toBe(true);
			unregisterChild();
			expect(handleAppBack()).toBe(true);
			unregisterParent();
			expect(handleAppBack()).toBe(true);
			expect(closed).toEqual(['child', 'parent', 'page']);
		} finally {
			unregisterChild();
			unregisterParent();
			unregisterPage();
		}
	});

	it('skips inactive layers and reports when the route must handle back', () => {
		const unregister = registerAppBackHandler(() => false, 100);
		try {
			expect(handleAppBack()).toBe(false);
		} finally {
			unregister();
		}
	});
});
