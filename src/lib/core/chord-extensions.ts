export type ChordQuality = 'major' | 'minor' | 'special';
export type ChordExtensionCategory = 'basic' | 'suspended' | 'altered';

export interface ChordExtensionOption {
	value: string;
	variant: string | null;
	priority: 1 | 2 | 3;
	category?: ChordExtensionCategory;
}

// The order within each group is the order shown in the chord picker.
export const chordExtensionOptions: Record<ChordQuality, readonly ChordExtensionOption[]> = {
	major: [
		{ value: '7', category: 'basic', priority: 1, variant: null },
		{ value: 'maj7', category: 'basic', priority: 1, variant: '^7' },
		{ value: 'sus4', category: 'suspended', priority: 1, variant: null },
		{ value: '6', category: 'basic', priority: 1, variant: null },
		{ value: '9', category: 'basic', priority: 1, variant: null },
		{ value: 'add9', category: 'basic', priority: 1, variant: null },
		{ value: '2', category: 'suspended', priority: 1, variant: null },
		{ value: '5', category: 'basic', priority: 1, variant: null },
		{ value: '7sus', category: 'suspended', priority: 1, variant: null },
		{ value: 'maj9', category: 'basic', priority: 2, variant: '^9' },
		{ value: 'maj13', category: 'basic', priority: 2, variant: null },
		{ value: '69', category: 'basic', priority: 2, variant: null },
		{ value: '9add6', category: 'basic', priority: 2, variant: null },
		{ value: '9sus', category: 'suspended', priority: 2, variant: null },
		{ value: 'maj7sus2', category: 'suspended', priority: 2, variant: '^7sus2' },
		{ value: 'maj7sus4', category: 'suspended', priority: 2, variant: '^7sus4' },
		{ value: '7susadd3', category: 'suspended', priority: 2, variant: null },
		{ value: '7alt', category: 'altered', priority: 2, variant: null },
		{ value: '7#5', category: 'altered', priority: 2, variant: '7+' },
		{ value: '7b5', category: 'altered', priority: 2, variant: '7-5' },
		{ value: '7#9', category: 'altered', priority: 2, variant: null },
		{ value: '7b9', category: 'altered', priority: 2, variant: '7-9' },
		{ value: '7#11', category: 'altered', priority: 2, variant: null },
		{ value: '7b13', category: 'altered', priority: 2, variant: '7-13' },
		{ value: '3', category: 'basic', priority: 3, variant: null },
		{ value: '4', category: 'suspended', priority: 3, variant: null },
		{ value: '711', category: 'basic', priority: 3, variant: null },
		{ value: 'maj711', category: 'basic', priority: 3, variant: '^711' },
		{ value: 'maj7#11', category: 'altered', priority: 3, variant: '^7#11' },
		{ value: 'maj7#5', category: 'altered', priority: 3, variant: '^7#5' },
		{ value: 'maj911', category: 'basic', priority: 3, variant: null },
		{ value: '9+', category: 'altered', priority: 3, variant: null },
		{ value: '9#5', category: 'altered', priority: 3, variant: null },
		{ value: '9b5', category: 'altered', priority: 3, variant: '9-5' },
		{ value: '7b9sus', category: 'suspended', priority: 3, variant: '7-9sus' },
		{ value: '7b13sus', category: 'suspended', priority: 3, variant: '7-13sus' },
		{ value: '7#9#5', category: 'altered', priority: 3, variant: null },
		{ value: '7#9b5', category: 'altered', priority: 3, variant: null },
		{ value: '7#9#11', category: 'altered', priority: 3, variant: null },
		{ value: '7b9#5', category: 'altered', priority: 3, variant: '7-9#5' },
		{ value: '7b9#9', category: 'altered', priority: 3, variant: '7-9#9' },
		{ value: '7b9#11', category: 'altered', priority: 3, variant: '7-9#11' },
		{ value: '7b9b5', category: 'altered', priority: 3, variant: '7-9-5' },
		{ value: '7b9b13', category: 'altered', priority: 3, variant: '7-9-13' }
	],
	minor: [
		{ value: '7', category: 'basic', priority: 1, variant: null },
		{ value: '6', category: 'basic', priority: 1, variant: null },
		{ value: '9', category: 'basic', priority: 1, variant: null },
		{ value: '7b5', category: 'altered', priority: 1, variant: '7-5' },
		{ value: 'add9', category: 'basic', priority: 1, variant: null },
		{ value: '11', category: 'basic', priority: 2, variant: null },
		{ value: '69', category: 'basic', priority: 2, variant: null },
		{ value: 'maj7', category: 'basic', priority: 2, variant: null },
		{ value: 'sus4', category: 'suspended', priority: 2, variant: null },
		{ value: '7sus4', category: 'suspended', priority: 2, variant: null },
		{ value: 'maj9', category: 'basic', priority: 3, variant: null },
		{ value: '9maj7', category: 'basic', priority: 3, variant: '9^7' },
		{ value: '#5', category: 'altered', priority: 3, variant: null },
		{ value: 'b6', category: 'altered', priority: 3, variant: null },
		{ value: '#7', category: 'altered', priority: 3, variant: null },
		{ value: 'sus9', category: 'suspended', priority: 3, variant: null }
	],
	special: [
		{ value: 'dim', priority: 1, variant: '0' },
		{ value: 'dim7', priority: 1, variant: null },
		{ value: 'aug', priority: 1, variant: '+' },
		{ value: 'h', priority: 2, variant: null },
		{ value: 'h7', priority: 2, variant: null },
		{ value: 'h9', priority: 3, variant: null }
	]
};

export function chordExtensionSuffix(quality: ChordQuality, selected: string): string {
	const options = chordExtensionOptions[quality];
	const canonical =
		options.find((option) => option.value === selected)?.value ??
		options.find((option) => option.variant === selected)?.value ??
		selected;
	return quality === 'minor' ? `m${canonical}` : canonical;
}
