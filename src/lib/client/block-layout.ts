import {
	blockBorderSides,
	blockSpacingIncrementRem,
	type BlockBorderStyle,
	type BlockStyleKey,
	type ViewerTextStyle
} from '#lib/core/viewer-styles.js';

const borderWidths: Record<BlockBorderStyle, string> = {
	off: '0px',
	thin: '1px',
	medium: '2px',
	thick: '3px',
	double: '3px'
};

const borderMinimumGapRem: Record<Exclude<BlockBorderStyle, 'off'>, number> = {
	thin: 0.35,
	medium: 0.5,
	thick: 0.65,
	double: 0.8
};

type PaddingBase = Record<(typeof blockBorderSides)[number], number>;
const blockPaddingBases: Record<BlockStyleKey, PaddingBase> = {
	verse: { top: 0, right: 0, bottom: 0, left: 0 },
	chorus: { top: 0.35, right: 0.65, bottom: 0.35, left: 0.65 },
	bridge: { top: 0, right: 0, bottom: 0, left: 0.7 },
	commentStandard: { top: 0.2, right: 0.55, bottom: 0.2, left: 0.55 },
	commentItalic: { top: 0.2, right: 0.55, bottom: 0.2, left: 0.55 },
	commentBox: { top: 0.2, right: 0.55, bottom: 0.2, left: 0.55 }
};
const inlineCommentPaddingBase: PaddingBase = {
	top: 0.15,
	right: 0.5,
	bottom: 0.15,
	left: 0.5
};

export function borderPaddingRem(base: number, border: BlockBorderStyle): number {
	if (border === 'off') return base;
	const gap =
		Math.max(base, borderMinimumGapRem.thin) +
		borderMinimumGapRem[border] -
		borderMinimumGapRem.thin;
	return Math.round(gap * 100) / 100;
}

export function blockLabelMarginTop(style: ViewerTextStyle, baseTopRem: number): string {
	const increment = blockSpacingIncrementRem('normal', style.spacing ?? 'normal');
	return `margin-top:${baseTopRem + increment}rem`;
}

export function blockLayoutVariables(
	style: ViewerTextStyle,
	key: BlockStyleKey,
	baseTopRem: number,
	baseBottomRem: number,
	inlineComment = false,
	attachedLabel = false
): string {
	const increment = blockSpacingIncrementRem('normal', style.spacing ?? 'normal');
	const borders = style.borders ?? { top: 'off', right: 'off', bottom: 'off', left: 'off' };
	const paddingBase = inlineComment ? inlineCommentPaddingBase : blockPaddingBases[key];
	const declarations = [
		`--block-margin-top:${attachedLabel ? 0 : baseTopRem + increment}rem`,
		`--block-margin-bottom:${baseBottomRem + increment}rem`
	];
	for (const side of blockBorderSides) {
		const border = borders[side];
		declarations.push(
			`--block-pad-${side}:${borderPaddingRem(paddingBase[side], border)}rem`,
			`--block-${side}-width:${borderWidths[border]}`,
			`--block-${side}-style:${border === 'off' ? 'none' : border === 'double' ? 'double' : 'solid'}`,
			`--block-${side}-recalled-width:${border === 'double' ? '1px' : borderWidths[border]}`,
			`--block-${side}-inner-width:${border === 'double' ? '1px' : '0px'}`
		);
	}
	return declarations.join(';');
}
