import { offsetForTone, type SongKey } from './viewer-music.js';

export interface GeneralViewerSettings {
	tone: 'original' | number;
}

export const generalViewerSettings: GeneralViewerSettings = {
	tone: 'original'
};

export function generalToneOffset(original: SongKey): number {
	return generalViewerSettings.tone === 'original'
		? 0
		: offsetForTone(original, generalViewerSettings.tone);
}
