import { chorusModes, viewerInstruments, viewerNotations } from './viewer-preferences.js';
import { parseMetadataTemplate } from './metadata-template.js';
import { ValidationError } from './validation.js';

export const defaultBisMarkerTemplate = '%{chordrrific.bis.repeat|(x%{})|(bis)}';
export const bisMetadataNames = new Set(['chordrrific.bis.label', 'chordrrific.bis.repeat']);
export const accidentalModes = ['sharp', 'flat', 'directional'] as const;
export type AccidentalMode = (typeof accidentalModes)[number];

export interface UserPreferences {
	defaultNotation: (typeof viewerNotations)[number];
	accidentalMode: AccidentalMode;
	defaultInstrument: (typeof viewerInstruments)[number];
	defaultChorusMode: (typeof chorusModes)[number];
	bisMarkerTemplate: string;
	exportCollections: boolean;
	exportTags: boolean;
}

export const defaultUserPreferences: UserPreferences = {
	defaultNotation: 'solfege',
	accidentalMode: 'sharp',
	defaultInstrument: 'guitar',
	defaultChorusMode: 'label',
	bisMarkerTemplate: defaultBisMarkerTemplate,
	exportCollections: true,
	exportTags: true
};

export function cleanUserPreferencesPatch(
	input: Record<string, unknown>
): Partial<UserPreferences> {
	const patch: Partial<UserPreferences> = {};
	for (const key of Object.keys(input)) {
		switch (key) {
			case 'defaultNotation':
				if (!viewerNotations.some((value) => value === input[key]))
					throw new ValidationError('Invalid default notation');
				patch.defaultNotation = input[key] as UserPreferences['defaultNotation'];
				break;
			case 'accidentalMode':
				if (!accidentalModes.some((value) => value === input[key]))
					throw new ValidationError('Invalid accidental mode');
				patch.accidentalMode = input[key] as AccidentalMode;
				break;
			case 'defaultInstrument':
				if (!viewerInstruments.some((value) => value === input[key]))
					throw new ValidationError('Invalid default instrument');
				patch.defaultInstrument = input[key] as UserPreferences['defaultInstrument'];
				break;
			case 'defaultChorusMode':
				if (!chorusModes.some((value) => value === input[key]))
					throw new ValidationError('Invalid default chorus mode');
				patch.defaultChorusMode = input[key] as UserPreferences['defaultChorusMode'];
				break;
			case 'bisMarkerTemplate':
				if (typeof input[key] !== 'string' || !input[key] || input[key].length > 500)
					throw new ValidationError('Bis text must contain 1–500 characters');
				parseMetadataTemplate(input[key], bisMetadataNames);
				patch.bisMarkerTemplate = input[key];
				break;
			case 'exportCollections':
				if (typeof input[key] !== 'boolean')
					throw new ValidationError('exportCollections must be a boolean');
				patch.exportCollections = input[key];
				break;
			case 'exportTags':
				if (typeof input[key] !== 'boolean')
					throw new ValidationError('exportTags must be a boolean');
				patch.exportTags = input[key];
				break;
			default:
				throw new ValidationError(`Unknown user preference: ${key}`);
		}
	}
	return patch;
}
