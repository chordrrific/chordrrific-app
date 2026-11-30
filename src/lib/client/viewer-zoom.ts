import { createZoomPreference } from './zoom-preference.js';

export { zoomRange } from './zoom-preference.js';
export const {
	zoom: viewerZoom,
	init: initViewerZoom,
	set: setViewerZoom
} = createZoomPreference('chordrrific-viewer-zoom');
