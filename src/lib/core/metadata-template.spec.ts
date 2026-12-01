import { describe, expect, it } from 'vitest';
import { expandMetadataTemplate, parseMetadataTemplate } from './metadata-template.js';
import { bisMetadataNames, defaultBisMarkerTemplate } from './user-preferences.js';

describe('metadata text substitution', () => {
	it('uses the controlling value in a conditional and picks the correct bis marker', () => {
		expect(expandMetadataTemplate(defaultBisMarkerTemplate, {}, bisMetadataNames)).toBe('(bis)');
		expect(
			expandMetadataTemplate(
				defaultBisMarkerTemplate,
				{ 'chordrrific.bis.repeat': 3 },
				bisMetadataNames
			)
		).toBe('(x3)');
	});

	it('supports direct, optional, equality and nested substitutions', () => {
		const meta = { 'chordrrific.bis.label': 'Tenores', 'chordrrific.bis.repeat': 2 };
		expect(
			expandMetadataTemplate(
				'%{chordrrific.bis.label}: %{chordrrific.bis.repeat}',
				meta,
				bisMetadataNames
			)
		).toBe('Tenores: 2');
		expect(
			expandMetadataTemplate(
				'%{chordrrific.bis.repeat=2|x%{} %{chordrrific.bis.label|(%{})}|other}',
				meta,
				bisMetadataNames
			)
		).toBe('x2 (Tenores)');
		expect(
			expandMetadataTemplate('%{chordrrific.bis.repeat=3|three|not three}', meta, bisMetadataNames)
		).toBe('not three');
		expect(expandMetadataTemplate('%{chordrrific.bis.label|(%{})}', {}, bisMetadataNames)).toBe('');
	});

	it('treats inserted values as literal text and supports escaped separators', () => {
		expect(expandMetadataTemplate('%{label|%{} \\| done}', { label: 'a|b}\\c' })).toBe(
			'a|b}\\c | done'
		);
	});

	it('rejects unsupported or malformed expressions', () => {
		expect(() => parseMetadataTemplate('%{unknown}', bisMetadataNames)).toThrow('Unsupported');
		expect(() => parseMetadataTemplate('%{chordrrific.bis.repeat|oops', bisMetadataNames)).toThrow(
			'Unclosed'
		);
	});
});
