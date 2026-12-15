import type { SongViewerPins, SongViewerPinUpdate } from '#lib/core/viewer-preferences.js';

export interface User {
	id: string;
	email: string;
	isAdmin: boolean;
	isActive?: boolean;
	emailVerifiedAt?: string | null;
	createdAt?: string;
}
export interface RegistrationStatus {
	registrationOpen: boolean;
	registrationEnabled: boolean;
	registrationLimit: number;
	registrationCount: number;
}
export interface Tag {
	id: string;
	name: string;
}
export interface CollectionEntry {
	songId: string;
	position: number;
	song: { id: string; title: string };
}
export interface Collection {
	id: string;
	name: string;
	songs: CollectionEntry[];
}
export interface Song extends SongViewerPins {
	id: string;
	title: string;
	content: string;
	createdAt: string;
	updatedAt: string;
	importedAt: string | null;
	tags: ({ tagId: string; tag: Tag } & SongViewerPinUpdate)[];
	collections: ({ collectionId: string; collection: Collection } & SongViewerPinUpdate)[];
}

export interface SongTemplate {
	id: string;
	ownerId: string | null;
	title: string;
	content: string;
}

export interface TrashEntry {
	id: string;
	kind: 'song' | 'template';
	title: string;
	content: string;
	deletedAt: string;
	snapshot: {
		createdAt: string;
		updatedAt: string;
		importedAt?: string | null;
		pinnedTone?: number | null;
		pinnedNotation?: Song['pinnedNotation'];
		pinnedInstrument?: Song['pinnedInstrument'];
		pinnedChorusMode?: Song['pinnedChorusMode'];
		pinnedChordsMode?: Song['pinnedChordsMode'];
		pinnedChordsSize?: number | null;
		pinnedChordsRows?: Song['pinnedChordsRows'];
		pinnedChordsScrollGlow?: boolean | null;
		tags?: string[];
		tagPins?: ({ name: string } & SongViewerPinUpdate)[];
		collections?: ({ name: string; position: number } & SongViewerPinUpdate)[];
		global?: boolean;
	};
}
