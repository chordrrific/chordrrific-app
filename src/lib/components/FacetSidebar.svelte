<script lang="ts">
	import { locale, t } from '#lib/client/i18n.js';
	import type { Facet, FacetKey, FacetSelection, FacetValue } from '#lib/client/library.js';
	import Icon from './Icon.svelte';
	let {
		facets,
		active,
		modifierHeld,
		pinned,
		expanded,
		expandedValues,
		onChoose,
		onPin,
		onExpand,
		onExpandValue,
		revealValue
	} = $props<{
		facets: Facet[];
		active: FacetSelection[];
		modifierHeld: boolean;
		pinned: FacetKey[];
		expanded: FacetKey[];
		expandedValues: string[];
		onChoose: (key: FacetKey, value: string | undefined, additive: boolean) => void;
		onPin: (key: FacetKey) => void;
		onExpand: (key: FacetKey) => void;
		onExpandValue: (key: FacetKey, value: string) => void;
		revealValue?: { key: FacetKey; value: string } | null;
	}>();
	let ordered = $derived(
		[...facets].sort((a, b) => {
			const aIndex = pinned.indexOf(a.key);
			const bIndex = pinned.indexOf(b.key);
			if (aIndex >= 0 && bIndex >= 0) return aIndex - bIndex;
			if (aIndex >= 0) return -1;
			if (bIndex >= 0) return 1;
			return facets.indexOf(a) - facets.indexOf(b);
		})
	);
	function valueId(key: FacetKey, value: string): string {
		return `${key}:${value}`;
	}
	function toggleValue(key: FacetKey, value: string): void {
		onExpandValue(key, value);
	}
	let valueElements: Record<string, HTMLElement> = {};
	function registerValueElement(node: HTMLElement, id: string): { destroy(): void } {
		valueElements[id] = node;
		return { destroy: () => delete valueElements[id] };
	}
	let lastRevealed: string | null = null;
	$effect(() => {
		if (!revealValue) return;
		const id = valueId(revealValue.key, revealValue.value);
		if (id === lastRevealed) return;
		lastRevealed = id;
		let attempts = 0;
		const attempt = (): void => {
			const el = valueElements[id];
			if (el) el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
			else if (attempts++ < 50) requestAnimationFrame(attempt);
		};
		attempt();
	});
	function visibleValue(key: FacetKey, parent?: string): boolean {
		if (!parent) return true;
		return (
			expandedValues.includes(valueId(key, parent)) &&
			visibleValue(
				key,
				facets
					.find((facet: Facet) => facet.key === key)
					?.values.find((entry: FacetValue) => entry.value === parent)?.parent
			)
		);
	}
	function facetState(key: FacetKey, value?: string): FacetSelection['mode'] | undefined {
		return active.find(
			(item: FacetSelection) =>
				item.key === key &&
				(item.value === undefined || value === undefined
					? item.value === value
					: item.value.toLocaleLowerCase() === value.toLocaleLowerCase())
		)?.mode;
	}
	function selectionAction(key: FacetKey, value?: string): string {
		const mode = facetState(key, value);
		return t(
			$locale,
			mode === 'include' ? 'excludeFilter' : mode === 'exclude' ? 'removeFilter' : 'addFilter'
		);
	}
</script>

<div class="facet-list" data-tour="facet-list">
	{#each ordered as facet (facet.key)}
		<section
			class:pinned={pinned.includes(facet.key)}
			class="facet-section"
			data-tour="facet-section"
		>
			<div class="facet-heading">
				<button
					type="button"
					class="facet-expand"
					onclick={() => onExpand(facet.key)}
					aria-label={`${t($locale, expanded.includes(facet.key) ? 'collapse' : 'expand')} ${t($locale, facet.key)}`}
					aria-expanded={expanded.includes(facet.key)}
				>
					<Icon name="chevron" size={17} />
				</button>
				<button
					type="button"
					class="facet-selection-toggle"
					data-tour="facet-toggle"
					class:included={facetState(facet.key) === 'include'}
					class:excluded={facetState(facet.key) === 'exclude'}
					onclick={() => onChoose(facet.key, undefined, true)}
					aria-label={`${selectionAction(facet.key)}: ${t($locale, facet.key)}`}
				>
					{facetState(facet.key) === 'include'
						? '+'
						: facetState(facet.key) === 'exclude'
							? '−'
							: ''}
				</button>
				<button
					type="button"
					class="facet-choice"
					class:included={facetState(facet.key) === 'include'}
					class:excluded={facetState(facet.key) === 'exclude'}
					onclick={(event) =>
						onChoose(facet.key, undefined, event.ctrlKey || event.metaKey || modifierHeld)}
				>
					<span class="facet-name">{t($locale, facet.key)}</span><span class="facet-count">
						{facet.count}
					</span>
				</button>
				<button
					type="button"
					class="facet-pin"
					data-tour="facet-pin"
					class:active={pinned.includes(facet.key)}
					onclick={() => onPin(facet.key)}
					aria-label={`${t($locale, pinned.includes(facet.key) ? 'unpin' : 'pin')} ${t($locale, facet.key)}`}
					title={t($locale, pinned.includes(facet.key) ? 'unpin' : 'pin')}
				>
					<Icon name="pin" size={15} />
				</button>
			</div>
			{#if expanded.includes(facet.key)}<ul class="facet-values">
					{#each facet.values as entry (entry.value)}
						{#if visibleValue(facet.key, entry.parent)}<li
								use:registerValueElement={valueId(facet.key, entry.value)}
								class:date-value={entry.depth !== undefined}
								style:padding-left={`${(entry.depth ?? 0) * 0.85}rem`}
							>
								{#if facet.values.some((candidate: FacetValue) => candidate.parent === entry.value)}
									<button
										type="button"
										class="facet-expand"
										onclick={() => toggleValue(facet.key, entry.value)}
										aria-label={`${t($locale, expandedValues.includes(valueId(facet.key, entry.value)) ? 'collapse' : 'expand')} ${entry.value}`}
										aria-expanded={expandedValues.includes(valueId(facet.key, entry.value))}
									>
										<Icon name="chevron" size={14} />
									</button>
								{:else if entry.depth !== undefined}
									<span aria-hidden="true"></span>
								{/if}
								<button
									type="button"
									class="facet-selection-toggle"
									class:included={facetState(facet.key, entry.value) === 'include'}
									class:excluded={facetState(facet.key, entry.value) === 'exclude'}
									onclick={() => onChoose(facet.key, entry.value, true)}
									aria-label={`${selectionAction(facet.key, entry.value)}: ${entry.value}`}
								>
									{facetState(facet.key, entry.value) === 'include'
										? '+'
										: facetState(facet.key, entry.value) === 'exclude'
											? '−'
											: ''}
								</button>
								<button
									type="button"
									class="facet-choice"
									class:included={facetState(facet.key, entry.value) === 'include'}
									class:excluded={facetState(facet.key, entry.value) === 'exclude'}
									onclick={(event) =>
										onChoose(
											facet.key,
											entry.value,
											event.ctrlKey || event.metaKey || modifierHeld
										)}
								>
									<span class="facet-name">{entry.label ?? entry.value}</span><span
										class="facet-count"
									>
										{entry.count}
									</span>
								</button>
							</li>{/if}{/each}
				</ul>{/if}
		</section>
	{/each}
</div>
