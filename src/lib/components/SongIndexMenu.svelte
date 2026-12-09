<script lang="ts">
	import { locale, t } from '#lib/client/i18n.js';
	import type { Song } from '#lib/client/types.js';
	import { displaySongTitle } from '#lib/core/song-title.js';

	let {
		songs,
		activeId,
		onChoose,
		library = false,
		metadataSeparator = ' / '
	} = $props<{
		songs: readonly Song[];
		activeId?: string | null;
		onChoose: (song: Song) => void;
		library?: boolean;
		metadataSeparator?: string;
	}>();
</script>

<div
	class="song-position-menu"
	class:library-index-menu={library}
	role="menu"
	aria-label={t($locale, 'chooseSong')}
>
	{#each songs as song, index (song.id)}<button
			type="button"
			role={activeId === undefined ? 'menuitem' : 'menuitemradio'}
			aria-checked={activeId === undefined ? undefined : song.id === activeId}
			class:active={activeId !== undefined && song.id === activeId}
			onclick={() => onChoose(song)}
		>
			<span class="song-position-number">{index + 1}</span>
			<span class="song-position-name" title={displaySongTitle(song, metadataSeparator)}>
				{displaySongTitle(song, metadataSeparator)}
			</span>
		</button>{/each}
</div>
