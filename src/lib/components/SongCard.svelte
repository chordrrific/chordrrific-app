<script lang="ts">
	import { songMetadata } from '#lib/core/song-metadata.js';
	import { displaySongTitle } from '#lib/core/song-title.js';
	import { displayAuthorFacet, type FacetKey } from '#lib/client/library.js';
	import { locale, t } from '#lib/client/i18n.js';
	import type { Song } from '#lib/client/types.js';
	import Icon from './Icon.svelte';
	import HighlightedText from './HighlightedText.svelte';
	import ShareMenu from './ShareMenu.svelte';
	let {
		song,
		metadataSeparator = ' / ',
		query = '',
		number,
		selected,
		reorderable,
		reorderDisabled,
		reorderMultiple,
		dragging,
		dropTarget,
		dropInvalid,
		onReorderStart,
		onReorderKey,
		onOpen,
		onSelect,
		onEdit,
		onDelete,
		shareOpen,
		onShareToggle,
		onShare,
		onClassify,
		onFilter,
		trashed = false,
		template = false,
		onRestore
	} = $props<{
		song: Song;
		metadataSeparator?: string;
		query?: string;
		number: number;
		selected: boolean;
		reorderable: boolean;
		reorderDisabled: boolean;
		reorderMultiple: boolean;
		dragging: boolean;
		dropTarget: boolean;
		dropInvalid: boolean;
		onReorderStart: (event: PointerEvent) => void;
		onReorderKey: (delta: number) => void;
		onOpen: (event: MouseEvent) => void;
		onSelect: () => void;
		onEdit: () => void;
		onDelete: () => void;
		shareOpen: boolean;
		onShareToggle: () => void;
		onShare: () => void;
		onClassify: () => void;
		onFilter: (key: FacetKey, value: string) => void;
		trashed?: boolean;
		template?: boolean;
		onRestore?: () => void;
	}>();
	let metadata = $derived(songMetadata(song.content));
	let author = $derived(displayAuthorFacet(metadata));
	let displayTitle = $derived(displaySongTitle(song, metadataSeparator));

	function openFromCard(event: MouseEvent) {
		if (
			event.target instanceof Element &&
			event.target.closest('button, a, input, select, textarea, [contenteditable="true"]')
		)
			return;
		onOpen(event);
	}

	function cardClick(node: HTMLElement) {
		node.addEventListener('click', openFromCard);
		return { destroy: () => node.removeEventListener('click', openFromCard) };
	}
</script>

<!-- The title button remains the keyboard-accessible way to open the song. -->
<article
	class="song-card"
	class:selected
	class:reorderable
	class:dragging
	class:drop-target={dropTarget}
	class:drop-invalid={dropInvalid}
	class:share-open={shareOpen}
	class:trashed
	class:template
	data-song-id={song.id}
	use:cardClick
>
	{#if dropInvalid}<div class="song-drop-invalid" aria-hidden="true">
			<Icon name="close" size={64} />
		</div>{/if}
	{#if template}<span class="song-card-template-icon">
			<Icon name="template" size={18} /><span class="song-card-number">
				{t($locale, 'template')}
			</span>
		</span>{/if}
	{#if reorderable}<button
			type="button"
			class="song-drag-handle"
			disabled={reorderDisabled}
			onpointerdown={onReorderStart}
			onkeydown={(event) => {
				if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
				event.preventDefault();
				event.stopPropagation();
				onReorderKey(event.key === 'ArrowUp' ? -1 : 1);
			}}
			aria-label={reorderMultiple
				? t($locale, 'reorderSongs')
				: `${t($locale, 'reorderSong')}: ${displayTitle}`}
			title={t($locale, reorderMultiple ? 'reorderSongs' : 'reorderSong')}
		>
			<Icon name="grip" size={20} />
		</button>{/if}
	<button
		type="button"
		class="song-select-toggle"
		data-tour="song-select"
		class:selected
		onclick={onSelect}
		aria-label={`${t($locale, selected ? 'removeFromSelection' : 'addToSelection')}: ${displayTitle}`}
		aria-pressed={selected}
	>
		{#if selected}<Icon name="check" size={16} />{/if}
	</button>
	<div class="song-card-main">
		<button
			type="button"
			class="song-card-title song-card-title-button"
			onclick={onOpen}
			aria-label={`${t($locale, 'view')}: ${displayTitle}`}
		>
			<HighlightedText text={displayTitle} {query} />
		</button>
		{#if author && !trashed}<button
				type="button"
				class="song-card-author song-card-meta-button"
				data-tour="card-filter"
				onclick={() => onFilter(author.key, author.value)}
				aria-label={`${t($locale, 'addFilter')}: ${t($locale, author.key)} ${author.value}`}
			>
				<HighlightedText text={author.value} {query} />
			</button>{:else if author}<span class="song-card-author">{author.value}</span>{/if}
		{#if metadata.album[0] || metadata.year[0]}<div class="song-card-detail">
				{#if metadata.album[0] && !trashed}<button
						type="button"
						class="song-card-meta-button"
						data-tour="card-filter"
						onclick={() => onFilter('album', metadata.album[0])}
						aria-label={`${t($locale, 'addFilter')}: ${t($locale, 'album')} ${metadata.album[0]}`}
					>
						<HighlightedText text={metadata.album[0]} {query} />
					</button>{:else if metadata.album[0]}<span>{metadata.album[0]}</span>{/if}
				{#if metadata.album[0] && metadata.year[0]}<span aria-hidden="true">·</span>{/if}
				{#if metadata.year[0] && !trashed}<button
						type="button"
						class="song-card-meta-button"
						data-tour="card-filter"
						onclick={() => onFilter('year', metadata.year[0])}
						aria-label={`${t($locale, 'addFilter')}: ${t($locale, 'year')} ${metadata.year[0]}`}
					>
						<HighlightedText text={metadata.year[0]} {query} />
					</button>{:else if metadata.year[0]}<span>{metadata.year[0]}</span>{/if}
			</div>{/if}
	</div>
	{#if song.collections.length}<div class="song-card-collections">
			{#each song.collections as link (link.collectionId)}{#if trashed}<span
						class="collection-chip"
					>
						{link.collection.name}
					</span>{:else}<button
						type="button"
						class="collection-chip song-card-chip-button"
						data-tour="card-filter"
						onclick={() => onFilter('collection', link.collection.name)}
						aria-label={`${t($locale, 'addFilter')}: ${t($locale, 'collection')} ${link.collection.name}`}
					>
						<HighlightedText text={link.collection.name} {query} />
					</button>{/if}{/each}
		</div>{/if}
	{#if song.tags.length}<div class="song-card-tags">
			{#each song.tags as link (link.tagId)}{#if trashed}<span class="tag-chip">
						{link.tag.name}
					</span>{:else}<button
						type="button"
						class="tag-chip song-card-chip-button"
						data-tour="card-filter"
						onclick={() => onFilter('tag', link.tag.name)}
						aria-label={`${t($locale, 'addFilter')}: ${t($locale, 'tag')} ${link.tag.name}`}
					>
						<HighlightedText text={link.tag.name} {query} />
					</button>{/if}{/each}
		</div>{/if}
	<div class="song-card-footer">
		<span class="song-card-number">{number}</span>
		<div class="song-card-actions" data-tour="card-actions">
			<button
				type="button"
				class="icon-button"
				onclick={onOpen}
				aria-label={`${t($locale, 'view')}: ${displayTitle}`}
				title={t($locale, 'view')}
			>
				<Icon name="eye" size={18} />
			</button>
			{#if !trashed}<button
					type="button"
					class="icon-button"
					data-tour="card-edit"
					onclick={onEdit}
					aria-label={`${t($locale, 'edit')}: ${displayTitle}`}
					title={t($locale, 'edit')}
				>
					<Icon name="edit" size={18} />
				</button>
				<button
					type="button"
					class="icon-button"
					data-tour="card-classify"
					onclick={onClassify}
					aria-label={`${t($locale, 'classify')}: ${displayTitle}`}
					title={t($locale, 'classify')}
				>
					<Icon name="tag" size={18} />
				</button>
				<ShareMenu
					open={shareOpen}
					title={displayTitle}
					onToggle={onShareToggle}
					onSelect={onShare}
				/>{/if}
			{#if trashed}<button
					type="button"
					class="icon-button restore-action"
					onclick={onRestore}
					aria-label={`${t($locale, 'restore')}: ${displayTitle}`}
					title={t($locale, 'restore')}
				>
					<Icon name="restore" size={18} />
				</button>{/if}
			<button
				type="button"
				class="icon-button danger"
				onclick={onDelete}
				aria-label={`${t($locale, 'delete')}: ${displayTitle}`}
				title={t($locale, 'delete')}
			>
				<Icon name="trash" size={18} />
			</button>
		</div>
	</div>
</article>
