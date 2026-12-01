import { describe, expect, it } from 'vitest';
import {
	chordsModes,
	cleanSongViewerPins,
	viewerInstruments,
	viewerNotations
} from './viewer-preferences.js';

describe('viewer notation preferences', () => {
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
