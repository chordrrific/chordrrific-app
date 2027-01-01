import { ValidationError } from './validation.js';

export const automaticNumberFormats = [
	'decimal',
	'roman',
	'cardinal',
	'ordinal-masculine',
	'ordinal-feminine'
] as const;
export type AutomaticNumberFormat = (typeof automaticNumberFormats)[number];
export const numberedSectionKinds = ['chorus', 'verse', 'bridge'] as const;
export type NumberedSectionKind = (typeof numberedSectionKinds)[number];

export interface SectionNumberingPreference {
	enabled: boolean;
	format: AutomaticNumberFormat;
	labelSeparator: string;
}
export type AutomaticNumberingPreferences = Record<NumberedSectionKind, SectionNumberingPreference>;

export const defaultAutomaticNumberingPreferences: AutomaticNumberingPreferences = {
	chorus: { enabled: false, format: 'decimal', labelSeparator: ' — ' },
	verse: { enabled: true, format: 'decimal', labelSeparator: ' — ' },
	bridge: { enabled: false, format: 'decimal', labelSeparator: ' — ' }
};

function record(value: unknown): Record<string, unknown> {
	if (value === null || typeof value !== 'object' || Array.isArray(value))
		throw new ValidationError('Automatic numbering must be an object');
	return value as Record<string, unknown>;
}

export function cleanAutomaticNumberingPreferences(value: unknown): AutomaticNumberingPreferences {
	const input = record(value);
	if (
		Object.keys(input).length !== numberedSectionKinds.length ||
		Object.keys(input).some((key) => !numberedSectionKinds.some((kind) => kind === key))
	)
		throw new ValidationError('Automatic numbering needs chorus, verse and bridge');
	const result = {} as AutomaticNumberingPreferences;
	for (const kind of numberedSectionKinds) {
		const section = record(input[kind]);
		if (
			Object.keys(section).length !== 3 ||
			Object.keys(section).some((key) => !['enabled', 'format', 'labelSeparator'].includes(key)) ||
			typeof section.enabled !== 'boolean' ||
			!automaticNumberFormats.some((format) => format === section.format) ||
			typeof section.labelSeparator !== 'string' ||
			/[\r\n]/.test(section.labelSeparator)
		)
			throw new ValidationError(`Invalid automatic numbering for ${kind}`);
		result[kind] = {
			enabled: section.enabled,
			format: section.format as AutomaticNumberFormat,
			labelSeparator: section.labelSeparator
		};
	}
	return result;
}

function roman(value: number): string {
	const parts: Array<[number, string]> = [
		[1000, 'M'],
		[900, 'CM'],
		[500, 'D'],
		[400, 'CD'],
		[100, 'C'],
		[90, 'XC'],
		[50, 'L'],
		[40, 'XL'],
		[10, 'X'],
		[9, 'IX'],
		[5, 'V'],
		[4, 'IV'],
		[1, 'I']
	];
	let remaining = value;
	let output = '';
	for (const [amount, symbol] of parts) {
		const count = Math.floor(remaining / amount);
		output += symbol.repeat(count);
		remaining %= amount;
	}
	return output;
}

const esUnits = ['', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve'];
const esTeens = [
	'diez',
	'once',
	'doce',
	'trece',
	'catorce',
	'quince',
	'dieciséis',
	'diecisiete',
	'dieciocho',
	'diecinueve'
];
const esTwenties = [
	'veinte',
	'veintiuno',
	'veintidós',
	'veintitrés',
	'veinticuatro',
	'veinticinco',
	'veintiséis',
	'veintisiete',
	'veintiocho',
	'veintinueve'
];
const esTens = [
	'',
	'',
	'',
	'treinta',
	'cuarenta',
	'cincuenta',
	'sesenta',
	'setenta',
	'ochenta',
	'noventa'
];
const esHundreds = [
	'',
	'ciento',
	'doscientos',
	'trescientos',
	'cuatrocientos',
	'quinientos',
	'seiscientos',
	'setecientos',
	'ochocientos',
	'novecientos'
];

function spanishUnderThousand(value: number): string {
	if (value < 10) return esUnits[value];
	if (value < 20) return esTeens[value - 10];
	if (value < 30) return esTwenties[value - 20];
	if (value < 100) {
		const ten = Math.floor(value / 10);
		return `${esTens[ten]}${value % 10 ? ` y ${esUnits[value % 10]}` : ''}`;
	}
	if (value === 100) return 'cien';
	const hundred = Math.floor(value / 100);
	return `${esHundreds[hundred]}${value % 100 ? ` ${spanishUnderThousand(value % 100)}` : ''}`;
}

function beforeScale(value: string): string {
	return value.replace(/veintiuno$/, 'veintiún').replace(/uno$/, 'un');
}

function spanishCardinal(value: number): string {
	if (value < 1000) return spanishUnderThousand(value);
	if (value < 1_000_000) {
		const thousands = Math.floor(value / 1000);
		const prefix = thousands === 1 ? 'mil' : `${beforeScale(spanishCardinal(thousands))} mil`;
		return `${prefix}${value % 1000 ? ` ${spanishCardinal(value % 1000)}` : ''}`;
	}
	const millions = Math.floor(value / 1_000_000);
	const prefix = `${beforeScale(spanishCardinal(millions))} ${millions === 1 ? 'millón' : 'millones'}`;
	return `${prefix}${value % 1_000_000 ? ` ${spanishCardinal(value % 1_000_000)}` : ''}`;
}

const enUnits = [
	'',
	'one',
	'two',
	'three',
	'four',
	'five',
	'six',
	'seven',
	'eight',
	'nine',
	'ten',
	'eleven',
	'twelve',
	'thirteen',
	'fourteen',
	'fifteen',
	'sixteen',
	'seventeen',
	'eighteen',
	'nineteen'
];
const enTens = [
	'',
	'',
	'twenty',
	'thirty',
	'forty',
	'fifty',
	'sixty',
	'seventy',
	'eighty',
	'ninety'
];

function englishCardinal(value: number): string {
	if (value < 20) return enUnits[value];
	if (value < 100)
		return `${enTens[Math.floor(value / 10)]}${value % 10 ? `-${enUnits[value % 10]}` : ''}`;
	if (value < 1000)
		return `${enUnits[Math.floor(value / 100)]} hundred${value % 100 ? ` ${englishCardinal(value % 100)}` : ''}`;
	for (const [scale, name] of [
		[1_000_000_000, 'billion'],
		[1_000_000, 'million'],
		[1000, 'thousand']
	] as const) {
		if (value >= scale)
			return `${englishCardinal(Math.floor(value / scale))} ${name}${value % scale ? ` ${englishCardinal(value % scale)}` : ''}`;
	}
	return String(value);
}

function englishOrdinal(value: number): string {
	const irregular: Record<number, string> = {
		1: 'first',
		2: 'second',
		3: 'third',
		5: 'fifth',
		8: 'eighth',
		9: 'ninth',
		12: 'twelfth'
	};
	if (irregular[value]) return irregular[value];
	if (value < 20) return `${enUnits[value]}th`;
	if (value < 100) {
		const ten = enTens[Math.floor(value / 10)];
		return value % 10 ? `${ten}-${englishOrdinal(value % 10)}` : `${ten.slice(0, -1)}ieth`;
	}
	for (const [scale, name] of [
		[1_000_000_000, 'billion'],
		[1_000_000, 'million'],
		[1000, 'thousand'],
		[100, 'hundred']
	] as const) {
		if (value >= scale) {
			const prefix = `${englishCardinal(Math.floor(value / scale))} ${name}`;
			return value % scale ? `${prefix} ${englishOrdinal(value % scale)}` : `${prefix}th`;
		}
	}
	return String(value);
}

const esOrdinalUnits = [
	'',
	'primero',
	'segundo',
	'tercero',
	'cuarto',
	'quinto',
	'sexto',
	'séptimo',
	'octavo',
	'noveno'
];
const esOrdinalTeens = [
	'décimo',
	'undécimo',
	'duodécimo',
	'decimotercero',
	'decimocuarto',
	'decimoquinto',
	'decimosexto',
	'decimoséptimo',
	'decimoctavo',
	'decimonoveno'
];
const esOrdinalTens = [
	'',
	'',
	'vigésimo',
	'trigésimo',
	'cuadragésimo',
	'quincuagésimo',
	'sexagésimo',
	'septuagésimo',
	'octogésimo',
	'nonagésimo'
];
const esOrdinalHundreds = [
	'',
	'centésimo',
	'ducentésimo',
	'tricentésimo',
	'cuadringentésimo',
	'quingentésimo',
	'sexcentésimo',
	'septingentésimo',
	'octingentésimo',
	'noningentésimo'
];

function spanishOrdinalMasculine(value: number): string {
	if (value < 10) return esOrdinalUnits[value];
	if (value < 20) return esOrdinalTeens[value - 10];
	if (value < 100) {
		const ten = esOrdinalTens[Math.floor(value / 10)];
		return `${ten}${value % 10 ? ` ${spanishOrdinalMasculine(value % 10)}` : ''}`;
	}
	if (value < 1000) {
		const hundred = esOrdinalHundreds[Math.floor(value / 100)];
		return `${hundred}${value % 100 ? ` ${spanishOrdinalMasculine(value % 100)}` : ''}`;
	}
	const thousands = Math.floor(value / 1000);
	const prefix =
		thousands === 1 ? 'milésimo' : `${beforeScale(spanishCardinal(thousands))}milésimo`;
	return `${prefix}${value % 1000 ? ` ${spanishOrdinalMasculine(value % 1000)}` : ''}`;
}

export function formatAutomaticNumber(
	value: number,
	format: AutomaticNumberFormat,
	language: 'es' | 'en'
): string {
	if (!Number.isSafeInteger(value) || value < 1)
		throw new ValidationError('Number must be positive');
	if (format === 'decimal') return String(value);
	if (format === 'roman') return roman(value);
	const masculine = format === 'ordinal-masculine';
	const feminine = format === 'ordinal-feminine';
	const word =
		language === 'en'
			? masculine || feminine
				? englishOrdinal(value)
				: englishCardinal(value)
			: masculine || feminine
				? spanishOrdinalMasculine(value)
				: spanishCardinal(value);
	const inflected = feminine && language === 'es' ? word.replaceAll(/o\b/g, 'a') : word;
	return inflected[0].toLocaleUpperCase(language) + inflected.slice(1);
}
