import { exportChordPro, type SharedSong } from '#lib/core/song-sharing.js';
import { withTransferMetadata } from '#lib/core/song-transfer-metadata.js';
import type { Collection, Song } from './types.js';

export interface ChordProExport {
	fileName: string;
	content: string;
}

export interface SongExportOptions {
	includeCollections: boolean;
	includeTags: boolean;
}

export function buildChordProExport(
	songs: readonly Song[],
	collections: readonly Collection[],
	options: SongExportOptions
): ChordProExport {
	const byCollection = new Map(collections.map((collection) => [collection.id, collection]));
	const shared: SharedSong[] = songs.map((song) => ({
		content: withTransferMetadata(
			song.content,
			options.includeTags ? song.tags.map((link) => link.tag.name) : [],
			song
		),
		collections: options.includeCollections
			? song.collections.map((link) => {
					const collection = byCollection.get(link.collectionId);
					const membership = collection?.songs.find((entry) => entry.songId === song.id);
					if (!collection || !membership) {
						throw new Error(`Collection order is unavailable for ${song.title}`);
					}
					return { name: collection.name, order: membership.position + 1 };
				})
			: []
	}));
	const baseName =
		songs.length === 1
			? songs[0].title
					.replace(/[<>:"/\\|?*\p{Cc}]/gu, ' ')
					.replace(/[.\s]+$/g, '')
					.trim()
					.slice(0, 100) || 'song'
			: `Chordrrific-${songs.length}-songs`;
	return {
		fileName: `${baseName}.chordpro`,
		content: exportChordPro(shared, options.includeCollections)
	};
}

type SavePicker = (options: {
	suggestedName: string;
	types: { description: string; accept: Record<string, string[]> }[];
}) => Promise<{
	createWritable(): Promise<{ write(data: Blob): Promise<void>; close(): Promise<void> }>;
}>;

export async function deliverChordProExport(bundle: ChordProExport): Promise<void> {
	const file = new File([bundle.content], bundle.fileName, { type: 'text/plain' });
	const mobile = window.matchMedia?.('(pointer: coarse)').matches ?? false;
	if (mobile && typeof navigator.canShare === 'function' && typeof navigator.share === 'function') {
		const shareFile = navigator.canShare({ files: [file] })
			? file
			: new File([bundle.content], bundle.fileName.replace(/\.chordpro$/, '.txt'), {
					type: 'text/plain'
				});
		if (navigator.canShare({ files: [shareFile] })) {
			await navigator.share({ files: [shareFile], title: bundle.fileName });
			return;
		}
	}
	const picker = (window as Window & { showSaveFilePicker?: SavePicker }).showSaveFilePicker;
	if (picker) {
		const handle = await picker.call(window, {
			suggestedName: bundle.fileName,
			types: [{ description: 'ChordPro', accept: { 'text/plain': ['.chordpro', '.cho', '.txt'] } }]
		});
		const writable = await handle.createWritable();
		await writable.write(file);
		await writable.close();
		return;
	}
	const url = URL.createObjectURL(file);
	const link = document.createElement('a');
	link.href = url;
	link.download = bundle.fileName;
	document.body.append(link);
	link.click();
	link.remove();
	window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
