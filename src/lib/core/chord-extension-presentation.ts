export interface ChordLabelParts {
	prefix: string;
	extension: string;
	bass: string;
}

const rootPattern =
	/^(?:(?:sol|do|re|mi|fa|la|si)[#b♯♭]{0,2}|[A-G][#b♯♭]{0,2}|[#b♯♭]?(?:VII|VI|IV|V|III|II|I)|[#b♯♭]?[1-7])/i;
const bassPattern =
	/\/(?:[A-G][#b♯♭]{0,2}|(?:sol|do|re|mi|fa|la|si)[#b♯♭]{0,2}|[#b♯♭]?(?:VII|VI|IV|V|III|II|I)|[#b♯♭]?[1-7])$/i;
const minorQualityPattern = /^(?:min|mi|m(?!aj)|-)/i;

export function splitChordLabel(label: string): ChordLabelParts {
	const bass = bassPattern.exec(label)?.[0] ?? '';
	const main = label.slice(0, label.length - bass.length);
	const root = rootPattern.exec(main)?.[0];
	if (!root) return { prefix: label, extension: '', bass: '' };
	const suffix = main.slice(root.length);
	const quality = minorQualityPattern.exec(suffix)?.[0] ?? '';
	return {
		prefix: `${root}${quality}`,
		extension: suffix.slice(quality.length),
		bass
	};
}
