import { describe, expect, it } from 'vitest';
import { songMetadata } from './song-metadata.js';

describe('ChordPro metadata', () => {
	it('reads repeated tags and card/filter fields from standalone directives', () => {
		const metadata = songMetadata(
			'{title: Test}\n{artist: Amaral}\n{album: Pájaros}\n{year: 2008}\n{tag: Pop}\n{tag: pop}\n{tag: Directo}\nLa [C]voz'
		);
		expect(metadata.artist).toEqual(['Amaral']);
		expect(metadata.album).toEqual(['Pájaros']);
		expect(metadata.year).toEqual(['2008']);
		expect(metadata.tag).toEqual(['Pop', 'Directo']);
	});
});
