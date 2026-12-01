<script lang="ts">
	import type { Snippet } from 'svelte';

	let { title, children } = $props<{ title: string; children: Snippet }>();
</script>

<fieldset class="preference-group">
	<legend>{title}</legend>
	<div class="preference-group-content">{@render children()}</div>
</fieldset>

<style>
	.preference-group {
		min-width: 0;
		margin: 0;
		padding: 0.75rem 1rem 1rem;
		border: 1px solid var(--border, #dce6df);
		border-radius: 0.65rem;
	}
	.preference-group legend {
		padding: 0 0.35rem;
		font-weight: 600;
	}
	.preference-group-content {
		display: grid;
		gap: 0.65rem;
		min-width: 0;
	}
</style>
