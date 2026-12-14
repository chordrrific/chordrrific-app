import { describe, expect, it } from 'vitest';
import { shouldRedirectNotFoundPage } from './not-found-page.js';

const navigation = {
	status: 404,
	method: 'GET',
	pathname: '/app/tags',
	accept: 'text/html,application/xhtml+xml',
	isDataRequest: false
};

describe('not found page redirect', () => {
	it('redirects unknown browser pages', () => {
		expect(shouldRedirectNotFoundPage(navigation)).toBe(true);
		expect(shouldRedirectNotFoundPage({ ...navigation, pathname: '/unlisted' })).toBe(true);
	});

	it('keeps API, asset, data and non-404 responses intact', () => {
		for (const changes of [
			{ pathname: '/api/songs/missing' },
			{ pathname: '/api' },
			{ pathname: '/app' },
			{ accept: 'image/png' },
			{ isDataRequest: true },
			{ method: 'POST' },
			{ status: 500 }
		]) {
			expect(shouldRedirectNotFoundPage({ ...navigation, ...changes })).toBe(false);
		}
	});
});
