import type { Locale } from './i18n.js';

type UsageItem = { syntax: string; description?: string };
type BisTemplateHelp = {
	metadata: readonly string[];
	usage: readonly UsageItem[];
	examples: readonly string[];
};

export const bisTemplateHelp: Record<Locale, BisTemplateHelp> = {
	es: {
		metadata: ['chordrrific.bis.label', 'chordrrific.bis.repeat'],
		usage: [
			{ syntax: '%{metadato}' },
			{ syntax: '%{metadato|texto si existe|texto si no}' },
			{ syntax: '%{metadato=valor|texto si coincide|texto si no}' },
			{ syntax: '%{}', description: 'equivale a %{metadato} dentro de la condición' }
		],
		examples: ['%{chordrrific.bis.repeat|(x%{})|(bis)}']
	},
	en: {
		metadata: ['chordrrific.bis.label', 'chordrrific.bis.repeat'],
		usage: [
			{ syntax: '%{metadata}' },
			{ syntax: '%{metadata|text if present|text if absent}' },
			{ syntax: '%{metadata=value|text if matched|text if not}' },
			{ syntax: '%{}', description: 'means %{metadata} within the condition' }
		],
		examples: ['%{chordrrific.bis.repeat|(x%{})|(bis)}']
	}
};
