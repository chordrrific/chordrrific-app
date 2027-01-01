import {
	chorusModes,
	chordsModes,
	chordsRowsValues,
	chordsSizeRange,
	viewerInstruments,
	viewerNotations
} from './viewer-preferences.js';
import type { ChordsMode, ChordsRows } from './viewer-preferences.js';
import { parseMetadataTemplate } from './metadata-template.js';
import {
	defaultTransposeDisplayPreferences,
	transposeMetadataNames,
	type TransposeDisplayPreferences
} from './transpose-presentation.js';
import { ValidationError } from './validation.js';
import { cleanViewerStyles, defaultViewerStyles, type ViewerStyles } from './viewer-styles.js';
import {
	cleanAutomaticNumberingPreferences,
	defaultAutomaticNumberingPreferences,
	type AutomaticNumberingPreferences
} from './automatic-numbering.js';

export const defaultBisMarkerTemplate = '%{chordrrific.bis.repeat|(x%{})|(bis)}';
export const bisMetadataNames = new Set(['chordrrific.bis.label', 'chordrrific.bis.repeat']);
export const accidentalModes = ['sharp', 'flat', 'directional'] as const;
export type AccidentalMode = (typeof accidentalModes)[number];
export const minorChordDisplaySuffixes = ['m', 'mi', 'min', '-'] as const;
export type MinorChordDisplaySuffix = (typeof minorChordDisplaySuffixes)[number];
export const extensionPositions = ['normal', 'superscript', 'subscript', 'midline'] as const;
export type ExtensionPosition = (typeof extensionPositions)[number];
export function normalizeExtensionPosition(value: string): ExtensionPosition {
	return extensionPositions.find((position) => position === value) ?? 'normal';
}
export const copyrightPositions = ['top', 'bottom', 'hidden'] as const;
export type CopyrightPosition = (typeof copyrightPositions)[number];

export interface UserPreferences extends TransposeDisplayPreferences {
	useTrash: boolean;
	trashRetentionDays: number;
	metadataSeparator: string;
	defaultNotation: (typeof viewerNotations)[number];
	copyrightPosition: CopyrightPosition;
	accidentalMode: AccidentalMode;
	minorChordDisplaySuffix: MinorChordDisplaySuffix;
	extensionPosition: ExtensionPosition;
	defaultInstrument: (typeof viewerInstruments)[number];
	defaultChorusMode: (typeof chorusModes)[number];
	automaticNumbering: AutomaticNumberingPreferences;
	defaultChordsMode: ChordsMode;
	defaultChordsSize: number;
	defaultChordsRows: ChordsRows;
	defaultChordsScrollGlow: boolean;
	bisMarkerTemplate: string;
	exportCollections: boolean;
	exportTags: boolean;
	preserveCreationDate: boolean;
	preserveModificationDate: boolean;
	preserveImportationDate: boolean;
	timeZone: string;
	viewerStyles: ViewerStyles;
}

export const defaultUserPreferences: UserPreferences = {
	useTrash: true,
	trashRetentionDays: 30,
	metadataSeparator: ' / ',
	defaultNotation: 'solfege',
	copyrightPosition: 'top',
	accidentalMode: 'sharp',
	minorChordDisplaySuffix: 'm',
	extensionPosition: 'normal',
	defaultInstrument: 'guitar',
	defaultChorusMode: 'label',
	automaticNumbering: defaultAutomaticNumberingPreferences,
	defaultChordsMode: 'hidden',
	defaultChordsSize: 100,
	defaultChordsRows: 0,
	defaultChordsScrollGlow: true,
	...defaultTransposeDisplayPreferences,
	bisMarkerTemplate: defaultBisMarkerTemplate,
	exportCollections: true,
	exportTags: true,
	preserveCreationDate: true,
	preserveModificationDate: true,
	preserveImportationDate: true,
	timeZone: 'local',
	viewerStyles: defaultViewerStyles
};

export function cleanUserPreferencesPatch(
	input: Record<string, unknown>
): Partial<UserPreferences> {
	const patch: Partial<UserPreferences> = {};
	for (const key of Object.keys(input)) {
		switch (key) {
			case 'useTrash':
				if (typeof input[key] !== 'boolean')
					throw new ValidationError('useTrash must be a boolean');
				patch.useTrash = input[key];
				break;
			case 'trashRetentionDays':
				if (
					typeof input[key] !== 'number' ||
					!Number.isInteger(input[key]) ||
					input[key] < 1 ||
					input[key] > 60
				)
					throw new ValidationError('Trash retention must be between 1 and 60 days');
				patch.trashRetentionDays = input[key];
				break;
			case 'metadataSeparator':
				if (typeof input[key] !== 'string' || input[key].length > 100 || /[\r\n]/.test(input[key]))
					throw new ValidationError(
						'Metadata separator must contain at most 100 characters on one line'
					);
				patch.metadataSeparator = input[key];
				break;
			case 'copyrightPosition':
				if (!copyrightPositions.some((position) => position === input[key]))
					throw new ValidationError('Invalid copyright position');
				patch.copyrightPosition = input[key] as CopyrightPosition;
				break;
			case 'viewerStyles':
				patch.viewerStyles = cleanViewerStyles(input[key]);
				break;
			case 'automaticNumbering':
				patch.automaticNumbering = cleanAutomaticNumberingPreferences(input[key]);
				break;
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
			case 'minorChordDisplaySuffix':
				if (!minorChordDisplaySuffixes.some((value) => value === input[key]))
					throw new ValidationError('Invalid minor chord display suffix');
				patch.minorChordDisplaySuffix = input[key] as MinorChordDisplaySuffix;
				break;
			case 'extensionPosition':
				if (!extensionPositions.some((value) => value === input[key]))
					throw new ValidationError('Invalid extension position');
				patch.extensionPosition = input[key] as ExtensionPosition;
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
			case 'defaultChordsMode':
				if (!chordsModes.some((value) => value === input[key]))
					throw new ValidationError('Invalid default chords mode');
				patch.defaultChordsMode = input[key] as ChordsMode;
				break;
			case 'defaultChordsSize': {
				const value = input[key];
				if (
					typeof value !== 'number' ||
					!Number.isInteger(value) ||
					value < chordsSizeRange.min ||
					value > chordsSizeRange.max ||
					(value - chordsSizeRange.min) % chordsSizeRange.step !== 0
				) {
					throw new ValidationError('Invalid default chords size');
				}
				patch.defaultChordsSize = value;
				break;
			}
			case 'defaultChordsRows':
				if (!chordsRowsValues.some((rows) => rows === input[key]))
					throw new ValidationError('Invalid default chords rows');
				patch.defaultChordsRows = input[key] as ChordsRows;
				break;
			case 'defaultChordsScrollGlow':
				if (typeof input[key] !== 'boolean')
					throw new ValidationError('defaultChordsScrollGlow must be a boolean');
				patch.defaultChordsScrollGlow = input[key];
				break;
			case 'showTranspose':
			case 'showInitialTranspose':
			case 'showTransposeArrow':
				if (typeof input[key] !== 'boolean') throw new ValidationError(`${key} must be a boolean`);
				patch[key] = input[key];
				break;
			case 'transposeTextTemplate':
				if (typeof input[key] !== 'string' || input[key].length > 500)
					throw new ValidationError('Transpose text must contain at most 500 characters');
				parseMetadataTemplate(input[key], transposeMetadataNames);
				patch.transposeTextTemplate = input[key];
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
			case 'preserveCreationDate':
			case 'preserveModificationDate':
			case 'preserveImportationDate':
				if (typeof input[key] !== 'boolean') throw new ValidationError(`${key} must be a boolean`);
				patch[key] = input[key];
				break;
			case 'timeZone':
				if (typeof input[key] !== 'string' || input[key].length > 100)
					throw new ValidationError('Invalid time zone');
				if (input[key] !== 'local') {
					try {
						new Intl.DateTimeFormat('en', { timeZone: input[key] });
					} catch {
						throw new ValidationError('Invalid time zone');
					}
				}
				patch.timeZone = input[key];
				break;
			default:
				throw new ValidationError(`Unknown user preference: ${key}`);
		}
	}
	return patch;
}
