<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import type { DriveStep, Driver } from 'driver.js';
	import type { Checklist } from 'driver.js/checklist';
	import type { Locale } from '#lib/client/i18n.js';
	import { registerAppBackHandler } from '#lib/client/app-back.js';
	import { registerTutorialOpener } from '#lib/client/tutorial-control.js';
	import {
		availableTutorialSections,
		legacyTutorialStorageKey,
		migrateTutorialProgress,
		parseTutorialProgress,
		tutorialIsComplete,
		tutorialStorageKey,
		type TutorialSectionId
	} from '#lib/client/tutorial-progress.js';
	import 'driver.js/dist/driver.css';
	import 'driver.js/dist/checklist.css';

	let { userId, language, isAdmin } = $props<{
		userId: string;
		language: Locale;
		isAdmin: boolean;
	}>();

	type Copy = {
		checklistTitle: string;
		checklistDescription: string;
		completeTitle: string;
		completeDescription: string;
		next: string;
		previous: string;
		finish: string;
		close: string;
		sections: Record<TutorialSectionId, { title: string; description: string }>;
		steps: Record<string, { title: string; description: string }>;
	};

	const copy: Record<Locale, Copy> = {
		es: {
			checklistTitle: 'Conoce Chordrrific',
			checklistDescription:
				'Completa estos recorridos a tu ritmo. Puedes volver desde Tutorial en el menú.',
			completeTitle: '¡Ya conoces Chordrrific!',
			completeDescription: 'Puedes abrir de nuevo cualquier recorrido desde Tutorial.',
			next: 'Siguiente',
			previous: 'Anterior',
			finish: 'Terminar',
			close: 'Cerrar',
			sections: {
				library: { title: 'Biblioteca', description: 'Aquí se muestra la lista de canciones' },
				viewer: { title: 'Visor', description: 'Consulta una canción y sus controles' },
				assistantEditor: { title: 'Editor asistido', description: 'Inserta y organiza bloques' },
				textEditor: { title: 'Editor de texto', description: 'Escribe y edita ChordPro' },
				chordPicker: { title: 'Insertar acordes', description: 'Construye un acorde paso a paso' },
				import: { title: 'Importación', description: 'Añade tus archivos ChordPro' },
				preferences: { title: 'Ajustes', description: 'Cuenta y preferencias de visualización' },
				admin: { title: 'Administración', description: 'Opciones para administradores' }
			},
			steps: {
				library: {
					title: 'Biblioteca de canciones',
					description: 'Aquí aparece tu lista completa de canciones.'
				},
				index: {
					title: 'Índice',
					description: 'Permite saltar rápidamente a una de las canciones de la lista.'
				},
				sort: { title: 'Orden', description: 'Elige cómo ordenar las canciones.' },
				new: {
					title: 'Nueva canción',
					description: 'Pulsa para crear una canción desde cero o usando una plantilla.'
				},
				search: { title: 'Búsqueda', description: 'Busca por texto para reducir la lista.' },
				filtersTrigger: {
					title: 'Filtros',
					description: 'Pulsa este botón para abrir los filtros de la lista.'
				},
				filters: {
					title: 'Filtros',
					description:
						'Pulsa una categoría o despliega sus valores. El número indica cuántas canciones coinciden.'
				},
				facetChoice: {
					title: 'Elegir un filtro',
					description:
						'Pulsa el nombre de una categoría o valor para filtrar. Una pulsación normal sustituye la selección anterior.'
				},
				facetToggle: {
					title: 'Combinar y excluir',
					description:
						'Usa el pequeño selector para alternar entre incluir (+), excluir (−) y desactivar. Ctrl o ⌘ al pulsar un valor también combina filtros.'
				},
				facetPin: {
					title: 'Fijar categorías',
					description: 'La chincheta mantiene esta categoría arriba para encontrarla antes.'
				},
				filtersClear: {
					title: 'Limpiar filtros',
					description: 'Este botón elimina la búsqueda, los filtros activos y la vista de papelera.'
				},
				filtersTrash: {
					title: 'Papelera',
					description:
						'Si está activada en preferencias, aquí se muestran las canciones eliminadas.'
				},
				directFilter: {
					title: 'Filtro directo',
					description:
						'También puedes filtrar canciones pulsando una colección, etiqueta, autor u otro dato de la tarjeta.'
				},
				cardActions: {
					title: 'Acciones',
					description: 'Puedes visualizar, editar, clasificar, compartir o eliminar esta canción.'
				},
				multiSelect: {
					title: 'Selección múltiple',
					description: 'Pulsa el círculo para seleccionar una canción.'
				},
				bulkActions: {
					title: 'Acciones múltiples',
					description: 'Esta barra permite actuar sobre las canciones seleccionadas a la vez.'
				},
				selectAll: {
					title: 'Seleccionar todo',
					description: 'Pulsa aquí para seleccionar todas las canciones visibles de la lista.'
				},
				bulkClassify: {
					title: 'Clasificar canciones seleccionadas',
					description: 'Asigna colecciones o etiquetas a la canción seleccionada.'
				},
				membershipTabs: {
					title: 'Etiquetas y colecciones',
					description: 'Estas pestañas permiten editar las etiquetas o las colecciones.'
				},
				collectionsTab: {
					title: 'Colecciones',
					description: 'Pulsa esta pestaña para editar las colecciones de la canción.'
				},
				existingCollections: {
					title: 'Colecciones existentes',
					description: 'Aquí aparecen las colecciones disponibles en tu biblioteca.'
				},
				selectedCollections: {
					title: 'Colecciones seleccionadas',
					description: 'Aquí aparecen las colecciones asignadas a la canción actual.'
				},
				collectionLists: {
					title: 'Colecciones',
					description: 'Pulsa o arrastra una colección para moverla de una lista a la otra.'
				},
				newCollection: {
					title: 'Nueva colección',
					description: 'Escribe un nombre nuevo y pulsa Intro para añadirlo.'
				},
				classificationSave: {
					title: 'Guardar',
					description: 'Pulsa para guardar los cambios de clasificación.'
				},
				globalTemplates: {
					title: 'Plantillas globales',
					description: 'Aquí aparecen las plantillas creadas por los administradores.'
				},
				userTemplates: {
					title: 'Plantillas de usuario',
					description: 'Aquí aparecen tus propias plantillas.'
				},
				newUserTemplate: {
					title: 'Añadir una plantilla',
					description: 'Puedes crear plantillas para facilitar la creación de canciones.'
				},
				emptyTemplate: {
					title: 'Plantilla vacía',
					description:
						'Siempre puedes crear una canción desde cero. Pulsa Terminar para volver a la biblioteca.'
				},
				viewer: {
					title: 'Visor',
					description: 'El visor muestra la letra y los acordes de la canción.'
				},
				viewerControls: {
					title: 'Controles del visor',
					description:
						'Ajusta la presentación, la notación y la tonalidad sin cambiar la canción guardada.'
				},
				viewerEmpty: {
					title: 'Prepara el visor',
					description: 'Crea o importa una canción; después podrás abrirla desde la biblioteca.'
				},
				editor: {
					title: 'Editor',
					description: 'Edita el contenido de la canción y guárdalo cuando esté listo.'
				},
				editorModes: {
					title: 'Dos formas de editar',
					description: 'Cambia entre el asistente y el texto ChordPro.'
				},
				editorEmpty: {
					title: 'Prepara el editor',
					description: 'Crea una canción o importa una existente para editarla.'
				},
				textMode: {
					title: 'Modo texto',
					description:
						'Aquí editas ChordPro con resaltado, autocompletado y ajuste de líneas. El modo seleccionar permite mover o borrar acordes, directivas y líneas.'
				},
				textChords: {
					title: 'Acordes frecuentes',
					description:
						'Pulsa un acorde para insertarlo en el cursor, o arrástralo hasta el punto exacto del texto.'
				},
				textTools: {
					title: 'Herramientas',
					description:
						'Las flechas mueven el cursor por carácter o palabra. Los botones de la derecha insertan anotaciones, acordes o abren el selector.'
				},
				textFrame: {
					title: 'Texto de la canción',
					description:
						'Escribe entre corchetes para colocar acordes. Selecciona texto para editarlo y usa Deshacer si necesitas recuperar un cambio.'
				},
				textPickerOpen: {
					title: 'Selector de acordes',
					description: 'Pulsa la nota musical para construir e insertar un acorde.'
				},
				pickerLevels: {
					title: 'Pasos del acorde',
					description:
						'Elige Raíz, Calidad y Extensión. El selector avanza al elegir una opción; puedes volver a un paso anterior sin perder la selección.'
				},
				pickerNotes: {
					title: 'Raíz',
					description:
						'Las notas naturales están en el centro, bemoles a la izquierda y sostenidos a la derecha. Basta una raíz para poder aceptar.'
				},
				pickerQuality: {
					title: 'Calidad',
					description: 'Elige Mayor, Menor o Especial. Al seleccionar una opción se abre Extensión.'
				},
				pickerExtension: {
					title: 'Extensión',
					description:
						'Elige una extensión o su variante. Mayor y Menor tienen interruptores para filtrar los tipos de extensión.'
				},
				pickerDouble: {
					title: 'Doble pulsación',
					description:
						'Pulsa dos veces seguidas una opción para seleccionarla y aceptar el acorde inmediatamente, sin pulsar el check.'
				},
				pickerBass: {
					title: 'Bajo opcional',
					description:
						'La barra / añade el paso Bajo: elige una nota, con bemol o sostenido si hace falta.'
				},
				pickerAccept: {
					title: 'Aceptar o cancelar',
					description:
						'El check inserta el acorde que se muestra debajo. La X cierra el selector sin insertarlo.'
				},
				assistantBody: {
					title: 'Cuerpo de la canción',
					description:
						'El asistente divide el contenido en bloques. Abre Cuerpo si está plegado para verlos.'
				},
				assistantAdd: {
					title: 'Insertar bloques',
					description:
						'Pulsa + entre dos bloques para insertar texto, estrofas, estribillos, comentarios u otros elementos permitidos.'
				},
				assistantReplace: {
					title: 'Reemplazar un bloque',
					description:
						'Abre el menú del icono del bloque para convertirlo en otro tipo permitido. El menú del texto permite además duplicarlo.'
				},
				assistantWrap: {
					title: 'Envolver texto',
					description:
						'En un bloque de texto, abre el menú del icono de documento y elige una estructura para envolver su contenido.'
				},
				assistantMove: {
					title: 'Mover e intercambiar',
					description:
						'Arrastra este tirador hasta un espacio para mover el bloque, o sobre otro bloque para intercambiarlos cuando sea válido.'
				},
				assistantDelete: {
					title: 'Eliminar',
					description:
						'La papelera elimina este bloque. Puedes deshacer el cambio con el botón Deshacer de la cabecera.'
				},
				userMenu: {
					title: 'Menú de usuario',
					description: 'Aquí encontrarás el tutorial, la importación y los ajustes.'
				},
				import: {
					title: 'Importar canciones',
					description: 'Selecciona archivos ChordPro para añadirlos a tu biblioteca.'
				},
				account: { title: 'Cuenta', description: 'Gestiona los datos y opciones de tu cuenta.' },
				theme: { title: 'Tema', description: 'Cambia entre el modo claro y oscuro.' },
				language: { title: 'Idioma', description: 'Elige el idioma de la aplicación.' },
				preferences: {
					title: 'Preferencias',
					description: 'Personaliza la presentación de canciones y acordes.'
				},
				preferencesSections: {
					title: 'Secciones',
					description: 'Navega por las distintas preferencias.'
				},
				adminTabs: {
					title: 'Administración',
					description: 'Gestiona usuarios y proveedores desde estas pestañas.'
				},
				adminRegistration: {
					title: 'Registro',
					description: 'Configura el acceso de nuevos usuarios.'
				}
			}
		},
		en: {
			checklistTitle: 'Explore Chordrrific',
			checklistDescription:
				'Complete these tours at your own pace. Reopen them from Tutorial in the menu.',
			completeTitle: 'You know Chordrrific!',
			completeDescription: 'You can reopen any tour from Tutorial.',
			next: 'Next',
			previous: 'Previous',
			finish: 'Finish',
			close: 'Close',
			sections: {
				library: { title: 'Library', description: 'Find your way around the song list' },
				viewer: { title: 'Viewer', description: 'Read a song and use its controls' },
				assistantEditor: { title: 'Assisted editor', description: 'Insert and organize blocks' },
				textEditor: { title: 'Text editor', description: 'Write and edit ChordPro' },
				chordPicker: { title: 'Insert chords', description: 'Build a chord step by step' },
				import: { title: 'Import', description: 'Add your ChordPro files' },
				preferences: { title: 'Settings', description: 'Account and display preferences' },
				admin: { title: 'Administration', description: 'Options for administrators' }
			},
			steps: {
				library: {
					title: 'Song library',
					description: 'Your complete song list appears here.'
				},
				index: { title: 'Index', description: 'Jump quickly to a song in the list.' },
				sort: { title: 'Sort', description: 'Choose how to order your songs.' },
				new: {
					title: 'New song',
					description: 'Press to create a song from scratch or a template.'
				},
				search: { title: 'Search', description: 'Search by text to narrow the list.' },
				filtersTrigger: {
					title: 'Filters',
					description: 'Press this button to open the song filters.'
				},
				filters: {
					title: 'Filters',
					description: 'Select a category or expand its values. Counts show matching songs.'
				},
				facetChoice: {
					title: 'Choose a filter',
					description:
						'Select a category or value to filter. A regular click replaces the previous selection.'
				},
				facetToggle: {
					title: 'Combine and exclude',
					description:
						'Use the small control to cycle through include (+), exclude (−), and off. Ctrl or ⌘ while choosing a value also combines filters.'
				},
				facetPin: {
					title: 'Pin categories',
					description: 'The pin keeps this category near the top.'
				},
				filtersClear: {
					title: 'Clear filters',
					description: 'Remove the search, active filters, and trash view here.'
				},
				filtersTrash: {
					title: 'Trash',
					description: 'If enabled in preferences, deleted songs appear here.'
				},
				directFilter: {
					title: 'Direct filter',
					description:
						'You can also filter songs by pressing a collection, tag, author or another detail on a card.'
				},
				cardActions: {
					title: 'Actions',
					description: 'View, edit, classify, share or delete this song here.'
				},
				multiSelect: {
					title: 'Multiple selection',
					description: 'Press the circle to select one song.'
				},
				bulkActions: {
					title: 'Bulk actions',
					description: 'This bar lets you act on selected songs together.'
				},
				selectAll: {
					title: 'Select all',
					description: 'Press here to select all visible songs in the list.'
				},
				bulkClassify: {
					title: 'Classify selected songs',
					description: 'Assign collections or tags to the selected song.'
				},
				membershipTabs: {
					title: 'Tags and collections',
					description: 'These tabs let you edit tags or collections.'
				},
				collectionsTab: {
					title: 'Collections',
					description: 'Press this tab to edit the song collections.'
				},
				existingCollections: {
					title: 'Available collections',
					description: 'Collections available in your library appear here.'
				},
				selectedCollections: {
					title: 'Selected collections',
					description: 'Collections assigned to the current song appear here.'
				},
				collectionLists: {
					title: 'Collections',
					description: 'Click or drag a collection to move it between the lists.'
				},
				newCollection: {
					title: 'New collection',
					description: 'Enter a new name and press Enter to add it.'
				},
				classificationSave: {
					title: 'Save',
					description: 'Press to save the classification changes.'
				},
				globalTemplates: {
					title: 'Global templates',
					description: 'Templates created by administrators appear here.'
				},
				userTemplates: {
					title: 'Your templates',
					description: 'Your own templates appear here.'
				},
				newUserTemplate: {
					title: 'Add a template',
					description: 'Create templates to make new songs easier to start.'
				},
				emptyTemplate: {
					title: 'Empty template',
					description: 'You can always start from scratch. Press Finish to return to the library.'
				},
				viewer: { title: 'Viewer', description: 'The viewer displays the song lyrics and chords.' },
				viewerControls: {
					title: 'Viewer controls',
					description: 'Adjust presentation, notation and key without changing the saved song.'
				},
				viewerEmpty: {
					title: 'Prepare the viewer',
					description: 'Create or import a song, then open it from the library.'
				},
				editor: { title: 'Editor', description: 'Edit the song content and save it when ready.' },
				editorModes: {
					title: 'Two ways to edit',
					description: 'Switch between the assistant and ChordPro text.'
				},
				editorEmpty: {
					title: 'Prepare the editor',
					description: 'Create a song or import one to edit it.'
				},
				textMode: {
					title: 'Text mode',
					description:
						'Edit ChordPro with syntax highlighting, completion and line wrapping. Selection mode lets you move or delete chords, directives and lines.'
				},
				textChords: {
					title: 'Common chords',
					description:
						'Click a chord to insert it at the cursor, or drag it to an exact place in the text.'
				},
				textTools: {
					title: 'Tools',
					description:
						'Arrows move the cursor by character or word. The right buttons insert annotations and chords or open the picker.'
				},
				textFrame: {
					title: 'Song text',
					description:
						'Place chords in square brackets. Select text to edit it and use Undo to recover a change.'
				},
				textPickerOpen: {
					title: 'Chord picker',
					description: 'Press the music note to build and insert a chord.'
				},
				pickerLevels: {
					title: 'Chord steps',
					description:
						'Choose Root, Quality and Extension. Choosing an option advances; you can return to an earlier step without losing selections.'
				},
				pickerNotes: {
					title: 'Root',
					description:
						'Natural notes are in the center, flats on the left and sharps on the right. You can accept as soon as a root is selected.'
				},
				pickerQuality: {
					title: 'Quality',
					description: 'Choose Major, Minor or Special. Selecting one opens Extension.'
				},
				pickerExtension: {
					title: 'Extension',
					description:
						'Choose an extension or its variant. Major and Minor have switches to filter extension categories.'
				},
				pickerDouble: {
					title: 'Double click',
					description:
						'Click an option twice to select it and accept the chord immediately, without pressing the check.'
				},
				pickerBass: {
					title: 'Optional bass',
					description:
						'The / button adds the Bass step. Choose a note, with a flat or sharp if needed.'
				},
				pickerAccept: {
					title: 'Accept or cancel',
					description:
						'The check inserts the chord displayed below. X closes the picker without inserting it.'
				},
				assistantBody: {
					title: 'Song body',
					description:
						'The assistant divides the content into blocks. Open Body if it is collapsed.'
				},
				assistantAdd: {
					title: 'Insert blocks',
					description:
						'Press + between blocks to insert text, verses, choruses, comments or other allowed elements.'
				},
				assistantReplace: {
					title: 'Replace a block',
					description:
						'Open a block icon menu to convert it to another allowed type. The text menu also allows duplication.'
				},
				assistantWrap: {
					title: 'Wrap text',
					description:
						'On a text block, open the document icon menu and choose a structure to wrap its content.'
				},
				assistantMove: {
					title: 'Move and swap',
					description:
						'Drag this grip to a gap to move the block, or onto another block to swap them when valid.'
				},
				assistantDelete: {
					title: 'Delete',
					description: 'The trash button removes this block. Use Undo in the header to restore it.'
				},
				userMenu: {
					title: 'User menu',
					description: 'Find the tutorial, import and settings here.'
				},
				import: {
					title: 'Import songs',
					description: 'Choose ChordPro files to add to your library.'
				},
				account: { title: 'Account', description: 'Manage your account details and options.' },
				theme: { title: 'Theme', description: 'Switch between light and dark mode.' },
				language: { title: 'Language', description: 'Choose the application language.' },
				preferences: {
					title: 'Preferences',
					description: 'Customize how songs and chords appear.'
				},
				preferencesSections: {
					title: 'Sections',
					description: 'Browse the different preference groups.'
				},
				adminTabs: {
					title: 'Administration',
					description: 'Manage users and providers from these tabs.'
				},
				adminRegistration: { title: 'Registration', description: 'Configure access for new users.' }
			}
		}
	};

	let checklistInstance: Checklist | null = null;
	let activeDriver: Driver | null = null;
	let running = false;
	let mounted = false;
	let unregisterOpener: (() => void) | null = null;

	function visible(selector: string): Element | null {
		const element = document.querySelector(selector);
		return element &&
			[...element.getClientRects()].some((rect) => rect.width > 0 && rect.height > 0)
			? element
			: null;
	}

	function step(selector: string, key: string): DriveStep | null {
		const element = visible(selector);
		return element ? { element, popover: copy[language as Locale].steps[key] } : null;
	}

	function deferredStep(selector: string, key: string): DriveStep {
		return {
			element: () => visible(selector)!,
			popover: copy[language as Locale].steps[key],
			waitForElement: 750,
			skipMissingElement: true
		};
	}

	function actionStep(selector: string, key: string, event = 'click'): DriveStep {
		return {
			...deferredStep(selector, key),
			disableActiveInteraction: false,
			advanceOn: event,
			advanceDelay: 150,
			popover: {
				...copy[language as Locale].steps[key],
				instruction:
					language === 'es'
						? event === 'chordrrific:collection-added'
							? 'Escribe un nombre nuevo y pulsa Intro para continuar.'
							: event === 'chordrrific:classification-saved'
								? 'Guarda los cambios para continuar.'
								: 'Pulsa el control para continuar.'
						: event === 'chordrrific:collection-added'
							? 'Enter a new name and press Enter to continue.'
							: event === 'chordrrific:classification-saved'
								? 'Save the changes to continue.'
								: 'Press the control to continue.'
			}
		};
	}

	function librarySteps(): DriveStep[] {
		let selectedSongId: string | null = null;
		let filtersCleared = false;
		let collectionAdded = false;
		let classificationSaved = false;
		let reopeningClassification = false;
		const closeMobileFilters = () => {
			if (document.querySelector('[data-tour="filters-panel"].open'))
				click('[data-tour="filters-close"]');
		};
		const openMobileFilters = () => {
			if (window.innerWidth <= 800 && !document.querySelector('[data-tour="filters-panel"].open'))
				click('[data-tour="filters-trigger"]');
		};
		const filterStep = (selector: string, key: string): DriveStep => ({
			...deferredStep(selector, key),
			onHighlightStarted: openMobileFilters
		});
		const sortStep: DriveStep = {
			...deferredStep('[data-tour="library-sort"]', 'sort'),
			onHighlightStarted: closeMobileFilters
		};
		const selectionStep = actionStep('[data-tour="song-select"]', 'multiSelect');
		selectionStep.onHighlightStarted = () => {
			click('[data-tour="song-select"][aria-pressed="true"]');
		};
		selectionStep.advanceOn = {
			event: 'click',
			when: (_element, _step, { event }) => {
				if (!event.isTrusted || !(event.target instanceof Element)) return false;
				selectedSongId = event.target.closest<HTMLElement>('.song-card')?.dataset.songId ?? null;
				return selectedSongId !== null;
			}
		};
		const classifyStep = actionStep('[data-tour="bulk-classify"]', 'bulkClassify');
		classifyStep.onHighlightStarted = () => {
			click('[data-tour="membership-close"]');
		};
		const newCollectionStep = actionStep(
			'[data-tour="new-collection-input"]',
			'newCollection',
			'chordrrific:collection-added'
		);
		newCollectionStep.advanceOn = {
			event: 'chordrrific:collection-added',
			when: () => {
				collectionAdded = true;
				return true;
			}
		};
		const saveStep = actionStep(
			'[data-tour="save-classification"]',
			'classificationSave',
			'chordrrific:classification-saved'
		);
		saveStep.advanceOn = {
			event: 'chordrrific:classification-saved',
			when: () => {
				classificationSaved = true;
				return true;
			}
		};
		const newSongStep = actionStep('[data-tour="new-song"]', 'new');
		newSongStep.onHighlightStarted = () => {
			click('[data-tour="template-close"]');
		};
		const steps: DriveStep[] = [
			{
				...deferredStep('[data-tour="library-main"]', 'library'),
				onHighlightStarted: closeMobileFilters
			}
		];
		if (window.innerWidth <= 800 && visible('[data-tour="filters-trigger"]')) {
			const triggerStep = actionStep('[data-tour="filters-trigger"]', 'filtersTrigger');
			triggerStep.onHighlightStarted = closeMobileFilters;
			steps.push(triggerStep);
		} else steps.push(deferredStep('[data-tour="filters-panel"]', 'filters'));
		steps.push(
			filterStep('[data-tour="search-field"]', 'search'),
			filterStep('[data-tour="facet-pin"]', 'facetPin'),
			filterStep('[data-tour="facet-section"] .facet-choice', 'facetChoice'),
			filterStep('[data-tour="facet-toggle"]', 'facetToggle')
		);
		if (visible('[data-tour="trash-filter"]'))
			steps.push(filterStep('[data-tour="trash-filter"]', 'filtersTrash'));
		const clearStep = visible('[data-tour="clear-filters"]:not(:disabled)')
			? actionStep('[data-tour="clear-filters"]', 'filtersClear')
			: deferredStep('[data-tour="clear-filters"]', 'filtersClear');
		clearStep.onHighlightStarted = openMobileFilters;
		if (clearStep.advanceOn) {
			clearStep.advanceOn = {
				event: 'click',
				when: () => {
					filtersCleared = true;
					return true;
				}
			};
		}
		steps.push(clearStep);
		if (visible('[data-tour="library-main"]')?.getAttribute('data-tour-has-songs') === 'true') {
			steps.push(
				{
					...deferredStep('[data-tour="card-filter"]', 'directFilter'),
					onHighlightStarted: closeMobileFilters
				},
				sortStep,
				deferredStep('[data-tour="library-index"]', 'index'),
				deferredStep('[data-tour="card-actions"]', 'cardActions'),
				selectionStep,
				deferredStep('[data-tour="bulk-toolbar"]', 'bulkActions'),
				deferredStep('[data-tour="select-all"]', 'selectAll'),
				classifyStep,
				deferredStep('[data-tour="membership-tabs"]', 'membershipTabs'),
				actionStep('[data-tour="collections-tab"]', 'collectionsTab'),
				deferredStep('[data-tour="existing-collections"]', 'existingCollections'),
				deferredStep('[data-tour="selected-collections"]', 'selectedCollections'),
				deferredStep('[data-tour="collection-lists"]', 'collectionLists'),
				newCollectionStep,
				saveStep
			);
		} else {
			steps.push(sortStep, deferredStep('[data-tour="library-index"]', 'index'));
		}
		steps.push(
			newSongStep,
			deferredStep('[data-tour="global-templates"]', 'globalTemplates'),
			deferredStep('[data-tour="user-templates"]', 'userTemplates'),
			deferredStep('[data-tour="new-user-template"]', 'newUserTemplate'),
			deferredStep('[data-tour="empty-template"]', 'emptyTemplate')
		);
		const reopenClassification = async () => {
			const cards = [...document.querySelectorAll<HTMLElement>('.song-card')];
			const card = cards.find((item) => item.dataset.songId === selectedSongId) ?? cards[0];
			if (!card) return;
			const select = card.querySelector<HTMLElement>('[data-tour="song-select"]');
			if (select?.getAttribute('aria-pressed') !== 'true') select?.click();
			card.querySelector<HTMLElement>('[data-tour="card-classify"]')?.click();
			await settle();
			click('[data-tour="collections-tab"]');
			await settle();
		};
		for (const [index, step] of steps.entries()) {
			step.popover = {
				...step.popover,
				onPrevClick: (_element, _step, { driver }) => {
					const previous = steps[index - 1];
					if (window.innerWidth <= 800) {
						if (index - 1 > 1 && index - 1 <= steps.indexOf(clearStep)) openMobileFilters();
						else closeMobileFilters();
					}
					if (previous === classifyStep) click('[data-tour="membership-close"]');
					if (previous === newSongStep) click('[data-tour="template-close"]');
					if (filtersCleared) {
						clearStep.advanceOn = false;
						if (clearStep.popover) clearStep.popover.instruction = undefined;
					}
					if (collectionAdded) {
						newCollectionStep.advanceOn = false;
						if (newCollectionStep.popover) newCollectionStep.popover.instruction = undefined;
					}
					if (classificationSaved) {
						saveStep.advanceOn = false;
						if (saveStep.popover) saveStep.popover.instruction = undefined;
					}
					if (step === newSongStep && classificationSaved && index > 0) {
						if (reopeningClassification) return;
						reopeningClassification = true;
						void reopenClassification().finally(() => {
							reopeningClassification = false;
							if (driver.isActive()) driver.movePrevious();
						});
						return;
					}
					driver.movePrevious();
				}
			};
		}
		return steps;
	}

	async function settle(): Promise<void> {
		await tick();
		await new Promise<void>((done) => requestAnimationFrame(() => done()));
	}

	async function waitForLibraryCatalog(): Promise<void> {
		if (document.querySelector('[data-tour="library-main"][data-tour-ready="true"]')) return;
		await new Promise<void>((done) => {
			const finish = () => {
				observer.disconnect();
				clearTimeout(timeout);
				done();
			};
			const ready = () =>
				document.querySelector('[data-tour="library-main"][data-tour-ready="true"]');
			const observer = new MutationObserver(() => {
				if (ready()) finish();
			});
			const timeout = setTimeout(finish, 10000);
			observer.observe(document.body, {
				childList: true,
				subtree: true,
				attributes: true,
				attributeFilter: ['data-tour-ready']
			});
			if (ready()) finish();
		});
	}

	async function navigate(path: '/app' | '/app/settings' | '/app/admin'): Promise<void> {
		const target = resolve(path);
		if (window.location.pathname !== target) await goto(target);
		await settle();
	}

	function click(selector: string): boolean {
		const button = visible(selector);
		if (!(button instanceof HTMLElement)) return false;
		button.click();
		return true;
	}

	function sectionRoute(id: TutorialSectionId): '/app' | '/app/settings' | '/app/admin' {
		switch (id) {
			case 'preferences':
				return '/app/settings';
			case 'admin':
				return '/app/admin';
			default:
				return '/app';
		}
	}

	async function startSection(id: TutorialSectionId): Promise<void> {
		if (running || !checklistInstance) return;
		running = true;
		checklistInstance.hide();
		let openedDialog = false;
		let openedMenu = false;
		let openedPicker = false;
		let previousEditorMode: 'assistant' | 'text' | null = null;
		const restoreOpenedUi = () => {
			if (id === 'library') {
				click('[data-tour="template-close"]');
				click('[data-tour="membership-close"]');
				click('[data-tour="selection-cancel"]');
				if (document.querySelector('[data-tour="filters-panel"].open'))
					click('[data-tour="filters-close"]');
			}
			if (openedPicker) click('[data-tour="chord-cancel"]');
			if (!openedDialog && previousEditorMode && visible('[data-tour="song-editor"]')) {
				const textSelected =
					visible('[data-tour="text-tab"]')?.getAttribute('aria-selected') === 'true';
				if ((previousEditorMode === 'text') !== textSelected)
					click(
						previousEditorMode === 'text'
							? '[data-tour="text-tab"]'
							: '[data-tour="editor-modes"] button:first-child'
					);
			}
			if (openedDialog) click('[data-tour="song-close"]');
			if (
				openedMenu &&
				visible('[data-tour="user-menu-trigger"]')?.getAttribute('aria-expanded') === 'true'
			)
				click('[data-tour="user-menu-trigger"]');
		};
		try {
			await navigate(sectionRoute(id));
			if (!mounted) return;
			if (id === 'library') {
				await waitForLibraryCatalog();
				if (!mounted) return;
			}
			if (id === 'library' && visible('[data-tour="selection-cancel"]')) {
				click('[data-tour="selection-cancel"]');
				await settle();
			}
			if (id === 'import') {
				const trigger = visible('[data-tour="user-menu-trigger"]');
				if (trigger?.getAttribute('aria-expanded') !== 'true') {
					openedMenu = click('[data-tour="user-menu-trigger"]');
					await settle();
				}
			}
			if (
				(id === 'viewer' ||
					id === 'assistantEditor' ||
					id === 'textEditor' ||
					id === 'chordPicker') &&
				!visible('[data-tour="song-dialog"]')
			) {
				openedDialog = click(
					id === 'viewer' ? '.song-card-title-button' : '[data-tour="card-edit"]'
				);
				if (openedDialog) await settle();
			}
			if (!openedDialog && visible('[data-tour="song-editor"]'))
				previousEditorMode =
					visible('[data-tour="text-tab"]')?.getAttribute('aria-selected') === 'true'
						? 'text'
						: 'assistant';
			if ((id === 'textEditor' || id === 'chordPicker') && visible('[data-tour="song-editor"]')) {
				if (visible('[data-tour="text-tab"]')?.getAttribute('aria-selected') !== 'true') {
					click('[data-tour="text-tab"]');
					await settle();
				}
			}
			if (id === 'assistantEditor' && visible('[data-tour="song-editor"]')) {
				if (visible('[data-tour="text-tab"]')?.getAttribute('aria-selected') === 'true') {
					click('[data-tour="editor-modes"] button:first-child');
					await settle();
				}
				const bodyToggle = visible('[data-tour="assistant-body-toggle"]');
				if (bodyToggle?.getAttribute('aria-expanded') === 'false') {
					click('[data-tour="assistant-body-toggle"]');
					await settle();
				}
			}
			if (id === 'chordPicker' && visible('[data-tour="open-chord-picker"]')) {
				openedPicker = click('[data-tour="open-chord-picker"]');
				await settle();
			}

			const definitions: Record<TutorialSectionId, Array<[string, string]>> = {
				library: [],
				viewer: visible('[data-tour="song-dialog"]')
					? visible('.song-viewer')
						? [
								['.song-viewer', 'viewer'],
								['.viewer-controls', 'viewerControls']
							]
						: [['[data-tour="song-dialog"]', 'viewerEmpty']]
					: [['[data-tour="new-song"]', 'viewerEmpty']],
				assistantEditor: visible('[data-tour="assistant-body"]')
					? [
							['[data-tour="editor-modes"]', 'editorModes'],
							['[data-tour="assistant-body"]', 'assistantBody'],
							['[data-tour="assistant-add"]', 'assistantAdd'],
							[
								visible('[data-tour="assistant-replace"]')
									? '[data-tour="assistant-replace"]'
									: '[data-tour="assistant-body"]',
								'assistantReplace'
							],
							[
								visible('[data-tour="assistant-wrap"]')
									? '[data-tour="assistant-wrap"]'
									: '[data-tour="assistant-body"]',
								'assistantWrap'
							],
							[
								visible('[data-tour="assistant-drag"]')
									? '[data-tour="assistant-drag"]'
									: '[data-tour="assistant-body"]',
								'assistantMove'
							],
							[
								visible('[data-tour="assistant-delete"]')
									? '[data-tour="assistant-delete"]'
									: '[data-tour="assistant-body"]',
								'assistantDelete'
							]
						]
					: [
							[
								visible('[data-tour="song-dialog"]')
									? '[data-tour="song-dialog"]'
									: '[data-tour="new-song"]',
								'editorEmpty'
							]
						],
				textEditor: visible('[data-tour="text-frame"]')
					? [
							['[data-tour="editor-modes"]', 'textMode'],
							['[data-tour="dynamic-chords"]', 'textChords'],
							['[data-tour="text-tools"]', 'textTools'],
							['[data-tour="text-frame"]', 'textFrame'],
							['[data-tour="open-chord-picker"]', 'textPickerOpen']
						]
					: [['[data-tour="song-dialog"]', 'editorEmpty']],
				chordPicker: visible('[data-tour="chord-picker"]')
					? [
							['[data-tour="chord-shell"]', 'pickerLevels'],
							['[data-tour="chord-options"]', 'pickerNotes'],
							['[data-tour="chord-levels"] button:nth-child(2)', 'pickerQuality'],
							['[data-tour="chord-levels"] button:nth-child(3)', 'pickerExtension'],
							['[data-tour="chord-options"]', 'pickerDouble'],
							['[data-tour="chord-bass"]', 'pickerBass'],
							['[data-tour="chord-accept"]', 'pickerAccept']
						]
					: [['[data-tour="song-dialog"]', 'editorEmpty']],
				import: [
					['[data-tour="user-menu-trigger"]', 'userMenu'],
					['[data-tour="import-entry"]', 'import']
				],
				preferences: [
					['[data-tour="account-settings"]', 'account'],
					['[data-tour="theme-button"]', 'theme'],
					['[data-tour="language-button"]', 'language'],
					['[data-tour="preferences-card"]', 'preferences'],
					['[data-tour="preferences-sections"]', 'preferencesSections']
				],
				admin: [
					['[data-tour="admin-tabs"]', 'adminTabs'],
					['[data-tour="admin-registration"]', 'adminRegistration']
				]
			};
			const steps =
				id === 'library'
					? librarySteps()
					: definitions[id]
							.map(([selector, key]) => {
								const tourStep = step(selector, key);
								if (!tourStep || id !== 'chordPicker' || key !== 'pickerNotes') return tourStep;
								return {
									...tourStep,
									disableActiveInteraction: false,
									onHighlightStarted: () => {
										click('[data-tour="chord-levels"] button:first-child');
									},
									advanceOn: {
										event: 'click',
										when: (_element: Element, _step: DriveStep, { event }: { event: Event }) =>
											event.target instanceof Element &&
											event.target.closest('[data-tour="chord-notes"] button') !== null
									},
									popover: {
										...tourStep.popover,
										instruction:
											language === 'es'
												? 'Pulsa una raíz para continuar.'
												: 'Choose a root to continue.'
									}
								};
							})
							.filter((item): item is DriveStep => item !== null);
			const sectionWasShown =
				(id !== 'viewer' || visible('.song-viewer') !== null) &&
				(id !== 'assistantEditor' || visible('[data-tour="assistant-body"]') !== null) &&
				(id !== 'textEditor' || visible('[data-tour="text-frame"]') !== null) &&
				(id !== 'chordPicker' || visible('[data-tour="chord-picker"]') !== null);
			if (steps.length === 0) {
				restoreOpenedUi();
				running = false;
				checklistInstance.show();
				checklistInstance.open();
				return;
			}
			const { driver } = await import('driver.js');
			if (!mounted) return;
			const labels = copy[language as Locale];
			const tour = driver({
				steps,
				showProgress: true,
				disableActiveInteraction: true,
				overlayClickBehavior: 'none',
				popoverClass: 'chordrrific-tour',
				nextBtnText: labels.next,
				prevBtnText: labels.previous,
				doneBtnText: labels.finish,
				closeBtnLabel: labels.close,
				onDestroyed: (_element, _step, options) => {
					if (activeDriver === tour) activeDriver = null;
					restoreOpenedUi();
					running = false;
					if (!mounted || !checklistInstance) return;
					if (options.reason === 'done') {
						if (sectionWasShown) checklistInstance.complete(id);
						if (!tutorialIsComplete(checklistInstance.getProgress().completed, isAdmin)) {
							checklistInstance.show();
							checklistInstance.open();
						}
					}
				}
			});
			activeDriver = tour;
			tour.drive();
		} catch {
			restoreOpenedUi();
			running = false;
			if (mounted && checklistInstance) {
				checklistInstance.show();
				checklistInstance.open();
			}
		}
	}

	onMount(() => {
		mounted = true;
		const unregisterBack = registerAppBackHandler(() => {
			if (activeDriver) {
				activeDriver.destroy();
				return true;
			}
			if (checklistInstance?.isVisible()) {
				checklistInstance.hide();
				return true;
			}
			return false;
		}, 110);
		void (async () => {
			const { checklist } = await import('driver.js/checklist');
			if (!mounted) return;
			let completed: TutorialSectionId[] = [];
			try {
				const current = localStorage.getItem(tutorialStorageKey(userId));
				completed =
					current === null
						? migrateTutorialProgress(localStorage.getItem(legacyTutorialStorageKey(userId)))
						: parseTutorialProgress(current);
			} catch {
				/* Storage can be disabled. */
			}
			checklistInstance = checklist({
				id: `chordrrific-onboarding-${userId}`,
				className: 'chordrrific-checklist',
				launcher: false,
				title: copy[language as Locale].checklistTitle,
				description: copy[language as Locale].checklistDescription,
				completeTitle: copy[language as Locale].completeTitle,
				completeDescription: copy[language as Locale].completeDescription,
				completed,
				items: availableTutorialSections(isAdmin).map((id) => ({
					id,
					...copy[language as Locale].sections[id],
					completeWhen: () => false,
					action: () => {
						void startSection(id);
					}
				})),
				onProgress: (progress) => {
					try {
						localStorage.setItem(tutorialStorageKey(userId), JSON.stringify(progress.completed));
					} catch {
						/* Storage can be disabled. */
					}
				},
				onEvent: (event) => {
					if (event.type === 'closed' && !running)
						queueMicrotask(() => {
							if (!running) checklistInstance?.hide();
						});
				}
			});
			unregisterOpener = registerTutorialOpener(() => {
				if (!checklistInstance || running) return;
				checklistInstance.show();
				checklistInstance.open();
			});
			if (!tutorialIsComplete(completed, isAdmin)) {
				checklistInstance.show();
				checklistInstance.open();
			}
		})();
		return () => {
			mounted = false;
			unregisterBack();
			unregisterOpener?.();
			activeDriver?.destroy();
			checklistInstance?.hide();
		};
	});
</script>

<style>
	:global(.chordrrific-tour.driver-popover),
	:global(.chordrrific-checklist) {
		font-family: inherit;
		--tutorial-panel: #fff1dc;
		--tutorial-header: #ffe4bb;
		--tutorial-control: #fffaf2;
		--tutorial-hover: #f9ddb5;
		--tutorial-border: #cf9660;
		--tutorial-ink: #3d2515;
		--tutorial-muted: #705039;
		--tutorial-accent: #9f3f0b;
		--tutorial-accent-hover: #7f3006;
		--tutorial-accent-ink: #fffaf2;
		--driver-instruction-background: #f8d8a8;
		--driver-instruction-color: #3d2515;
		--driver-instruction-done-background: #f6d2a0;
		--driver-instruction-done-color: var(--tutorial-accent);
		--driver-instruction-indicator-color: var(--tutorial-accent);
		--driver-instruction-next-color: var(--tutorial-muted);
	}
	:global(html[data-theme='dark'] .chordrrific-tour.driver-popover),
	:global(html[data-theme='dark'] .chordrrific-checklist) {
		--tutorial-panel: #392519;
		--tutorial-header: #51311e;
		--tutorial-control: #4b3020;
		--tutorial-hover: #674027;
		--tutorial-border: #a86536;
		--tutorial-ink: #fff1de;
		--tutorial-muted: #edc4a0;
		--tutorial-accent: #ffb36b;
		--tutorial-accent-hover: #ffd098;
		--tutorial-accent-ink: #301908;
		--driver-instruction-background: #634024;
		--driver-instruction-color: #fff1de;
		--driver-instruction-done-background: #5a3921;
	}
	:global(.chordrrific-tour.driver-popover) {
		background: var(--tutorial-panel);
		color: var(--tutorial-ink);
		border: 1px solid var(--tutorial-border);
		border-radius: 0.8rem;
	}
	:global(.chordrrific-tour .driver-popover-close-btn),
	:global(.chordrrific-checklist .driver-checklist-close-btn) {
		color: var(--tutorial-muted);
	}
	:global(.chordrrific-tour .driver-popover-close-btn:hover),
	:global(.chordrrific-tour .driver-popover-close-btn:focus-visible),
	:global(.chordrrific-checklist .driver-checklist-close-btn:hover),
	:global(.chordrrific-checklist .driver-checklist-close-btn:focus-visible) {
		color: var(--tutorial-ink);
	}
	:global(.chordrrific-tour .driver-popover-progress-text),
	:global(.chordrrific-checklist .driver-checklist-progress-text),
	:global(.chordrrific-checklist .driver-checklist-item-description),
	:global(.chordrrific-checklist .driver-checklist-item-done .driver-checklist-item-title) {
		color: var(--tutorial-muted);
	}
	:global(.chordrrific-tour .driver-popover-footer-btn) {
		background: var(--tutorial-control);
		border-color: var(--tutorial-border);
		color: var(--tutorial-ink);
	}
	:global(.chordrrific-tour .driver-popover-footer-btn:hover),
	:global(.chordrrific-tour .driver-popover-footer-btn:focus-visible) {
		background: var(--tutorial-hover);
	}
	:global(.chordrrific-tour.driver-popover .driver-popover-next-btn),
	:global(
		.chordrrific-tour.driver-popover-instruction-done
			.driver-popover-footer
			.driver-popover-next-btn
	) {
		background: var(--tutorial-accent);
		border-color: var(--tutorial-accent);
		color: var(--tutorial-accent-ink);
	}
	:global(.chordrrific-tour .driver-popover-next-btn:hover),
	:global(.chordrrific-tour .driver-popover-next-btn:focus-visible) {
		background: var(--tutorial-accent-hover);
	}
	:global(
		.chordrrific-tour.driver-popover
			.driver-popover-footer
			.driver-popover-btn-disabled[aria-disabled]
	) {
		background: var(--tutorial-control);
		border-color: var(--tutorial-border);
		color: var(--tutorial-muted);
	}
	:global(.chordrrific-checklist) {
		color: var(--tutorial-ink);
		--driver-checklist-color: #a84912;
	}
	:global(.chordrrific-checklist .driver-checklist-panel) {
		background: var(--tutorial-panel);
		border-color: var(--tutorial-border);
	}
	:global(.chordrrific-checklist .driver-checklist-header) {
		background: var(--tutorial-header);
		border-bottom: 1px solid var(--tutorial-border);
	}
	:global(.chordrrific-checklist .driver-checklist-progress-bar) {
		background: var(--tutorial-control);
	}
	:global(.chordrrific-checklist .driver-checklist-check) {
		border-color: var(--tutorial-border);
	}
	:global(.chordrrific-checklist .driver-checklist-item-done .driver-checklist-check) {
		border-color: var(--driver-checklist-color);
	}
	:global(.chordrrific-checklist .driver-checklist-item:has(.driver-checklist-item-trigger:hover)),
	:global(
		.chordrrific-checklist .driver-checklist-item:has(.driver-checklist-item-trigger:focus-visible)
	) {
		background: var(--tutorial-hover);
	}
</style>
