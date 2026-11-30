import { describe, expect, it } from 'vitest';
import { matchingProviders, parseConversion, parseDiscovery, parseFormats } from './provider.js';

describe('provider protocol', () => {
	it('recognizes file import capability without requiring future types', () => {
		expect(
			parseDiscovery({
				name: 'PDF converter',
				auth: { versions: [0] },
				types: { importer: { versions: [0], file: { versions: [0] } }, exporter: {} }
			})
		).toEqual({ name: 'PDF converter', fileImporter: true });
		expect(parseDiscovery({ name: 'Other provider', auth: { versions: [0] }, types: {} })).toEqual({
			name: 'Other provider',
			fileImporter: false
		});
		expect(() => parseDiscovery({ name: 'Old', auth: { versions: [1] }, types: {} })).toThrow();
	});

	it('validates formats and selects matching providers in configured order', () => {
		const formats = parseFormats({
			formats: [{ id: 'pdf', extensions: ['.pdf'], mediaTypes: ['application/pdf'] }]
		});
		const first = { id: 'one', name: 'One', outputFormat: 'chordpro' as const, formats };
		const second = { ...first, id: 'two', name: 'Two' };
		expect(matchingProviders('Song.PDF', [first, second])).toEqual([first, second]);
		expect(matchingProviders('Song.docx', [first])).toEqual([]);
		expect(() =>
			parseFormats({ formats: [{ id: 'bad', extensions: ['pdf'], mediaTypes: [] }] })
		).toThrow();
	});

	it('rejects missing, oversized and multi-song conversions', () => {
		expect(parseConversion({ content: '{title: Song}\n[C]Hello' })).toBe('{title: Song}\n[C]Hello');
		expect(() => parseConversion({ content: ' ' })).toThrow();
		expect(() => parseConversion({ content: '{title: A}\n{new_song}\n{title: B}' })).toThrow();
	});
});
