<script lang="ts">
	import { onMount } from 'svelte';
	import { registerAppBackHandler } from '#lib/client/app-back.js';
	import {
		assistantId,
		assistantLabelKind,
		assistantSongLabels,
		assistantSongKeyBeforeNode,
		assistantTextWrapperKinds,
		canInsertAssistantNode,
		canMoveAssistantNodeToSlot,
		canReplaceAssistantNode,
		canWrapAssistantText,
		duplicateAssistantNode,
		isAssistantCodeComment,
		metadataFields,
		moveAssistantNodeToSlot,
		newAssistantNode,
		parseAssistantSong,
		replaceAssistantNode,
		serializeAssistantSong,
		canSwapAssistantNodes,
		swapAssistantNodes,
		validateAssistantSong,
		wrapAssistantText,
		type AssistantKind,
		type AssistantNode,
		type AssistantValidationIssue
	} from '#lib/client/assistant-song.js';
	import AssistantTextDialog from './AssistantTextDialog.svelte';
	import CarouselChordPicker from './CarouselChordPicker.svelte';
	import { songKeyValues } from '#lib/core/song-key-options.js';
	import { songKeyOptionLabel } from '#lib/client/song-key-presentation.js';
	import { assistantSongContentAroundNode } from '#lib/client/assistant-chord-row.js';
	import AssistantBlockTagDialog from './AssistantBlockTagDialog.svelte';
	import AssistantMetadataTextInput from './AssistantMetadataTextInput.svelte';
	import { createUndoHistory } from '#lib/client/undo-history.js';
	import Icon from './Icon.svelte';
	import NumericValueControl from './NumericValueControl.svelte';
	import { locale, t } from '#lib/client/i18n.js';
	import type { Notation } from '#lib/core/viewer-preferences.js';
	import type { MinorChordDisplaySuffix } from '#lib/core/user-preferences.js';
	let {
		value,
		onChange,
		onValidationChange,
		validationIssues = [],
		zoom = 100,
		onZoomChange,
		notation = 'solfege',
		minorChordDisplaySuffix = 'm',
		extensionPosition = 'normal',
		initialMetadataOpen = true,
		initialBodyOpen = true,
		initialScrollTop = 0,
		onAccordionChange,
		onScroll,
		onHistoryChange,
		onHistoryReady
	} = $props<{
		value: string;
		onChange: (value: string) => void;
		onValidationChange?: (issues: AssistantValidationIssue[]) => void;
		validationIssues?: AssistantValidationIssue[];
		zoom?: number;
		onZoomChange: (value: number) => void;
		notation?: Notation;
		minorChordDisplaySuffix?: MinorChordDisplaySuffix;
		extensionPosition?: string;
		initialMetadataOpen?: boolean;
		initialBodyOpen?: boolean;
		initialScrollTop?: number;
		onAccordionChange?: (metadataOpen: boolean, bodyOpen: boolean) => void;
		onScroll?: (scrollTop: number) => void;
		onHistoryChange?: (state: { canUndo: boolean; canRedo: boolean }) => void;
		onHistoryReady?: (actions: { undo: () => void; redo: () => void } | null) => void;
	}>();
	function initialSong() {
		return parseAssistantSong(value);
	}
	function initialHistory() {
		return createUndoHistory(value);
	}
	function initialPublishedValue() {
		return value;
	}
	function initialAccordionState() {
		return { metadata: initialMetadataOpen, body: initialBodyOpen };
	}
	let song = $state(initialSong());
	let history = initialHistory();
	let lastPublished = initialPublishedValue();
	let editing = $state<AssistantNode | null>(null);
	let keyPickerTarget = $state<'metadata' | AssistantNode | null>(null);
	let labeling = $state<AssistantNode | null>(null);
	let dragging = $state<string | null>(null);
	let dropTarget = $state<string | null>(null);
	let swapTarget = $state<string | null>(null);
	let addMenu = $state<string | null>(null);
	let typeMenu = $state<string | null>(null);
	let songLabels = $derived(assistantSongLabels(song));
	let metadataOpen = $state(initialAccordionState().metadata);
	let bodyOpen = $state(initialAccordionState().body);
	let pointerDrag: { id: string; pointerId: number } | null = null;
	let dragPointer: { x: number; y: number } | null = null;
	let scrollFrame: number | null = null;
	let editorViewport: HTMLDivElement;
	onMount(() => {
		const unregisterBack = registerAppBackHandler(() => {
			if (pointerDrag || dragging) {
				cancelPointerDrag();
				return true;
			}
			if (typeMenu) {
				typeMenu = null;
				return true;
			}
			if (!addMenu) return false;
			addMenu = null;
			return true;
		}, 20);
		editorViewport.scrollTop = initialScrollTop;
		onValidationChange?.(validateAssistantSong(song));
		onHistoryReady?.({ undo, redo });
		updateHistoryButtons();
		return () => {
			unregisterBack();
			if (scrollFrame !== null) cancelAnimationFrame(scrollFrame);
			onHistoryReady?.(null);
		};
	});
	const labelsEs: Record<AssistantKind, string> = {
		text: 'Texto',
		chorus: 'Estribillo',
		'chorus-reference': 'Referencia de estribillo',
		verse: 'Verso',
		bridge: 'Puente',
		comment: 'Comentario',
		transpose: 'Transposición',
		bis: 'Bis',
		key: 'Tonalidad',
		capo: 'Cejilla',
		manual: 'Directiva manual'
	};
	const labelsEn: Record<AssistantKind, string> = {
		text: 'Text',
		chorus: 'Chorus',
		'chorus-reference': 'Chorus reference',
		verse: 'Verse',
		bridge: 'Bridge',
		comment: 'Comment',
		transpose: 'Transposition',
		bis: 'Bis',
		key: 'Key',
		capo: 'Capo',
		manual: 'Manual directive'
	};
	let labels = $derived($locale === 'es' ? labelsEs : labelsEn);
	let ui = $derived(
		$locale === 'es'
			? {
					add: 'Añadir aquí',
					drag: 'Arrastrar para ordenar',
					empty: 'Sin texto',
					edit: 'Editar texto',
					style: 'Estilo del comentario',
					normal: 'Normal',
					italic: 'Cursiva',
					box: 'Caja',
					label: 'Rótulo',
					repeat: 'Repeticiones',
					delete: 'Eliminar',
					duplicate: 'Duplicar',
					actions: 'Acciones',
					metadata: 'Metadatos',
					body: 'Cuerpo',
					name: 'Nombre',
					value: 'Valor',
					clear: 'Limpiar',
					addMeta: '＋ Añadir meta',
					changeType: 'Cambiar tipo de elemento',
					wrapText: 'Envolver texto',
					chooseLabel: 'Elegir rótulo'
				}
			: {
					add: 'Add here',
					drag: 'Drag to reorder',
					empty: 'No text',
					edit: 'Edit text',
					style: 'Comment style',
					normal: 'Normal',
					italic: 'Italic',
					box: 'Box',
					label: 'Label',
					repeat: 'Repeats',
					delete: 'Delete',
					duplicate: 'Duplicate',
					actions: 'Actions',
					metadata: 'Metadata',
					body: 'Body',
					name: 'Name',
					value: 'Value',
					clear: 'Clear',
					addMeta: '＋ Add meta',
					changeType: 'Change element type',
					wrapText: 'Wrap text',
					chooseLabel: 'Choose label'
				}
	);
	function updateHistoryButtons() {
		onHistoryChange?.({ canUndo: history.canUndo, canRedo: history.canRedo });
	}
	function undo() {
		restoreHistory(history.undo());
	}
	function redo() {
		restoreHistory(history.redo());
	}
	function changed(group?: string) {
		const next = serializeAssistantSong(song);
		history.push(next, group);
		updateHistoryButtons();
		lastPublished = next;
		onChange(next);
		onValidationChange?.(validateAssistantSong(song));
	}
	function restoreHistory(next: string | null) {
		if (next === null) return;
		editing = null;
		labeling = null;
		addMenu = null;
		typeMenu = null;
		song = parseAssistantSong(next);
		lastPublished = next;
		updateHistoryButtons();
		onChange(next);
		onValidationChange?.(validateAssistantSong(song));
	}
	$effect(() => {
		if (value === lastPublished) return;
		song = parseAssistantSong(value);
		history = createUndoHistory(value);
		lastPublished = value;
		updateHistoryButtons();
		onValidationChange?.(validateAssistantSong(song));
	});
	function historyKeydown(event: KeyboardEvent) {
		if (
			!(event.target instanceof Node) ||
			!editorViewport?.contains(event.target) ||
			!(event.ctrlKey || event.metaKey) ||
			event.altKey ||
			(event.target instanceof Element &&
				event.target.closest('input, textarea, [contenteditable="true"]'))
		)
			return;
		const isRedo =
			(event.key.toLowerCase() === 'z' && event.shiftKey) || event.key.toLowerCase() === 'y';
		if (!isRedo && (event.key.toLowerCase() !== 'z' || event.shiftKey)) return;
		event.preventDefault();
		if (isRedo) redo();
		else undo();
	}
	function numericValue(raw: string | undefined): number | null {
		const parsed = Number(raw);
		return raw?.trim() && Number.isFinite(parsed) ? parsed : null;
	}
	function add(list: AssistantNode[], index: number, kind: AssistantKind) {
		list.splice(index, 0, newAssistantNode(kind));
		changed();
	}
	function changeType(
		list: AssistantNode[],
		index: number,
		kind: AssistantKind,
		parent: AssistantKind | null,
		bisDepth: number
	) {
		const node = list[index];
		if (!node || !canReplaceAssistantNode(node, kind, parent, bisDepth, list)) return;
		list[index] = replaceAssistantNode(node, kind);
		typeMenu = null;
		changed();
	}
	function wrapText(
		list: AssistantNode[],
		index: number,
		kind: (typeof assistantTextWrapperKinds)[number],
		parent: AssistantKind | null,
		bisDepth: number
	) {
		const node = list[index];
		if (!node || !canWrapAssistantText(node, kind, parent, bisDepth)) return;
		list[index] = wrapAssistantText(node, kind);
		typeMenu = null;
		changed();
	}
	function textCardClick(element: HTMLElement, initialNode: AssistantNode) {
		let currentNode = initialNode;
		function click(event: MouseEvent) {
			if (currentNode.kind !== 'text' || !window.matchMedia('(max-width: 550px)').matches) return;
			if (
				event.target instanceof Element &&
				event.target.closest('button, a, input, select, textarea, .assistant-text-icon')
			)
				return;
			editing = currentNode;
		}
		element.addEventListener('click', click);
		return {
			update(node: AssistantNode) {
				currentNode = node;
			},
			destroy() {
				element.removeEventListener('click', click);
			}
		};
	}
	function remove(list: AssistantNode[], index: number) {
		list.splice(index, 1);
		changed();
	}
	function duplicate(list: AssistantNode[], index: number) {
		if (duplicateAssistantNode(song, list, index)) changed();
		typeMenu = null;
	}
	const slotKey = (parentId: string | null, index: number) => `${parentId ?? 'root'}:${index}`;
	type DropDestination = { kind: 'slot'; element: HTMLElement } | { kind: 'node'; id: string };
	function destinationAtPoint(x: number, y: number): DropDestination | null {
		const hit = document
			.elementFromPoint(x, y)
			?.closest<HTMLElement>('.assistant-add-slot, .assistant-node');
		if (!hit || !editorViewport.contains(hit)) return null;
		if (hit.classList.contains('assistant-add-slot')) return { kind: 'slot', element: hit };
		const rect = hit.getBoundingClientRect();
		const edge = Math.min(20, rect.height / 4);
		const slot =
			y < rect.top + edge
				? hit.previousElementSibling
				: y > rect.bottom - edge
					? hit.nextElementSibling
					: null;
		if (slot instanceof HTMLElement && slot.classList.contains('assistant-add-slot'))
			return { kind: 'slot', element: slot };
		const id = hit.dataset.nodeId;
		return id ? { kind: 'node', id } : null;
	}
	function canMoveToSlot(id: string, slot: HTMLElement): boolean {
		return canMoveAssistantNodeToSlot(
			song,
			id,
			slot.dataset.parentId || null,
			Number(slot.dataset.index)
		);
	}
	function updatePointerTarget(x: number, y: number) {
		const destination = destinationAtPoint(x, y);
		dropTarget =
			destination?.kind === 'slot' &&
			pointerDrag &&
			canMoveToSlot(pointerDrag.id, destination.element)
				? slotKey(
						destination.element.dataset.parentId || null,
						Number(destination.element.dataset.index)
					)
				: null;
		swapTarget =
			destination?.kind === 'node' &&
			pointerDrag &&
			canSwapAssistantNodes(song, pointerDrag.id, destination.id)
				? destination.id
				: null;
	}
	function autoScrollDrag() {
		if (!pointerDrag || !dragPointer) return;
		const { x, y } = dragPointer;
		const rect = editorViewport.getBoundingClientRect();
		const speed = y < rect.top + 55 ? -10 : y > rect.bottom - 55 ? 10 : 0;
		if (speed && x >= rect.left && x <= rect.right) {
			editorViewport.scrollTop += speed;
			updatePointerTarget(x, y);
		}
		scrollFrame = requestAnimationFrame(autoScrollDrag);
	}
	function cancelPointerDrag() {
		if (scrollFrame !== null) cancelAnimationFrame(scrollFrame);
		scrollFrame = null;
		pointerDrag = null;
		dragPointer = null;
		dragging = null;
		dropTarget = null;
		swapTarget = null;
	}
	function endPointerDrag(event: PointerEvent) {
		if (!pointerDrag || event.pointerId !== pointerDrag.pointerId) return;
		const destination = destinationAtPoint(event.clientX, event.clientY);
		if (destination?.kind === 'slot' && canMoveToSlot(pointerDrag.id, destination.element))
			moveToSlot(pointerDrag.id, destination.element);
		else if (
			destination?.kind === 'node' &&
			swapAssistantNodes(song, pointerDrag.id, destination.id)
		)
			changed();
		cancelPointerDrag();
	}
	function moveToSlot(id: string, slot: HTMLElement) {
		if (
			moveAssistantNodeToSlot(song, id, slot.dataset.parentId || null, Number(slot.dataset.index))
		)
			changed();
	}
	function isCommentText(id: string, list: AssistantNode[] = song.body): boolean {
		return list.some(
			(node) =>
				(node.kind === 'comment' && node.children?.some((child) => child.id === id)) ||
				(node.children ? isCommentText(id, node.children) : false)
		);
	}
	function visibleNodes(list: AssistantNode[]): { node: AssistantNode; index: number }[] {
		return list.flatMap((node, index) => (isAssistantCodeComment(node) ? [] : [{ node, index }]));
	}
</script>

{#snippet addSlot(
	list: AssistantNode[],
	index: number,
	parent: AssistantKind | null,
	bisDepth: number,
	parentId: string | null
)}
	{#if parent !== 'comment' || list.length === 0}
		<div
			class="assistant-add-slot"
			class:drop-target={dropTarget === slotKey(parentId, index)}
			data-parent-id={parentId ?? ''}
			data-index={index}
			role="group"
		>
			<button
				type="button"
				class="assistant-add-trigger"
				data-tour="assistant-add"
				aria-label={ui.add}
				aria-expanded={addMenu === slotKey(parentId, index)}
				onclick={() =>
					(addMenu = addMenu === slotKey(parentId, index) ? null : slotKey(parentId, index))}
			>
				<Icon name="plus" size={17} />
			</button>
			{#if addMenu === slotKey(parentId, index)}
				<div class="assistant-add-menu">
					{#each Object.entries(labels) as [kind, label] (kind)}
						{#if kind !== 'manual' && canInsertAssistantNode(kind as AssistantKind, parent, bisDepth)}
							<button
								type="button"
								onclick={() => {
									add(list, index, kind as AssistantKind);
									addMenu = null;
								}}
							>
								{label}
							</button>
						{/if}
					{/each}
				</div>
			{/if}
		</div>
	{/if}
{/snippet}

{#snippet duplicateMenuAction(list: AssistantNode[], index: number, hasOtherActions: boolean)}
	<button type="button" class="assistant-duplicate-action" onclick={() => duplicate(list, index)}>
		<Icon name="duplicate" size={18} />{ui.duplicate}
	</button>
	{#if hasOtherActions}<div class="assistant-menu-separator" role="separator"></div>{/if}
{/snippet}

{#snippet renderNodes(
	list: AssistantNode[],
	parent: AssistantKind | null,
	bisDepth: number,
	parentId: string | null
)}
	{#each visibleNodes(list) as { node, index } (node.id)}
		{@render addSlot(list, index, parent, bisDepth, parentId)}
		<div
			class="assistant-node"
			class:dragging={dragging === node.id}
			class:swap-target={swapTarget === node.id}
			data-node-id={node.id}
			class:invalid={validationIssues.some(
				(issue: AssistantValidationIssue) => issue.id === node.id
			)}
			use:textCardClick={node}
		>
			{#if swapTarget === node.id}<div class="assistant-swap-overlay" aria-hidden="true">
					<Icon name="swap" size={64} />
				</div>{/if}
			<div class="assistant-node-head">
				<button
					type="button"
					class="assistant-drag"
					data-tour="assistant-drag"
					onpointerdown={(event) => {
						if (event.button !== 0) return;
						event.preventDefault();
						pointerDrag = { id: node.id, pointerId: event.pointerId };
						dragPointer = { x: event.clientX, y: event.clientY };
						dragging = node.id;
						event.currentTarget.setPointerCapture(event.pointerId);
						scrollFrame = requestAnimationFrame(autoScrollDrag);
					}}
					onpointermove={(event) => {
						if (!pointerDrag || event.pointerId !== pointerDrag.pointerId) return;
						dragPointer = { x: event.clientX, y: event.clientY };
						updatePointerTarget(event.clientX, event.clientY);
					}}
					onpointerup={endPointerDrag}
					onpointercancel={cancelPointerDrag}
					title={ui.drag}
					aria-label={`${ui.drag}: ${labels[node.kind]}`}
				>
					<Icon name="grip" size={20} />
				</button>
				<div class="assistant-node-content">
					<div
						class="assistant-heading"
						class:text-heading={node.kind === 'text'}
						class:bis-heading={node.kind === 'bis'}
						class:transpose-heading={node.kind === 'transpose'}
					>
						{#if node.kind === 'text'}
							<div class="assistant-type-control assistant-text-icon">
								{#if parent !== 'comment'}
									<button
										type="button"
										class="assistant-node-title"
										data-tour="assistant-wrap"
										title={ui.actions}
										aria-label={ui.actions}
										aria-expanded={typeMenu === node.id}
										onclick={() => {
											typeMenu = typeMenu === node.id ? null : node.id;
											addMenu = null;
										}}
									>
										<Icon name="document" size={18} />
									</button>
									{#if typeMenu === node.id}<div class="assistant-add-menu assistant-type-menu">
											{@render duplicateMenuAction(
												list,
												index,
												assistantTextWrapperKinds.some((kind) =>
													canWrapAssistantText(node, kind, parent, bisDepth)
												)
											)}
											{#each assistantTextWrapperKinds as kind (kind)}
												{#if canWrapAssistantText(node, kind, parent, bisDepth)}
													<button
														type="button"
														onclick={() => wrapText(list, index, kind, parent, bisDepth)}
													>
														{labels[kind]}
													</button>
												{/if}
											{/each}
										</div>{/if}
								{:else}<span class="assistant-node-title">
										<Icon name="document" size={18} />
									</span>{/if}
							</div>
						{:else}
							<div class="assistant-type-control">
								<button
									type="button"
									class="assistant-node-title"
									data-tour="assistant-replace"
									title={ui.actions}
									aria-label={`${ui.actions}: ${labels[node.kind]}`}
									aria-expanded={typeMenu === node.id}
									onclick={() => {
										typeMenu = typeMenu === node.id ? null : node.id;
										addMenu = null;
									}}
								>
									{node.kind === 'manual' ? `{${node.name}}` : labels[node.kind]}
								</button>
								{#if typeMenu === node.id}<div class="assistant-add-menu assistant-type-menu">
										{@render duplicateMenuAction(
											list,
											index,
											node.kind !== 'manual' &&
												Object.entries(labels).some(
													([kind]) =>
														kind !== node.kind &&
														canReplaceAssistantNode(
															node,
															kind as AssistantKind,
															parent,
															bisDepth,
															list
														)
												)
										)}
										{#if node.kind !== 'manual'}
											{#each Object.entries(labels) as [kind, label] (kind)}
												{#if kind !== node.kind && canReplaceAssistantNode(node, kind as AssistantKind, parent, bisDepth, list)}
													<button
														type="button"
														onclick={() =>
															changeType(list, index, kind as AssistantKind, parent, bisDepth)}
													>
														{label}
													</button>
												{/if}
											{/each}
										{/if}
									</div>{/if}
							</div>
						{/if}
						{#if assistantLabelKind(node.kind)}
							<button
								type="button"
								class:tag-chip={Boolean(node.label)}
								class:assistant-label-icon={!node.label}
								class="assistant-label-trigger"
								title={node.label || ui.chooseLabel}
								aria-label={`${ui.chooseLabel}: ${node.label || labels[node.kind]}`}
								onclick={() => (labeling = node)}
							>
								{#if node.label}<span>{node.label}</span>{:else}<Icon name="tag" size={17} />{/if}
							</button>
						{/if}
					</div>
					{#if node.kind === 'text'}
						<button
							type="button"
							class="assistant-excerpt"
							title={ui.edit}
							onclick={() => (editing = node)}
						>
							{node.text?.replace(/\s+/g, ' ').trim() || ui.empty}
						</button>
					{:else if node.kind === 'comment'}
						<div class="assistant-comment-style" role="group" aria-label={ui.style}>
							<button
								type="button"
								title={ui.italic}
								aria-label={ui.italic}
								class:active={node.style === 'italic'}
								aria-pressed={node.style === 'italic'}
								onclick={() => {
									node.style = node.style === 'italic' ? 'normal' : 'italic';
									changed();
								}}
							>
								<span class="assistant-style-name">{ui.italic}</span><span
									class="assistant-style-icon italic"
									aria-hidden="true"
								>
									𝑰
								</span>
							</button>
							<button
								type="button"
								title={ui.box}
								aria-label={ui.box}
								class:active={node.style === 'box'}
								aria-pressed={node.style === 'box'}
								onclick={() => {
									node.style = node.style === 'box' ? 'normal' : 'box';
									changed();
								}}
							>
								<span class="assistant-style-name">{ui.box}</span><span
									class="assistant-style-icon"
									aria-hidden="true"
								>
									<Icon name="box" size={18} />
								</span>
							</button>
						</div>
					{:else if node.kind === 'transpose'}
						<NumericValueControl
							value={numericValue(node.value)}
							allowPerpendicularScrub
							min={-12}
							max={12}
							nullable
							nullText="-"
							label={labels.transpose}
							onChange={(value) => {
								node.value = value === null ? '' : String(value);
								changed(`node:${node.id}:transpose`);
							}}
						/>
					{:else if node.kind === 'capo'}
						<input
							type="range"
							min="0"
							max="24"
							value={node.value || '0'}
							oninput={(event) => {
								node.value = event.currentTarget.value;
								changed(`node:${node.id}:capo`);
							}}
							aria-label="Cejilla"
						/>
						<output>{node.value || 0}</output>
					{:else if node.kind === 'bis'}
						<NumericValueControl
							value={numericValue(node.repeat)}
							allowPerpendicularScrub
							min={2}
							max={99}
							nullable
							nullText="-"
							label={ui.repeat}
							onChange={(value) => {
								node.repeat = value === null ? '' : String(value);
								changed(`node:${node.id}:repeat`);
							}}
						/>
					{:else if node.kind === 'key'}
						<div class="assistant-key-control">
							<select
								aria-label="Tonalidad"
								value={node.value}
								onchange={(event) => {
									node.value = event.currentTarget.value;
									changed(`node:${node.id}:key`);
								}}
							>
								{#each songKeyValues as value (value)}<option {value}>
										{songKeyOptionLabel(value, notation)}
									</option>{/each}
							</select>
							<button
								type="button"
								class="icon-button"
								aria-label={$locale === 'es' ? 'Insertar tonalidad' : 'Insert key'}
								onclick={() => (keyPickerTarget = node)}
							>
								<Icon name="music" size={18} />
							</button>
						</div>
					{/if}
					<button
						type="button"
						class="icon-button danger assistant-delete"
						data-tour="assistant-delete"
						title={ui.delete}
						aria-label={`${ui.delete}: ${labels[node.kind]}`}
						onclick={() => remove(list, index)}
					>
						<Icon name="trash" size={18} />
					</button>
				</div>
			</div>
			{#if node.children}
				<div class="assistant-children">
					{@render renderNodes(
						node.children,
						node.kind,
						node.kind === 'bis' ? bisDepth + 1 : bisDepth,
						node.id
					)}
				</div>
			{/if}
		</div>
	{/each}
	{@render addSlot(list, list.length, parent, bisDepth, parentId)}
{/snippet}

<svelte:window
	onkeydown={historyKeydown}
	onclick={(event) => {
		if (!(event.target as Element)?.closest('.assistant-add-slot')) addMenu = null;
		if (!(event.target as Element)?.closest('.assistant-type-control')) typeMenu = null;
	}}
/>
<div
	class="assistant-song-editor"
	role="group"
	aria-label={$locale === 'es' ? 'Modo asistente' : 'Assistant mode'}
	bind:this={editorViewport}
	onscroll={(event) => onScroll?.(event.currentTarget.scrollTop)}
>
	<section class="assistant-accordion">
		<div class="assistant-accordion-header">
			<button
				type="button"
				class="assistant-accordion-toggle"
				data-tour="assistant-metadata-toggle"
				aria-expanded={metadataOpen}
				onclick={() => {
					metadataOpen = !metadataOpen;
					onAccordionChange?.(metadataOpen, bodyOpen);
				}}
			>
				<Icon name="chevron" size={18} />{ui.metadata}
			</button>
		</div>
		{#if metadataOpen}
			<div class="assistant-metadata" data-tour="assistant-metadata">
				{#each metadataFields as field (field)}
					<div class="assistant-metadata-field">
						<label for={`assistant-metadata-${field}`}>{t($locale, field)}</label>
						{#if field === 'capo'}
							<div class="assistant-range">
								<input
									id={`assistant-metadata-${field}`}
									type="range"
									min="0"
									max="24"
									value={song.metadata.capo || '0'}
									oninput={(event) => {
										song.metadata.capo =
											event.currentTarget.value === '0' ? '' : event.currentTarget.value;
										changed('metadata:capo');
									}}
								/><output>{song.metadata.capo || 0}</output>
							</div>
						{:else if field === 'key'}
							<div class="assistant-key-control">
								<select
									id={`assistant-metadata-${field}`}
									value={song.metadata.key}
									onchange={(event) => {
										song.metadata.key = event.currentTarget.value;
										changed('metadata:key');
									}}
								>
									<option value="">{$locale === 'es' ? 'Sin tonalidad' : 'No key'}</option>
									{#each songKeyValues as value (value)}<option {value}>
											{songKeyOptionLabel(value, notation)}
										</option>{/each}
								</select>
								<button
									type="button"
									class="icon-button"
									aria-label={$locale === 'es' ? 'Insertar tonalidad' : 'Insert key'}
									onclick={() => (keyPickerTarget = 'metadata')}
								>
									<Icon name="music" size={18} />
								</button>
							</div>
						{:else}
							<AssistantMetadataTextInput
								id={`assistant-metadata-${field}`}
								label={t($locale, field)}
								clearLabel={ui.clear}
								value={song.metadata[field]}
								inputmode={field === 'year' ? 'numeric' : undefined}
								pattern={field === 'year' ? '[0-9]{4}' : undefined}
								maxlength={field === 'year' ? 4 : undefined}
								onChange={(value) => {
									song.metadata[field] = value;
									changed(`metadata:${field}`);
								}}
							/>
						{/if}
					</div>
				{/each}
				<div class="assistant-meta-list">
					<strong>Meta</strong>
					{#each song.meta as item, index (item.id)}
						<div class="assistant-meta-row">
							<AssistantMetadataTextInput
								placeholder={ui.name}
								label={`${ui.name} meta`}
								clearLabel={ui.clear}
								value={item.name}
								onChange={(value) => {
									item.name = value;
									changed(`meta:${item.id}:name`);
								}}
							/><AssistantMetadataTextInput
								placeholder={ui.value}
								label={`${ui.value} meta`}
								clearLabel={ui.clear}
								value={item.value}
								onChange={(value) => {
									item.value = value;
									changed(`meta:${item.id}:value`);
								}}
							/><button
								type="button"
								class="icon-button danger"
								aria-label={`${ui.delete} meta`}
								onclick={() => {
									song.meta.splice(index, 1);
									changed();
								}}
							>
								<Icon name="trash" size={18} />
							</button>
						</div>
					{/each}
					<button
						type="button"
						onclick={() => {
							song.meta.push({ id: assistantId(), name: '', value: '' });
							changed();
						}}
					>
						{ui.addMeta}
					</button>
				</div>
			</div>
		{/if}
	</section>
	<section class="assistant-accordion">
		<div class="assistant-accordion-header">
			<button
				type="button"
				class="assistant-accordion-toggle"
				data-tour="assistant-body-toggle"
				aria-expanded={bodyOpen}
				onclick={() => {
					bodyOpen = !bodyOpen;
					onAccordionChange?.(metadataOpen, bodyOpen);
				}}
			>
				<Icon name="chevron" size={18} />{ui.body}
			</button>
		</div>
		{#if bodyOpen}<div
				class="assistant-body"
				data-tour="assistant-body"
				role="group"
				aria-label={ui.body}
			>
				{@render renderNodes(song.body, null, 0, null)}
			</div>{/if}
	</section>
</div>
{#if editing}
	<AssistantTextDialog
		value={editing.text ?? ''}
		songContentBefore={assistantSongContentAroundNode(song, editing.id).before}
		songContentAfter={assistantSongContentAroundNode(song, editing.id).after}
		{zoom}
		{onZoomChange}
		{notation}
		{minorChordDisplaySuffix}
		{extensionPosition}
		songKey={editing ? assistantSongKeyBeforeNode(song, editing.id) : song.metadata.key}
		singleLine={isCommentText(editing.id)}
		onCancel={() => (editing = null)}
		onSave={(value) => {
			if (editing)
				editing.text = isCommentText(editing.id) ? value.replace(/\s*\n\s*/g, ' ') : value;
			editing = null;
			changed();
		}}
	/>
{/if}
{#if labeling}
	<AssistantBlockTagDialog
		options={songLabels}
		selected={labeling.label ?? ''}
		onClose={() => (labeling = null)}
		onClear={() => {
			if (labeling) labeling.label = '';
			changed();
		}}
		onSelect={(label) => {
			if (labeling) labeling.label = label;
			labeling = null;
			changed();
		}}
	/>
{/if}
{#if keyPickerTarget}
	<CarouselChordPicker
		mode="key"
		{notation}
		songKey={song.metadata.key}
		{minorChordDisplaySuffix}
		{extensionPosition}
		onCancel={() => (keyPickerTarget = null)}
		onSelect={(value) => {
			const target = keyPickerTarget;
			keyPickerTarget = null;
			if (target === 'metadata') {
				song.metadata.key = value;
				changed('metadata:key');
			} else if (target) {
				target.value = value;
				changed(`node:${target.id}:key`);
			}
		}}
	/>
{/if}

<style>
	.assistant-song-editor {
		display: grid;
		align-content: start;
		gap: 0.75rem;
		width: 100%;
		max-width: 100%;
		min-width: 0;
	}
	.assistant-accordion {
		min-width: 0;
	}
	.assistant-accordion-header {
		display: flex;
		align-items: center;
		padding: 0.35rem 0.5rem;
		border: 1px solid var(--border);
		border-radius: 0.5rem;
		background: var(--soft);
	}
	.assistant-accordion-toggle {
		display: flex;
		align-items: center;
		gap: 0.35rem;
		width: 100%;
		padding: 0;
		border: 0;
		background: transparent;
		color: var(--ink);
		text-align: left;
		font-weight: 700;
	}
	.assistant-accordion-toggle:hover {
		background: transparent;
	}
	.assistant-accordion-toggle[aria-expanded='false'] :global(svg) {
		transform: rotate(-90deg);
	}
	.assistant-metadata,
	.assistant-body {
		min-width: 0;
		padding: 0.75rem 0.5rem 0;
	}
	.assistant-metadata {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 210px), 1fr));
		gap: 0.7rem;
	}
	.assistant-metadata-field {
		display: grid;
		gap: 0.25rem;
		min-width: 0;
	}
	.assistant-metadata-field > label {
		font-size: 0.85em;
		font-weight: 600;
	}
	.assistant-key-control {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: center;
		gap: 0.5rem;
		min-width: 0;
		flex: 1 1 12rem;
	}
	.assistant-key-control select {
		width: 100%;
		min-width: 0;
	}
	.assistant-key-control button {
		justify-self: end;
	}
	.assistant-range input,
	.assistant-node input {
		min-width: 0;
		width: 100%;
		max-width: 100%;
	}
	.assistant-range {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		min-width: 0;
	}
	.assistant-range input[type='range'] {
		flex: 1;
		min-width: 0;
	}
	.assistant-range output {
		flex: none;
		min-width: 2ch;
		text-align: right;
	}
	.assistant-range input[type='range'],
	.assistant-node input[type='range'] {
		accent-color: var(--accent);
	}
	.assistant-range output {
		font-variant-numeric: tabular-nums;
		font-weight: 700;
	}
	.assistant-comment-style {
		display: inline-flex;
		flex-wrap: wrap;
		gap: 0.3rem;
	}
	.assistant-comment-style button {
		padding: 0.3rem 0.6rem;
		border: 1px solid var(--border);
		border-radius: 0.5rem;
		background: var(--surface);
	}
	.assistant-style-icon {
		display: none;
	}
	.assistant-comment-style button.active {
		border-color: var(--accent);
		background: var(--soft);
		color: var(--accent);
		font-weight: 700;
	}
	.assistant-meta-list {
		grid-column: 1 / -1;
		display: grid;
		gap: 0.4rem;
		min-width: 0;
	}
	.assistant-meta-row {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) auto;
		gap: 0.4rem;
		min-width: 0;
	}
	.assistant-add-slot {
		position: relative;
		min-height: 2rem;
		width: 100%;
		min-width: 0;
		border-radius: 0.5rem;
	}
	.assistant-add-slot:hover,
	.assistant-add-slot.drop-target {
		background: var(--soft);
	}
	.assistant-add-slot.drop-target {
		outline: 2px dashed var(--accent);
		outline-offset: -2px;
	}
	.assistant-add-trigger {
		display: grid;
		place-items: center;
		width: 100%;
		min-height: 2rem;
		padding: 0;
		border: 0;
		background: transparent;
		color: var(--accent);
	}
	.assistant-add-trigger:hover {
		background: transparent;
	}
	.assistant-add-menu {
		position: absolute;
		z-index: 20;
		left: 0;
		top: calc(100% + 0.2rem);
		width: min(16rem, 100%);
		max-height: min(22rem, 55dvh);
		overflow-y: auto;
		padding: 0.35rem;
		border: 1px solid var(--border);
		border-radius: 0.65rem;
		background: var(--surface);
		box-shadow: 0 12px 35px #0003;
	}
	.assistant-add-menu button {
		display: block;
		width: 100%;
		padding: 0.55rem 0.7rem;
		border: 0;
		border-radius: 0.4rem;
		background: transparent;
		color: var(--ink);
		text-align: left;
		font-weight: 500;
	}
	.assistant-add-menu button:hover {
		background: var(--soft);
		color: var(--accent);
	}
	.assistant-add-menu button.assistant-duplicate-action {
		display: flex;
		align-items: center;
		gap: 0.45rem;
	}
	.assistant-menu-separator {
		height: 1px;
		margin: 0.3rem 0.4rem;
		background: var(--border);
	}
	.assistant-node {
		position: relative;
		min-width: 0;
		border: 1px solid var(--border);
		border-radius: 0.8rem;
		background: var(--surface);
		box-shadow: 0 3px 14px #0000000b;
		transition:
			box-shadow 0.15s,
			opacity 0.15s;
	}
	.assistant-node:hover {
		box-shadow: 0 8px 24px #00000018;
	}
	.assistant-node.dragging {
		opacity: 0.55;
	}
	.assistant-node.swap-target {
		outline: 2px solid var(--accent);
		outline-offset: 2px;
	}
	.assistant-swap-overlay {
		position: absolute;
		z-index: 3;
		inset: 0;
		display: grid;
		place-items: center;
		border-radius: inherit;
		background: color-mix(in srgb, var(--accent) 16%, transparent);
		color: var(--accent);
		pointer-events: none;
	}
	.assistant-swap-overlay :global(svg) {
		filter: drop-shadow(0 1px 2px var(--surface));
	}
	.assistant-node.invalid {
		border-color: var(--danger);
		box-shadow: inset 0 0 0 1px var(--danger);
	}
	.assistant-node-head {
		display: flex;
		align-items: center;
		min-height: 3.25rem;
		padding-left: 2rem;
		min-width: 0;
	}
	.assistant-node-content {
		display: flex;
		flex: 1;
		align-items: center;
		flex-wrap: wrap;
		gap: 0.5rem;
		min-width: 0;
		padding: 0.4rem 0.55rem;
	}
	.assistant-heading {
		display: flex;
		align-items: center;
		gap: 0.35rem;
		min-width: 0;
		max-width: 100%;
	}
	.assistant-type-control {
		position: static;
		min-width: 0;
		flex: 0 1 auto;
	}
	.assistant-node-title {
		display: block;
		min-width: 0;
		max-width: 100%;
		overflow-wrap: anywhere;
		font-weight: 700;
	}
	button.assistant-node-title {
		border: 0;
		padding: 0.15rem 0.2rem;
		background: transparent;
		color: var(--ink);
		text-align: left;
	}
	button.assistant-node-title:hover {
		background: var(--soft);
		color: var(--accent);
	}
	.assistant-type-menu {
		left: 2rem;
		top: 2.6rem;
		width: min(16rem, calc(100% - 2.5rem));
	}
	.assistant-label-trigger {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		flex: 0 1 auto;
		min-width: 0;
		max-width: min(15rem, 45vw);
		border: 0;
	}
	.assistant-label-trigger span {
		display: block;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.assistant-label-trigger.assistant-label-icon {
		width: 2rem;
		height: 2rem;
		padding: 0;
		background: transparent;
		color: var(--accent);
	}
	.assistant-label-trigger:hover {
		outline: 1px solid var(--accent);
	}
	.assistant-node-head input {
		flex: 1;
	}
	.assistant-node-content:has(.text-heading) {
		flex-wrap: nowrap;
	}
	.assistant-node-content:has(.bis-heading) {
		flex-wrap: nowrap;
	}
	.assistant-node-content:has(.transpose-heading) {
		flex-wrap: nowrap;
	}
	.assistant-node-head input[type='range'] {
		max-width: 9rem;
	}
	.assistant-excerpt {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		flex: 1;
		min-width: 0;
		padding: 0.2rem;
		border: 0;
		background: transparent;
		text-align: left;
		color: var(--muted);
	}
	.assistant-excerpt:hover {
		color: var(--accent);
		background: var(--soft);
	}
	.assistant-drag {
		position: absolute;
		inset: 0 auto 0 0;
		display: grid;
		place-items: center;
		width: 2rem;
		padding: 0;
		border: 0;
		border-right: 1px solid var(--border);
		border-radius: 0.8rem 0 0 0.8rem;
		background: transparent;
		cursor: grab;
		color: var(--muted);
		touch-action: none;
	}
	.assistant-drag:hover,
	.assistant-drag:focus-visible {
		background: var(--soft);
		color: var(--accent);
	}
	.assistant-drag:active {
		cursor: grabbing;
	}
	.assistant-delete {
		margin-left: auto;
	}
	.assistant-children {
		margin: 0 0.4rem 0.4rem 2.4rem;
		padding-left: 0.5rem;
		border-left: 2px solid var(--border);
		min-width: 0;
	}
	@media (max-width: 550px) {
		.assistant-type-menu {
			top: 2.2rem;
		}
		.assistant-add-slot,
		.assistant-add-trigger {
			min-height: 1.4rem;
		}
		.assistant-node-head {
			min-height: 2.5rem;
		}
		.assistant-node-content {
			gap: 0.2rem 0.35rem;
			position: relative;
			padding: 0.25rem 2.6rem 0.25rem 0.4rem;
		}
		.assistant-heading {
			width: 100%;
		}
		.assistant-heading.text-heading {
			width: auto;
			flex: none;
		}
		.assistant-heading.bis-heading {
			width: auto;
			flex: 1 1 auto;
		}
		.assistant-heading.transpose-heading {
			width: auto;
			flex: 1 1 auto;
		}
		.assistant-node-title {
			line-height: 1.2;
		}
		.assistant-delete {
			position: absolute;
			top: 0.2rem;
			right: 0.2rem;
		}
		.assistant-excerpt {
			white-space: nowrap;
			text-overflow: ellipsis;
			flex-basis: 0;
			line-height: 1.3;
		}
		.assistant-node:has(.assistant-excerpt) {
			cursor: pointer;
		}
		.assistant-comment-style button {
			width: 2rem;
			height: 2rem;
			padding: 0;
			display: grid;
			place-items: center;
		}
		.assistant-style-name {
			display: none;
		}
		.assistant-style-icon {
			display: grid;
			place-items: center;
		}
		.assistant-style-icon.italic {
			font:
				italic 800 1.2rem Georgia,
				serif;
		}
		.assistant-node-content > input:not([type='range']) {
			flex-basis: 100%;
		}
		.assistant-children {
			margin-left: 2.1rem;
			padding-left: 0.35rem;
		}
		.assistant-meta-row {
			grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) auto;
		}
	}
</style>
