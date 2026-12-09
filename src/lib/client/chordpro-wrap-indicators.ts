import { EditorView, ViewPlugin, type ViewUpdate } from '@codemirror/view';

interface TextRow {
	top: number;
}

function wrappedRows(line: HTMLElement): TextRow[] {
	const rows: TextRow[] = [];
	const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
	const range = document.createRange();
	while (walker.nextNode()) {
		const node = walker.currentNode;
		range.selectNodeContents(node);
		for (const rect of range.getClientRects()) {
			if (rect.width <= 0 || rect.height <= 0) continue;
			if (!rows.some((row) => Math.abs(row.top - rect.top) < 2)) rows.push({ top: rect.top });
		}
	}
	rows.sort((a, b) => a.top - b.top);
	return rows.slice(1);
}

export const chordProWrapIndicators = ViewPlugin.fromClass(
	class {
		private readonly view: EditorView;
		private readonly layer: HTMLDivElement;
		private readonly resizeObserver: ResizeObserver;
		private readonly onScroll: () => void;

		constructor(view: EditorView) {
			this.view = view;
			this.layer = document.createElement('div');
			this.layer.className = 'cm-chordpro-wrap-indicators';
			this.layer.setAttribute('aria-hidden', 'true');
			view.dom.append(this.layer);
			this.onScroll = () => this.schedule(view);
			view.scrollDOM.addEventListener('scroll', this.onScroll);
			this.resizeObserver = new ResizeObserver(this.onScroll);
			this.resizeObserver.observe(view.dom);
			this.resizeObserver.observe(view.contentDOM);
			this.schedule(view);
		}

		update(update: ViewUpdate) {
			if (update.docChanged || update.viewportChanged || update.geometryChanged)
				this.schedule(update.view);
		}

		private schedule(view: EditorView) {
			view.requestMeasure({
				key: this.layer,
				read: () => {
					const editor = view.dom.getBoundingClientRect();
					const scroller = view.scrollDOM.getBoundingClientRect();
					const markers: { top: number; left: number }[] = [];
					for (const line of view.contentDOM.querySelectorAll<HTMLElement>('.cm-line')) {
						const left = line.getBoundingClientRect().left - editor.left + 2;
						for (const row of wrappedRows(line)) {
							if (row.top < scroller.top || row.top >= scroller.bottom) continue;
							markers.push({ top: row.top - editor.top, left });
						}
					}
					return markers;
				},
				write: (markers) => {
					this.layer.replaceChildren(
						...markers.map(({ top, left }) => {
							const marker = document.createElement('span');
							marker.className = 'cm-chordpro-wrap-indicator';
							marker.textContent = '↳';
							marker.style.top = `${top}px`;
							marker.style.left = `${left}px`;
							return marker;
						})
					);
				}
			});
		}

		destroy() {
			this.view.scrollDOM.removeEventListener('scroll', this.onScroll);
			this.resizeObserver.disconnect();
			this.layer.remove();
		}
	}
);
