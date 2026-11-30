import { createZoomPreference } from './zoom-preference.js';

export const {
	zoom: editorZoom,
	init: initEditorZoom,
	set: setEditorZoom
} = createZoomPreference('chordrrific-editor-zoom');
