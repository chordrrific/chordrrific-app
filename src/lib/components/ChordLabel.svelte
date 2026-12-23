<script lang="ts">
	import { splitChordLabel } from '#lib/core/chord-extension-presentation.js';
	import { normalizeExtensionPosition } from '#lib/core/user-preferences.js';
	import { highlightSegmentedText } from '#lib/client/search-highlight.js';
	import HighlightedText from './HighlightedText.svelte';

	let {
		label,
		extensionPosition = 'normal',
		query = ''
	} = $props<{
		label: string;
		extensionPosition?: string;
		query?: string;
	}>();
	let parts = $derived(splitChordLabel(label));
	let position = $derived(normalizeExtensionPosition(extensionPosition));
	let highlighted = $derived(
		highlightSegmentedText([parts.prefix, parts.extension, parts.bass], query)
	);
</script>

{#if position === 'normal' || !parts.extension}
	<HighlightedText text={label} {query} />
{:else}
	<HighlightedText parts={highlighted[0]} /><span
		class="chord-extension"
		data-chord-extension
		data-position={position}
	>
		<HighlightedText parts={highlighted[1]} />
	</span><HighlightedText parts={highlighted[2]} />
{/if}
