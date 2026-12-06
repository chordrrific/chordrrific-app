import { expandMetadataTemplate } from './metadata-template.js';

export const transposeMetadataNames = new Set([
	'key',
	'transpose',
	'transpose_abs',
	'transpose_up',
	'transpose_down'
]);
export const defaultTransposeTextTemplate = '%{transpose}';

export interface TransposeDisplayPreferences {
	showTranspose: boolean;
	showInitialTranspose: boolean;
	showTransposeArrow: boolean;
	transposeTextTemplate: string;
}

export const defaultTransposeDisplayPreferences: TransposeDisplayPreferences = {
	showTranspose: true,
	showInitialTranspose: false,
	showTransposeArrow: true,
	transposeTextTemplate: defaultTransposeTextTemplate
};

export function transposeDisplayText(template: string, key: string, semitones: number): string {
	return expandMetadataTemplate(
		template,
		{
			key,
			transpose: semitones,
			transpose_abs: Math.abs(semitones),
			transpose_up: semitones > 0 ? 'true' : null,
			transpose_down: semitones < 0 ? 'true' : null
		},
		transposeMetadataNames,
		String(semitones)
	);
}
