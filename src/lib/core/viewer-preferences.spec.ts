import { describe, expect, it } from 'vitest';
import {
	chordsModes,
	chordsRowsValues,
	chordsSizeRange,
	cleanSongViewerPins,
	resolveSongViewerPins,
	type SongViewerPins,
	viewerInstruments,
	viewerNotations
} from './viewer-preferences.js';

describe('viewer notation preferences', () => {
	it('resolves every pin independently and preserves false and zero overrides', () => {
		const song: SongViewerPins = {
			pinnedTone: 5,
			pinnedNotation: 'symbol',
			pinnedInstrument: 'guitar',
			pinnedChorusMode: 'label',
			pinnedChordsMode: 'above',
			pinnedChordsSize: 120,
			pinnedChordsRows: 3,
			pinnedChordsScrollGlow: true
		};
		expect(resolveSongViewerPins(song, null)).toEqual(song);
		expect(
			resolveSongViewerPins(song, {
				pinnedTone: 0,
				pinnedNotation: null,
				pinnedChordsRows: 0,
				pinnedChordsScrollGlow: false
			})
		).toEqual({
			...song,
			pinnedTone: 0,
			pinnedChordsRows: 0,
			pinnedChordsScrollGlow: false
		});
	});
	it('keeps hidden notation last and accepts it as a song preference', () => {
		expect(viewerNotations.at(-1)).toBe('hidden');
		expect(cleanSongViewerPins({ pinnedNotation: 'hidden' })).toEqual({
			pinnedNotation: 'hidden'
		});
	});

	it('accepts only supported pinned instruments and allows removing a pin', () => {
		expect(viewerInstruments).toEqual(['guitar', 'ukulele', 'piano']);
		for (const instrument of viewerInstruments) {
			expect(cleanSongViewerPins({ pinnedInstrument: instrument })).toEqual({
				pinnedInstrument: instrument
			});
		}
		expect(cleanSongViewerPins({ pinnedInstrument: null })).toEqual({ pinnedInstrument: null });
		expect(() => cleanSongViewerPins({ pinnedInstrument: 'banjo' })).toThrow(
			'Pinned instrument is invalid'
		);
	});

	it('accepts only supported pinned chords modes and allows removing a pin', () => {
		expect(chordsModes).toEqual(['hidden', 'above', 'below']);
		for (const mode of chordsModes) {
			expect(cleanSongViewerPins({ pinnedChordsMode: mode })).toEqual({
				pinnedChordsMode: mode
			});
		}
		expect(cleanSongViewerPins({ pinnedChordsMode: null })).toEqual({ pinnedChordsMode: null });
		expect(() => cleanSongViewerPins({ pinnedChordsMode: 'inline' })).toThrow(
			'Pinned chords mode is invalid'
		);
	});

	it('accepts only supported pinned chords sizes and rows and allows removing them', () => {
		expect(chordsSizeRange).toEqual({ min: 50, max: 200, step: 10 });
		expect(chordsRowsValues).toEqual([0, 1, 2, 3, 4, 5]);
		expect(cleanSongViewerPins({ pinnedChordsSize: 150 })).toEqual({ pinnedChordsSize: 150 });
		expect(cleanSongViewerPins({ pinnedChordsSize: null })).toEqual({ pinnedChordsSize: null });
		expect(() => cleanSongViewerPins({ pinnedChordsSize: 55 })).toThrow('Pinned chords size');
		expect(() => cleanSongViewerPins({ pinnedChordsSize: 300 })).toThrow('Pinned chords size');
		expect(cleanSongViewerPins({ pinnedChordsRows: 0 })).toEqual({ pinnedChordsRows: 0 });
		expect(cleanSongViewerPins({ pinnedChordsRows: 5 })).toEqual({ pinnedChordsRows: 5 });
		expect(cleanSongViewerPins({ pinnedChordsRows: null })).toEqual({ pinnedChordsRows: null });
		expect(() => cleanSongViewerPins({ pinnedChordsRows: 6 })).toThrow('Pinned chords rows');
		expect(() => cleanSongViewerPins({ pinnedChordsRows: -1 })).toThrow('Pinned chords rows');
		expect(cleanSongViewerPins({ pinnedChordsScrollGlow: false })).toEqual({
			pinnedChordsScrollGlow: false
		});
		expect(cleanSongViewerPins({ pinnedChordsScrollGlow: null })).toEqual({
			pinnedChordsScrollGlow: null
		});
		expect(() => cleanSongViewerPins({ pinnedChordsScrollGlow: 'no' })).toThrow(
			'Pinned chords scroll glow'
		);
	});

	it('validates the other pins without changing omitted values', () => {
		expect(cleanSongViewerPins({})).toEqual({});
		expect(
			cleanSongViewerPins({
				pinnedTone: 0,
				pinnedNotation: 'solfege',
				pinnedChorusMode: 'expanded'
			})
		).toEqual({
			pinnedTone: 0,
			pinnedNotation: 'solfege',
			pinnedChorusMode: 'expanded'
		});
		expect(cleanSongViewerPins({ pinnedTone: null, pinnedChorusMode: null })).toEqual({
			pinnedTone: null,
			pinnedChorusMode: null
		});
		for (const invalid of [-1, 12, 1.5, '2']) {
			expect(() => cleanSongViewerPins({ pinnedTone: invalid })).toThrow('Pinned tone');
		}
		expect(() => cleanSongViewerPins({ pinnedNotation: 'unknown' })).toThrow('Pinned notation');
		expect(() => cleanSongViewerPins({ pinnedChorusMode: 'unknown' })).toThrow(
			'Pinned chorus mode'
		);
	});
});
