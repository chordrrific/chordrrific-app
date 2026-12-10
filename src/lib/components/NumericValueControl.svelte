<script lang="ts">
	import { onMount } from 'svelte';
	import { locale } from '#lib/client/i18n.js';
	import {
		numericScrubMovement,
		numericScrubPosition,
		numericScrubRate,
		stepNumericValue
	} from '#lib/client/numeric-value.js';

	let {
		value,
		min,
		max,
		nullable = false,
		nullText = '-',
		vertical = false,
		allowPerpendicularScrub = false,
		step = 1,
		label,
		onChange
	} = $props<{
		value: number | null;
		min: number;
		max: number;
		nullable?: boolean;
		nullText?: string;
		vertical?: boolean;
		allowPerpendicularScrub?: boolean;
		step?: number;
		label: string;
		onChange: (value: number | null) => void;
	}>();

	function initialValue() {
		return value;
	}
	let displayed = $state<number | null>(initialValue());
	let scrubbing = $state(false);
	let pointerId: number | null = null;
	let holdTimer: ReturnType<typeof setTimeout> | null = null;
	let animationFrame: number | null = null;
	let center = 0;
	let startX = 0;
	let startY = 0;
	let lastX = 0;
	let lastY = 0;
	let distance = 0;
	let previousFrame = 0;
	let accumulated = 0;
	let lastTouchTap = 0;

	$effect(() => {
		if (!scrubbing) displayed = value;
	});

	function setValue(next: number | null) {
		if (next === displayed) return;
		displayed = next;
		onChange(next);
	}
	function advance(direction: -1 | 1) {
		setValue(stepNumericValue(displayed, direction, min, max, step));
	}
	function reset() {
		if (nullable) setValue(null);
	}
	function position(event: PointerEvent) {
		return numericScrubPosition(event.clientX, event.clientY, vertical ? 'vertical' : 'horizontal');
	}
	let movedBeforeHold = false;
	function applyAccumulatedSteps() {
		const direction: -1 | 1 = accumulated < 0 ? -1 : 1;
		const steps = Math.min(4, Math.floor(Math.abs(accumulated)));
		for (let index = 0; index < steps; index++) {
			const next = stepNumericValue(displayed, direction, min, max, step);
			if (next === displayed) {
				accumulated = 0;
				break;
			}
			setValue(next);
			accumulated -= direction;
		}
	}
	function animate(now: number) {
		const elapsed = Math.min(now - previousFrame, 100) / 1000;
		previousFrame = now;
		const rate = numericScrubRate(distance);
		if (rate === 0 || (accumulated !== 0 && Math.sign(rate) !== Math.sign(accumulated)))
			accumulated = 0;
		accumulated += rate * elapsed;
		applyAccumulatedSteps();
		animationFrame = requestAnimationFrame(animate);
	}
	function startPress(event: PointerEvent) {
		if (event.pointerType === 'mouse' && event.button !== 0) return;
		if (pointerId !== null) return;
		const target = event.currentTarget;
		if (!(target instanceof HTMLElement)) return;
		pointerId = event.pointerId;
		const bounds = target.getBoundingClientRect();
		center = vertical ? -(bounds.top + bounds.height / 2) : bounds.left + bounds.width / 2;
		startX = event.clientX;
		startY = event.clientY;
		lastX = startX;
		lastY = startY;
		movedBeforeHold = false;
		distance = position(event) - center;
		target.setPointerCapture(event.pointerId);
		holdTimer = setTimeout(() => {
			holdTimer = null;
			scrubbing = true;
			accumulated = 0;
			previousFrame = performance.now();
			animationFrame = requestAnimationFrame(animate);
		}, 350);
	}
	function movePress(event: PointerEvent) {
		if (event.pointerId !== pointerId) return;
		const deltaX = event.clientX - lastX;
		const deltaY = event.clientY - lastY;
		const movement = numericScrubMovement(
			deltaX,
			deltaY,
			vertical ? 'vertical' : 'horizontal',
			allowPerpendicularScrub
		);
		const preHoldDistance = allowPerpendicularScrub
			? Math.max(Math.abs(event.clientX - startX), Math.abs(event.clientY - startY))
			: Math.abs(
					position(event) -
						numericScrubPosition(startX, startY, vertical ? 'vertical' : 'horizontal')
				);
		if (!scrubbing && preHoldDistance > 10 && holdTimer !== null) {
			clearTimeout(holdTimer);
			holdTimer = null;
			movedBeforeHold = true;
		}
		if (scrubbing) {
			accumulated += movement / 24;
			applyAccumulatedSteps();
		}
		lastX = event.clientX;
		lastY = event.clientY;
		distance += movement;
	}
	function stopPress(event?: PointerEvent) {
		if (pointerId === null || (event && event.pointerId !== pointerId)) return;
		const wasScrubbing = scrubbing;
		pointerId = null;
		if (holdTimer !== null) clearTimeout(holdTimer);
		if (animationFrame !== null) cancelAnimationFrame(animationFrame);
		holdTimer = null;
		animationFrame = null;
		scrubbing = false;
		accumulated = 0;
		if (wasScrubbing) lastTouchTap = 0;
		if (event?.pointerType === 'touch' && !wasScrubbing && !movedBeforeHold && nullable) {
			const now = performance.now();
			if (lastTouchTap > 0 && now - lastTouchTap < 320) {
				setValue(null);
				lastTouchTap = 0;
			} else lastTouchTap = now;
		}
	}
	function keydown(event: KeyboardEvent) {
		const increase = vertical ? 'ArrowUp' : 'ArrowRight';
		const decrease = vertical ? 'ArrowDown' : 'ArrowLeft';
		if (event.key === increase || event.key === decrease) {
			event.preventDefault();
			advance(event.key === increase ? 1 : -1);
		} else if (nullable && (event.key === 'Delete' || event.key === 'Backspace')) {
			event.preventDefault();
			setValue(null);
		}
	}
	onMount(() => () => stopPress());
</script>

{#snippet arrow(direction: -1 | 1)}
	<button
		type="button"
		class="numeric-arrow"
		class:negative={direction === -1}
		class:positive={direction === 1}
		aria-label={`${direction === 1 ? ($locale === 'es' ? 'Aumentar' : 'Increase') : $locale === 'es' ? 'Disminuir' : 'Decrease'} ${label}`}
		aria-disabled={stepNumericValue(displayed, direction, min, max, step) === displayed}
		onclick={() => advance(direction)}
		ondblclick={reset}
	>
		<svg viewBox={scrubbing ? '0 0 44 24' : '0 0 16 24'} aria-hidden="true">
			{#if scrubbing}
				<path
					d="M0 2h5l8 10-8 10H0l8-10zM10 2h5l8 10-8 10h-5l8-10zM20 2h5l8 10-8 10h-5l8-10zM30 2h5l9 10-9 10h-5l9-10z"
				/>
			{:else}<path d="M0 2h5l9 10-9 10H0l9-10z" />{/if}
		</svg>
	</button>
{/snippet}

<div
	class="numeric-value-control"
	class:vertical
	class:scrubbing
	class:both-axes={allowPerpendicularScrub}
>
	{@render arrow(vertical ? 1 : -1)}
	<button
		type="button"
		class="numeric-value"
		role="spinbutton"
		aria-label={label}
		aria-valuemin={min}
		aria-valuemax={max}
		aria-valuenow={displayed ?? undefined}
		aria-valuetext={displayed === null ? nullText : String(displayed)}
		onkeydown={keydown}
		onpointerdown={startPress}
		onpointermove={movePress}
		onpointerup={stopPress}
		onpointercancel={() => stopPress()}
		onlostpointercapture={() => stopPress()}
		oncontextmenu={(event) => {
			event.preventDefault();
			event.stopPropagation();
		}}
		ondblclick={reset}
	>
		{displayed === null ? nullText : displayed}
	</button>
	{@render arrow(vertical ? -1 : 1)}
</div>

<style>
	.numeric-value-control {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 0.1rem;
		flex: none;
		min-width: 0;
		color: var(--accent);
		font-variant-numeric: tabular-nums;
	}
	.numeric-value-control.vertical {
		flex-direction: column;
	}
	.numeric-value-control.scrubbing {
		position: relative;
		z-index: 2;
	}
	.numeric-value-control button {
		flex: none;
		border: 0;
		background: transparent;
		color: inherit;
	}
	.numeric-value-control button:hover:not([aria-disabled='true']) {
		background: transparent;
		color: color-mix(in srgb, var(--accent) 70%, var(--ink));
	}
	.numeric-value-control button:focus-visible {
		outline: 2px solid var(--accent);
		outline-offset: 1px;
		border-radius: 0.25rem;
	}
	.numeric-arrow {
		position: relative;
		display: grid;
		place-items: center;
		width: 1.15rem;
		height: 1.8rem;
		padding: 0;
	}
	.numeric-arrow[aria-disabled='true'] {
		opacity: 0.35;
		cursor: default;
	}
	.numeric-arrow svg {
		position: absolute;
		top: 50%;
		left: 50%;
		width: 0.8rem;
		height: 1.25rem;
		fill: currentColor;
		transform: translate(-50%, -50%);
		transition: width 0.15s ease;
	}
	.numeric-arrow.negative svg {
		transform: translate(-50%, -50%) rotate(180deg);
	}
	.numeric-value-control.scrubbing .numeric-arrow svg {
		width: 2.25rem;
	}
	.numeric-value-control.scrubbing .numeric-arrow.negative svg {
		left: auto;
		right: 0;
		transform: translateY(-50%) rotate(180deg);
	}
	.numeric-value-control.scrubbing .numeric-arrow.positive svg {
		left: 0;
		transform: translateY(-50%);
	}
	.numeric-value {
		min-width: 1.3rem;
		padding: 0.1rem 0.15rem;
		font-size: 1.18rem;
		line-height: 1.4;
		font-weight: 750;
		white-space: nowrap;
		user-select: none;
		touch-action: none;
		cursor: default;
	}
	.scrubbing .numeric-value {
		cursor: ew-resize;
	}
	.vertical.scrubbing .numeric-value {
		cursor: ns-resize;
	}
	.both-axes.scrubbing .numeric-value {
		cursor: move;
	}
	.vertical .numeric-arrow {
		width: 1.8rem;
		height: 1.15rem;
	}
	.vertical .numeric-arrow svg {
		transform: translate(-50%, -50%) rotate(90deg);
	}
	.vertical .numeric-arrow.positive svg {
		transform: translate(-50%, -50%) rotate(-90deg);
	}
	.vertical.scrubbing .numeric-arrow.negative svg {
		top: calc(50% + 0.55rem);
		left: 50%;
		right: auto;
		transform: translate(-50%, -50%) rotate(90deg);
	}
	.vertical.scrubbing .numeric-arrow.positive svg {
		top: calc(50% - 0.55rem);
		left: 50%;
		transform: translate(-50%, -50%) rotate(-90deg);
	}
</style>
