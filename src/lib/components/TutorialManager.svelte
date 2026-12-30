<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import type { DriveStep, Driver } from 'driver.js';
	import type { Checklist } from 'driver.js/checklist';
	import type { Locale } from '#lib/client/i18n.js';
	import { registerAppBackHandler } from '#lib/client/app-back.js';
	import { requestTutorialEditorMode } from '#lib/client/editor-mode-preference.js';
	import { registerTutorialOpener } from '#lib/client/tutorial-control.js';
	import {
		availableTutorialSections,
		legacyTutorialStorageKey,
		previousTutorialStorageKey,
		migrateTutorialProgress,
		migratePreviousTutorialProgress,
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
			checklistTitle: '¡Bienvenido a Chordrrific!',
			checklistDescription:
				'Completa estos recorridos para conocer cómo funciona. Puedes volver a ellos en cualquier momento mediante la opción "Tutorial" del menú.',
			completeTitle: '¡Ya conoces Chordrrific!',
			completeDescription:
				'Recuerda que podrás volver aquí en cualquier momento mediante la opción "Tutorial" del menú.',
			next: 'Siguiente',
			previous: 'Anterior',
			finish: 'Terminar',
			close: 'Cerrar',
			sections: {
				library: {
					title: 'Biblioteca de canciones',
					description: 'Aprende a filtrar y organizar tus canciones'
				},
				viewer: {
					title: 'Visualización de canciones',
					description: 'Descubre las opciones del visor'
				},
				presentation: {
					title: 'Modo presentación y control',
					description: 'Aprende a presentar y controlar una canción desde otro dispositivo'
				},
				collections: {
					title: 'Colecciones',
					description: 'Ordena canciones y fija opciones para una colección'
				},
				editing: {
					title: 'Edición de canciones',
					description: 'Edita metadatos, bloques de texto y acordes'
				},
				menus: {
					title: 'Menús y ajustes',
					description: 'Importa canciones y configura tus preferencias'
				},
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
				sort: {
					title: 'Orden',
					description: 'Pulsa para ordenar de forma ascendente o descendente por cualquier campo.'
				},
				new: {
					title: 'Nueva canción',
					description: 'Pulsa para crear una canción desde cero o usando una plantilla.'
				},
				search: {
					title: 'Búsqueda',
					description: 'Filtra por texto en cualquier parte de las canciones.'
				},
				filtersTrigger: {
					title: 'Filtros',
					description: 'Pulsa este botón para abrir el panel de filtros.'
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
					description: 'Elimina todos los filtros activos.'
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
					description: 'Pulsa el círculo para seleccionar una o varias canciones.'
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
					title: 'Clasificar canciones',
					description: 'Asigna colecciones o etiquetas a las canciones seleccionadas.'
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
					description: 'Pulsa para guardar los cambios realizados.'
				},
				globalTemplates: {
					title: 'Plantillas globales',
					description:
						'Aquí aparecen las plantillas creadas por los administradores para todos los usuarios.'
				},
				userTemplates: {
					title: 'Plantillas de usuario',
					description: 'Aquí aparecen tus propias plantillas.'
				},
				newUserTemplate: {
					title: 'Añadir una plantilla',
					description: 'Puedes añadir plantillas para facilitar la creación de canciones.'
				},
				emptyTemplate: {
					title: 'Plantilla vacía',
					description:
						'Siempre puedes crear una canción desde cero. Pulsa Terminar para volver a la biblioteca.'
				},
				viewer: {
					title: 'Visualización de canciones',
					description: 'El visor muestra la letra y los acordes de la canción.'
				},
				viewerControls: {
					title: 'Controles del visor',
					description:
						'Ajusta la presentación, la notación y la tonalidad sin modificar las canciones guardadas.'
				},
				viewerIndex: {
					title: 'Índice de canciones',
					description: 'Pulsa el número de canción para abrir el índice y saltar a otra canción.'
				},
				viewerNavigation: {
					title: 'Cambiar de canción',
					description: 'Usa las flechas de la cabecera o las teclas ← y → para pasar de canción.'
				},
				viewerZoom: {
					title: 'Zoom',
					description: 'Abre para aumentar o reducir el tamaño del texto.'
				},
				viewerOptions: {
					title: 'Opciones de acordes',
					description: 'Permite mostrar diagramas con los acordes de la canción.'
				},
				viewerPin: {
					title: 'Chinchetas de la canción',
					description:
						'Pulsa una chincheta para sobreescribir alguna preferencia para la canción actual.'
				},
				viewerEmpty: {
					title: 'Prepara el visor',
					description: 'Crea o importa una canción; después podrás abrirla desde la biblioteca.'
				},
				presentationViewer: { title: 'Visor', description: 'Modo presentación y control' },
				presentationStart: {
					title: 'Iniciar presentación',
					description:
						'«Abrir presentación» inicia una sesión de presentación en otra pestaña. Si ya hay una sesión, aquí aparece «Controlar presentación».'
				},
				presentationDisplay: {
					title: 'Presentación',
					description:
						'En la pantalla de presentación puedes cambiar a «Pantalla completa», ajustar el tamaño del texto y alternar entre modo claro/oscuro.'
				},
				presentationController: {
					title: 'Controlador',
					description:
						'En otro dispositivo, desde la misma cuenta, abre una canción y pulsa «Controlar presentación» para cambiar la canción, los ajustes o el desplazamiento.'
				},
				presentationHandoff: {
					title: 'Cambiar controlador',
					description:
						'Si pulsas «Controlar presentación» desde un nuevo dispositivo, este tomará el control sustituyendo al anterior.'
				},
				presentationEnd: {
					title: 'Terminar presentación',
					description:
						'Pulsa «Terminar presentación» desde el controlador activo para finalizar la sesión de presentación.'
				},
				presentationState: {
					title: 'Estado',
					description:
						'El indicador junto a «Controlar presentación» indica si la presentación está desconectada, tiene un cambio pendiente o está actualizada.'
				},
				presentationAdvance: {
					title: 'Avanzar',
					description:
						'«Avanzar presentación» permite desplazar la misma hacia abajo. También puedes usar la rueda o deslizar cuando el visor ya está al final de la canción.'
				},
				presentationStop: {
					title: 'Dejar de controlar',
					description:
						'Puedes desactivar «Controlar presentación» temporalmente y volverlo a activar, la presentación conservará su último estado mientras tanto.'
				},
				presentationEmpty: {
					title: 'Sin canciones',
					description:
						'Crea o importa primero una canción para abrir el visor e iniciar una presentación.'
				},
				collectionEmpty: {
					title: 'Añade canciones a una colección',
					description:
						'Ya tienes una colección. Asígnale canciones para usar su filtro, ordenarlas y fijar opciones para la colección desde el visor.'
				},
				collectionFilter: {
					title: 'Manejar colecciones',
					description:
						'Para manejar una colección existente, primero debemos filtrar por ella (sin añadir más filtros).'
				},
				collectionHeading: {
					title: 'Filtro de colección',
					description:
						'Una única colección seleccionada actúa como filtro especial (también ocurre con una etiqueta).'
				},
				collectionSort: {
					title: 'Orden de colección',
					description: 'Las colecciones pueden tener su propio orden (las etiquetas no).'
				},
				collectionSortMenu: {
					title: 'Opciones de orden',
					description: 'Abre el menú para ver el orden propio de la colección.'
				},
				collectionDrag: {
					title: 'Ordenar las tarjetas',
					description:
						'Con dos o más canciones, arrastra las tarjetas desde aquí para cambiar su posición en la colección. También puedes usar las teclas ↑ y ↓ cuando el tirador tiene el foco.'
				},
				collectionOpen: {
					title: 'Abrir una canción de la colección',
					description: 'Abre una canción sin quitar el filtro de colección.'
				},
				collectionPinContext: {
					title: 'Contexto',
					description:
						'Elige «Canción» para fijar opciones para ella en general, o el nombre de la colección para fijarlas solo dentro de esa colección. Por ejemplo, puede estar en Do por defecto y en Re dentro de la colección (esto también funciona con etiquetas).'
				},
				collectionControls: {
					title: 'Controles con chinchetas',
					description: 'Abre las opciones de acordes para ver sus chinchetas.'
				},
				collectionPins: {
					title: 'Chinchetas',
					description:
						'Con la colección seleccionada en «Contexto», pulsa una chincheta para guardar esa opción para la colección.'
				},
				editor: {
					title: 'Editor',
					description: 'Edita el contenido de la canción y guárdalo cuando esté listo.'
				},
				editorModes: {
					title: 'Modo asistente',
					description: 'Facilita editar las canciones sin conocer a fondo la sintaxis de ChordPro.'
				},
				assistantMetadata: {
					title: 'Metadatos',
					description: 'Aquí puedes editar el título y los demás datos de la canción.'
				},
				editorEmpty: {
					title: 'Prepara el editor',
					description: 'Crea una canción o importa una existente para editarla.'
				},
				textMode: {
					title: 'Modo texto',
					description: 'Aquí editas ChordPro con resaltado, autocompletado y ajuste de líneas.'
				},
				textSelection: {
					title: 'Modo selección',
					description:
						'Este botón permite seleccionar, mover o borrar acordes, directivas y líneas.'
				},
				textChords: {
					title: 'Acordes frecuentes',
					description:
						'Pulsa un acorde para insertarlo en la posición del cursor, o arrástralo hasta donde quieras.'
				},
				textTools: {
					title: 'Herramientas',
					description:
						'Las flechas mueven el cursor por carácter o palabra. Los botones de la derecha permiten insertar comentarios en la línea de acordes ([*]) y acordes ([]).'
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
					title: 'Partes del acorde',
					description:
						'Un acorde se compone de raíz (obligatoria), calidad y extensión (ambas opcionales).'
				},
				pickerNotes: {
					title: 'Raíz',
					description:
						'Las notas naturales están en el centro, bemoles a la izquierda y sostenidos a la derecha.'
				},
				pickerQuality: {
					title: 'Calidad',
					description: 'Elige Mayor, Menor o Especial (otra calidad de acorde).'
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
					description: 'Pulsa / para añadir el paso Bajo.'
				},
				pickerBassNote: {
					title: 'Nota del bajo',
					description: 'Elige una nota para el bajo, con bemol o sostenido si hace falta.'
				},
				pickerAccept: {
					title: 'Aceptar o cancelar',
					description:
						'El check inserta el acorde que se muestra debajo. La X cierra el selector sin insertarlo.'
				},
				assistantBody: {
					title: 'Cuerpo de la canción',
					description:
						'El asistente divide el contenido de la canción en bloques, que pueden contener otros a su vez.'
				},
				assistantAdd: {
					title: 'Insertar bloques',
					description:
						'Pulsa + entre dos bloques para insertar texto, versos, estribillos, comentarios u otros elementos permitidos.'
				},
				assistantReplace: {
					title: 'Menú de bloque',
					description:
						'Abre el menú pulsando sobre el nombre del bloque para cambiar su tipo o duplicarlo.'
				},
				assistantWrap: {
					title: 'Menú de texto',
					description:
						'Abre el menú pulsando sobre el icono para envolverlo dentro de otro bloque o duplicarlo.'
				},
				assistantMove: {
					title: 'Mover e intercambiar',
					description:
						'Arrastra este tirador hasta un espacio para mover el bloque, o sobre otro bloque para intercambiarlos de posición si es posible.'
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
					description:
						'Importa archivos ChordPro. Según los proveedores instalados, también podrás importar otros tipos de archivo.'
				},
				settingsEntry: {
					title: 'Ajustes',
					description: 'Esta opción abre Ajustes, donde encontrarás Cuenta y Preferencias.'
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
				prefProfile: { title: 'Perfil', description: 'Configura la zona horaria de tu perfil.' },
				prefVisualization: {
					title: 'Visualización',
					description: 'Elige cómo se muestran canciones y acordes.'
				},
				prefStyles: {
					title: 'Estilos',
					description: 'Personaliza el aspecto de los elementos del visor.'
				},
				prefTransfer: {
					title: 'Importación y exportación',
					description: 'Configura las opciones de transferencia de canciones.'
				},
				prefAdvanced: {
					title: 'Avanzado',
					description: 'Consulta las opciones avanzadas de la biblioteca.'
				},
				backToLibrary: {
					title: 'Volver a la biblioteca',
					description:
						'Pulsa la imagen del logo para volver a la biblioteca y terminar este recorrido.'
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
			checklistTitle: 'Welcome to Chordrrific!',
			checklistDescription:
				'Complete these tours to learn how it works. You can return to them at any time using the "Tutorial" option in the menu.',
			completeTitle: 'You know Chordrrific!',
			completeDescription:
				'Remember that you can return here at any time using the "Tutorial" option in the menu.',
			next: 'Next',
			previous: 'Previous',
			finish: 'Finish',
			close: 'Close',
			sections: {
				library: {
					title: 'Song library',
					description: 'Learn to filter and organize your songs'
				},
				viewer: { title: 'Viewing songs', description: 'Discover the viewer options' },
				presentation: {
					title: 'Presentation mode and control',
					description: 'Learn to present and control a song from another device'
				},
				collections: {
					title: 'Collections',
					description: 'Order songs and pin options for a collection'
				},
				editing: { title: 'Editing songs', description: 'Edit metadata, text blocks and chords' },
				menus: {
					title: 'Menus and settings',
					description: 'Import songs and set your preferences'
				},
				admin: { title: 'Administration', description: 'Options for administrators' }
			},
			steps: {
				library: {
					title: 'Song library',
					description: 'Your complete song list appears here.'
				},
				index: { title: 'Index', description: 'Jump quickly to a song in the list.' },
				sort: {
					title: 'Sort',
					description: 'Press to sort any field in ascending or descending order.'
				},
				new: {
					title: 'New song',
					description: 'Press to create a song from scratch or a template.'
				},
				search: { title: 'Search', description: 'Filter by text anywhere in your songs.' },
				filtersTrigger: {
					title: 'Filters',
					description: 'Press this button to open the filter panel.'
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
					description: 'Clear all active filters.'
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
					description: 'Press the circle to select one or more songs.'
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
					title: 'Classify songs',
					description: 'Assign collections or tags to the selected songs.'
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
					description: 'Press to save the changes you made.'
				},
				globalTemplates: {
					title: 'Global templates',
					description: 'Templates created by administrators for all users appear here.'
				},
				userTemplates: {
					title: 'Your templates',
					description: 'Your own templates appear here.'
				},
				newUserTemplate: {
					title: 'Add a template',
					description: 'You can add templates to make creating songs easier.'
				},
				emptyTemplate: {
					title: 'Empty template',
					description: 'You can always start from scratch. Press Finish to return to the library.'
				},
				viewer: {
					title: 'Viewing songs',
					description: 'The viewer displays the song lyrics and chords.'
				},
				viewerControls: {
					title: 'Viewer controls',
					description: 'Adjust presentation, notation and key without changing the saved song.'
				},
				viewerIndex: {
					title: 'Song index',
					description: 'Press the song number to open the index and jump to another song.'
				},
				viewerNavigation: {
					title: 'Change songs',
					description: 'Use the header arrows or the ← and → keys to move between songs.'
				},
				viewerZoom: {
					title: 'Zoom',
					description: 'Open this to increase or decrease the text size.'
				},
				viewerOptions: {
					title: 'Chord options',
					description: 'Show diagrams for the chords in the song.'
				},
				viewerPin: {
					title: 'Pins for this song',
					description: 'Press a pin to override a preference for the current song.'
				},
				viewerEmpty: {
					title: 'Prepare the viewer',
					description: 'Create or import a song, then open it from the library.'
				},
				presentationViewer: { title: 'Viewer', description: 'Presentation mode and control' },
				presentationStart: {
					title: 'Start presentation',
					description:
						'“Open presentation” starts a presentation session in another tab. If a session already exists, “Control presentation” appears here.'
				},
				presentationDisplay: {
					title: 'Presentation',
					description:
						'On the presentation display, you can switch to “Full screen”, adjust the text size and switch between light and dark modes.'
				},
				presentationController: {
					title: 'Controller',
					description:
						'On another device, using the same account, open a song and select “Control presentation” to change the song, settings or scroll position.'
				},
				presentationHandoff: {
					title: 'Switch controller',
					description:
						'If you select “Control presentation” on a new device, it takes control from the previous one.'
				},
				presentationEnd: {
					title: 'End presentation',
					description:
						'Select “End presentation” on the active controller to end the presentation session.'
				},
				presentationState: {
					title: 'Status',
					description:
						'The indicator beside “Control presentation” shows whether the presentation is disconnected, has a pending change or is up to date.'
				},
				presentationAdvance: {
					title: 'Advance',
					description:
						'“Advance presentation” lets you scroll the presentation down. You can also use the wheel or swipe when the Viewer is already at the end of the song.'
				},
				presentationStop: {
					title: 'Stop controlling',
					description:
						'You can turn off “Control presentation” temporarily and turn it on again; meanwhile, the presentation keeps its last state.'
				},
				presentationEmpty: {
					title: 'No songs',
					description: 'First create or import a song to open the Viewer and start a presentation.'
				},
				collectionEmpty: {
					title: 'Add songs to a collection',
					description:
						'You already have a collection. Assign songs to it to use its filter, arrange them and pin options for the collection in the viewer.'
				},
				collectionFilter: {
					title: 'Manage collections',
					description:
						'To manage an existing collection, first filter by it (without adding any other filters).'
				},
				collectionHeading: {
					title: 'Collection filter',
					description:
						'A single selected collection acts as a special filter (the same applies to a tag).'
				},
				collectionSort: {
					title: 'Collection order',
					description: 'Collections can have their own order (tags cannot).'
				},
				collectionSortMenu: {
					title: 'Sort options',
					description: 'Open the menu to see the collection order.'
				},
				collectionDrag: {
					title: 'Arrange the cards',
					description:
						'With two or more songs, drag cards from here to change their position in the collection. You can also use ↑ and ↓ when the handle has focus.'
				},
				collectionOpen: {
					title: 'Open a song in the collection',
					description: 'Open a song without clearing the collection filter.'
				},
				collectionPinContext: {
					title: 'Context',
					description:
						'Choose “Song” to pin options for the song in general, or the collection name to pin them only within that collection. For example, it can default to C and use D within the collection (this also works with tags).'
				},
				collectionControls: {
					title: 'Controls with pins',
					description: 'Open the chord options to see their pins.'
				},
				collectionPins: {
					title: 'Pins',
					description:
						'With the collection selected under “Context”, press a pin to save that option for the collection.'
				},
				editor: { title: 'Editor', description: 'Edit the song content and save it when ready.' },
				editorModes: {
					title: 'Assistant mode',
					description: 'Edit songs more easily without knowing ChordPro syntax in depth.'
				},
				assistantMetadata: {
					title: 'Metadata',
					description: 'Edit the title and other song details here.'
				},
				editorEmpty: {
					title: 'Prepare the editor',
					description: 'Create a song or import one to edit it.'
				},
				textMode: {
					title: 'Text mode',
					description: 'Edit ChordPro with syntax highlighting, completion and line wrapping.'
				},
				textSelection: {
					title: 'Selection mode',
					description: 'Use this button to select, move or delete chords, directives and lines.'
				},
				textChords: {
					title: 'Common chords',
					description: 'Press a chord to insert it at the cursor, or drag it wherever you want.'
				},
				textTools: {
					title: 'Tools',
					description:
						'Arrows move the cursor by character or word. The buttons on the right insert inline text and chords.'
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
					title: 'Parts of a chord',
					description: 'A chord has a root (required), a quality and an extension (both optional).'
				},
				pickerNotes: {
					title: 'Root',
					description: 'Natural notes are in the center, flats on the left and sharps on the right.'
				},
				pickerQuality: {
					title: 'Quality',
					description: 'Choose Major, Minor or Special (another chord quality).'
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
				pickerBass: { title: 'Optional bass', description: 'Press / to add the Bass step.' },
				pickerBassNote: {
					title: 'Bass note',
					description: 'Choose a bass note, with a flat or sharp if needed.'
				},
				pickerAccept: {
					title: 'Accept or cancel',
					description:
						'The check inserts the chord displayed below. X closes the picker without inserting it.'
				},
				assistantBody: {
					title: 'Song body',
					description:
						'The assistant divides the song content into blocks, which can contain other blocks.'
				},
				assistantAdd: {
					title: 'Insert blocks',
					description:
						'Press + between blocks to insert text, verses, choruses, comments or other allowed elements.'
				},
				assistantReplace: {
					title: 'Block menu',
					description: 'Press the block name to open its menu and change its type or duplicate it.'
				},
				assistantWrap: {
					title: 'Text menu',
					description:
						'Press the icon to open the menu, wrap the text in another block or duplicate it.'
				},
				assistantMove: {
					title: 'Move and swap',
					description:
						'Drag this handle to a gap to move the block, or onto another block to swap their positions when possible.'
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
					description:
						'Import ChordPro files. Other file types may be available depending on the installed providers.'
				},
				settingsEntry: {
					title: 'Settings',
					description: 'This option opens Settings, where you will find Account and Preferences.'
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
				prefProfile: { title: 'Profile', description: 'Set your profile time zone.' },
				prefVisualization: {
					title: 'Visualization',
					description: 'Choose how songs and chords appear.'
				},
				prefStyles: { title: 'Styles', description: 'Customize the look of viewer elements.' },
				prefTransfer: {
					title: 'Import and export',
					description: 'Set options for transferring songs.'
				},
				prefAdvanced: { title: 'Advanced', description: 'Explore advanced library options.' },
				backToLibrary: {
					title: 'Back to the library',
					description: 'Press the logo image to return to the library and finish this tour.'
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
	let hasCollections = false;
	let refreshingChecklist = false;
	let unregisterOpener: (() => void) | null = null;

	function visible(selector: string): Element | null {
		const element = document.querySelector(selector);
		return element &&
			[...element.getClientRects()].some((rect) => rect.width > 0 && rect.height > 0)
			? element
			: null;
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
			case 'menus':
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
		let previousPinContext: boolean | null = null;
		let previousEditorMode: 'assistant' | 'text' | null = null;
		const selectedPinContext = (): boolean | null => {
			const option = visible('.viewer-pin-context-row [data-pin-context="context"]');
			return option instanceof HTMLButtonElement
				? option.getAttribute('aria-pressed') === 'true'
				: null;
		};
		const selectTutorialPinContext = (selected: boolean) => {
			const option = visible(
				`.viewer-pin-context-row [data-pin-context="${selected ? 'context' : 'song'}"]`
			);
			if (option instanceof HTMLButtonElement && option.getAttribute('aria-pressed') !== 'true')
				option.click();
		};
		const restoreOpenedUi = () => {
			if (previousPinContext !== null) selectTutorialPinContext(previousPinContext);
			if (
				(id === 'viewer' || id === 'collections') &&
				visible('.viewer-chords-control > button')?.getAttribute('aria-expanded') === 'true'
			)
				click('.viewer-chords-control > button');
			if (id === 'library') {
				click('[data-tour="template-close"]');
				click('[data-tour="membership-close"]');
				click('[data-tour="selection-cancel"]');
				if (document.querySelector('[data-tour="filters-panel"].open'))
					click('[data-tour="filters-close"]');
			}
			if (openedPicker) click('[data-tour="chord-cancel"]');
			if (!openedDialog && previousEditorMode && visible('[data-tour="song-editor"]'))
				requestTutorialEditorMode('restore');
			if (openedDialog) {
				if (id === 'editing' && visible('[data-tour="song-editor"]'))
					window.dispatchEvent(new Event('chordrrific:tutorial-discard-editor'));
				else click('[data-tour="song-close"]');
			}
			if (
				openedMenu &&
				visible('[data-tour="user-menu-trigger"]')?.getAttribute('aria-expanded') === 'true'
			)
				click('[data-tour="user-menu-trigger"]');
		};
		try {
			await navigate(sectionRoute(id));
			if (!mounted) return;
			if (
				id === 'library' ||
				id === 'viewer' ||
				id === 'presentation' ||
				id === 'collections' ||
				id === 'editing'
			) {
				await waitForLibraryCatalog();
				if (!mounted) return;
			}
			if (id === 'library' && visible('[data-tour="selection-cancel"]')) {
				click('[data-tour="selection-cancel"]');
				await settle();
			}
			if (id === 'collections') {
				if (visible('.song-viewer')) {
					click('[data-tour="song-close"]');
					await settle();
				}
				if (
					visible('[data-tour="library-sort"] > button')?.getAttribute('aria-expanded') === 'true'
				)
					click('[data-tour="library-sort"] > button');
				click('[data-tour="selection-cancel"]');
				click('.results-clear');
				if (document.querySelector('[data-tour="filters-panel"].open'))
					click('[data-tour="filters-close"]');
				await settle();
			}
			if (id === 'menus') {
				const trigger = visible('[data-tour="user-menu-trigger"]');
				if (trigger?.getAttribute('aria-expanded') !== 'true') {
					openedMenu = click('[data-tour="user-menu-trigger"]');
					await settle();
				}
			}
			if (
				(id === 'viewer' || id === 'presentation' || id === 'editing') &&
				!visible('[data-tour="song-dialog"]')
			) {
				openedDialog = click(
					id === 'editing' ? '[data-tour="card-edit"]' : '.song-card-title-button'
				);
				if (
					!openedDialog &&
					visible('[data-tour="library-main"]')?.getAttribute('data-tour-has-songs') === 'true'
				) {
					window.dispatchEvent(
						new CustomEvent('chordrrific:tutorial-open-song', {
							detail: { mode: id === 'editing' ? 'edit' : 'view' }
						})
					);
					await settle();
					openedDialog = visible('[data-tour="song-dialog"]') !== null;
				} else if (openedDialog) {
					await settle();
				}
			}
			if (id === 'viewer' && visible('[data-tour="song-editor"]')) {
				click('[data-tour="song-mode-switch"]');
				await settle();
			}
			if (id === 'editing' && visible('.song-viewer')) {
				click('[data-tour="song-mode-switch"]');
				await settle();
			}
			if (!openedDialog && visible('[data-tour="song-editor"]'))
				previousEditorMode =
					visible('[data-tour="text-tab"]')?.getAttribute('aria-selected') === 'true'
						? 'text'
						: 'assistant';
			if (id === 'editing' && visible('[data-tour="song-editor"]')) {
				if (visible('[data-tour="text-tab"]')?.getAttribute('aria-selected') === 'true') {
					requestTutorialEditorMode('assistant');
					await settle();
				}
				if (
					visible('[data-tour="assistant-metadata-toggle"]')?.getAttribute('aria-expanded') ===
					'false'
				) {
					click('[data-tour="assistant-metadata-toggle"]');
					await settle();
				}
				if (
					visible('[data-tour="assistant-body-toggle"]')?.getAttribute('aria-expanded') === 'false'
				) {
					click('[data-tour="assistant-body-toggle"]');
					await settle();
				}
			}

			const collectionChip = visible(
				'.song-card-collections .collection-chip.song-card-chip-button'
			);
			const collectionSteps: DriveStep[] = collectionChip
				? [
						{
							...actionStep(
								'.song-card-collections .collection-chip.song-card-chip-button',
								'collectionFilter'
							),
							onHighlightStarted: () => {
								if (document.querySelector('[data-tour="filters-panel"].open'))
									click('[data-tour="filters-close"]');
							}
						},
						deferredStep('.filter-value-heading.collection-chip', 'collectionHeading'),
						actionStep('[data-tour="library-sort"] > button', 'collectionSortMenu'),
						actionStep('[data-tour="collection-order-option"]', 'collectionSort'),
						deferredStep('.song-card .song-drag-handle', 'collectionDrag'),
						{
							...actionStep('.song-card-title-button', 'collectionOpen'),
							advanceOn: {
								event: 'click',
								when: (_element, _step, { event }) => {
									if (!event.isTrusted) return false;
									openedDialog = true;
									return true;
								}
							}
						},
						actionStep('.viewer-chords-control > button', 'collectionControls'),
						{
							...deferredStep('.viewer-pin-context-row', 'collectionPinContext'),
							onHighlightStarted: () => {
								previousPinContext ??= selectedPinContext();
								selectTutorialPinContext(false);
							}
						},
						{
							...deferredStep('[data-tour="viewer-chords-menu"]', 'collectionPins'),
							onHighlightStarted: () => {
								previousPinContext ??= selectedPinContext();
								selectTutorialPinContext(true);
								if (
									visible('.viewer-chords-control > button')?.getAttribute('aria-expanded') !==
									'true'
								)
									click('.viewer-chords-control > button');
							}
						}
					]
				: [deferredStep('[data-tour="library-main"]', 'collectionEmpty')];
			const definitions: Record<TutorialSectionId, Array<[string, string]>> = {
				library: [],
				collections: [],
				presentation:
					visible('.song-viewer') && visible('.viewer-presentation-control button')
						? [
								['.song-viewer', 'presentationViewer'],
								['.viewer-presentation-control button', 'presentationStart'],
								['.viewer-presentation-control button', 'presentationDisplay'],
								['.viewer-presentation-control button', 'presentationController'],
								['.viewer-presentation-control button', 'presentationHandoff'],
								[
									visible('.viewer-presentation-fab-end')
										? '.viewer-presentation-fab-end'
										: '.viewer-presentation-control button',
									'presentationEnd'
								],
								[
									visible('.presentation-status')
										? '.presentation-status'
										: '.viewer-presentation-control button',
									'presentationState'
								],
								[
									visible('.viewer-presentation-fab-advance')
										? '.viewer-presentation-fab-advance'
										: '.viewer-presentation-control button',
									'presentationAdvance'
								],
								['.viewer-presentation-control button', 'presentationStop']
							]
						: [
								visible('[data-tour="song-dialog"]')
									? ['[data-tour="song-dialog"]', 'presentationViewer']
									: ['[data-tour="new-song"]', 'presentationEmpty']
							],
				viewer: visible('.song-viewer')
					? [
							['.song-viewer', 'viewer'],
							['.song-position-trigger', 'viewerIndex'],
							['[data-tour="song-navigation"]', 'viewerNavigation'],
							['.viewer-controls', 'viewerControls'],
							['.viewer-zoom-control', 'viewerZoom'],
							['.viewer-chords-control > button', 'viewerOptions'],
							['[data-tour="viewer-chords-menu"]', 'viewerPin']
						]
					: [
							[
								visible('[data-tour="song-dialog"]')
									? '[data-tour="song-dialog"]'
									: '[data-tour="new-song"]',
								'viewerEmpty'
							]
						],
				editing: visible('[data-tour="assistant-body"]')
					? [
							['[data-tour="editor-modes"]', 'editorModes'],
							['[data-tour="assistant-metadata"]', 'assistantMetadata'],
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
							],
							['[data-tour="editor-modes"]', 'textMode'],
							['[data-tour="text-selection-mode"]', 'textSelection'],
							['[data-tour="dynamic-chords"]', 'textChords'],
							['[data-tour="text-tools"]', 'textTools'],
							['[data-tour="text-frame"]', 'textFrame'],
							['[data-tour="open-chord-picker"]', 'textPickerOpen'],
							['[data-tour="chord-shell"]', 'pickerLevels'],
							['[data-tour="chord-root-page"] .note-choices', 'pickerNotes'],
							['[data-tour="chord-quality-page"] .large-choices', 'pickerQuality'],
							['[data-tour="chord-extension-page"] .extension-choices', 'pickerExtension'],
							['[data-tour="chord-bass"]', 'pickerBass'],
							['[data-tour="chord-bass-page"] .note-choices', 'pickerBassNote'],
							['[data-tour="chord-accept"]', 'pickerAccept']
						]
					: [
							[
								visible('[data-tour="song-dialog"]')
									? '[data-tour="song-dialog"]'
									: '[data-tour="new-song"]',
								'editorEmpty'
							]
						],
				menus: [
					['[data-tour="user-menu-trigger"]', 'userMenu'],
					['[data-tour="import-entry"]', 'import'],
					['[data-tour="settings-entry"]', 'settingsEntry'],
					['[data-tour="account-settings"]', 'account'],
					['[data-tour="theme-button"]', 'theme'],
					['[data-tour="language-button"]', 'language'],
					['[data-tour="preferences-card"]', 'preferences'],
					['[data-tour="preferences-sections"]', 'preferencesSections'],
					['[data-tour="preferences-content"]', 'prefProfile'],
					['[data-tour="preferences-content"]', 'prefVisualization'],
					['[data-tour="preferences-content"]', 'prefStyles'],
					['[data-tour="preferences-content"]', 'prefTransfer'],
					['[data-tour="preferences-content"]', 'prefAdvanced'],
					['[data-tour="brand-logo"]', 'backToLibrary']
				],
				admin: [
					['[data-tour="admin-tabs"]', 'adminTabs'],
					['[data-tour="admin-registration"]', 'adminRegistration']
				]
			};
			const preferenceBlocks: Record<string, string> = {
				prefProfile: 'profile',
				prefVisualization: 'visualization',
				prefStyles: 'styles',
				prefTransfer: 'transfer',
				prefAdvanced: 'advanced'
			};
			const choiceSelectors: Record<string, string> = {
				pickerNotes: '[data-tour="chord-root-page"] .note-choices button',
				pickerQuality: '[data-tour="chord-quality-page"] .large-choices button',
				pickerExtension: '[data-tour="chord-extension-page"] .extension-choices button',
				pickerBassNote: '[data-tour="chord-bass-page"] .note-choices button'
			};
			const steps =
				id === 'library'
					? librarySteps()
					: id === 'collections'
						? collectionSteps
						: definitions[id].map(([selector, key]) => {
								const tourStep = deferredStep(selector, key);
								if (id === 'viewer' && key === 'viewerOptions') {
									tourStep.onHighlightStarted = () => {
										if (
											visible('.viewer-chords-control > button')?.getAttribute('aria-expanded') !==
											'true'
										)
											click('.viewer-chords-control > button');
										previousPinContext ??= selectedPinContext();
										selectTutorialPinContext(false);
									};
								}
								if (id === 'editing') {
									if (key === 'textMode')
										tourStep.onHighlightStarted = () => requestTutorialEditorMode('text');
									if (key === 'textPickerOpen') {
										tourStep.disableActiveInteraction = false;
										tourStep.advanceOn = 'click';
									}
									if (key === 'pickerLevels') {
										tourStep.skipMissingElement = false;
										tourStep.onHighlightStarted = () => {
											openedPicker = true;
										};
									}
									if (key === 'pickerBass') {
										tourStep.disableActiveInteraction = false;
										tourStep.advanceOn = 'click';
									}
									if (key === 'pickerAccept') {
										tourStep.disableActiveInteraction = false;
										tourStep.advanceOn = 'click';
									}
									if (choiceSelectors[key]) {
										tourStep.disableActiveInteraction = false;
										tourStep.advanceOn = {
											event: 'click',
											when: (_element, _step, { event }) =>
												event.target instanceof Element &&
												event.target.closest(choiceSelectors[key]) !== null
										};
									}
									if (tourStep.advanceOn && tourStep.popover)
										tourStep.popover.instruction =
											key === 'pickerBass'
												? language === 'es'
													? 'Pulsa para continuar.'
													: 'Press to continue.'
												: language === 'es'
													? 'Pulsa una opción para continuar.'
													: 'Choose an option to continue.';
									if (tourStep.advanceOn)
										tourStep.advanceDelay =
											key === 'pickerNotes' || key === 'pickerQuality' ? 400 : 150;
								}
								if (id === 'menus' && preferenceBlocks[key])
									tourStep.onHighlightStarted = () => {
										document
											.querySelector<HTMLElement>(
												`[data-tour="preferences-${preferenceBlocks[key]}"]`
											)
											?.click();
									};
								if (id === 'menus' && key === 'account')
									tourStep.onHighlightStarted = () => {
										if (
											visible('[data-tour="user-menu-trigger"]')?.getAttribute('aria-expanded') ===
											'true'
										)
											click('[data-tour="user-menu-trigger"]');
									};
								if (id === 'menus' && key === 'backToLibrary') {
									tourStep.disableActiveInteraction = false;
									tourStep.advanceOn = {
										event: 'click',
										when: (_element, _step, { event }) => event.isTrusted
									};
									tourStep.advanceDelay = 150;
									if (tourStep.popover)
										tourStep.popover.instruction =
											language === 'es'
												? 'Pulsa el logo para continuar.'
												: 'Press the logo to continue.';
								}
								return tourStep;
							});
			const sectionWasShown =
				(id !== 'viewer' || visible('.song-viewer') !== null) &&
				(id !== 'presentation' || visible('.viewer-presentation-control button') !== null) &&
				(id !== 'collections' || collectionChip !== null) &&
				(id !== 'editing' || visible('[data-tour="assistant-body"]') !== null);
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
					if (options.reason === 'done' && id === 'menus') {
						void (async () => {
							try {
								await navigate('/app');
								await waitForLibraryCatalog();
								if (mounted && checklistInstance && sectionWasShown) checklistInstance.complete(id);
							} catch {
								if (mounted && checklistInstance) {
									checklistInstance.show();
									checklistInstance.open();
								}
							} finally {
								running = false;
							}
						})();
						return;
					}
					running = false;
					if (!mounted || !checklistInstance) return;
					if (options.reason === 'done') {
						if (sectionWasShown) checklistInstance.complete(id);
						if (
							!tutorialIsComplete(
								checklistInstance.getProgress().completed,
								isAdmin,
								hasCollections
							)
						) {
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
		const collectionItem = () => ({
			id: 'collections',
			...copy[language as Locale].sections.collections,
			completeWhen: () => false,
			action: () => {
				void startSection('collections');
			}
		});
		const onCollectionsChange = (event: Event) => {
			if (!(event instanceof CustomEvent) || typeof event.detail?.hasCollections !== 'boolean')
				return;
			const next = event.detail.hasCollections as boolean;
			if (hasCollections === next) return;
			hasCollections = next;
			if (!checklistInstance) return;
			const items = checklistInstance.getItems();
			const index = items.findIndex((item) => item.id === 'collections');
			if (next && index < 0)
				items.splice(
					items.findIndex((item) => item.id === 'editing'),
					0,
					collectionItem()
				);
			else if (!next && index >= 0) items.splice(index, 1);
			const wasVisible = checklistInstance.isVisible();
			const wasOpen = checklistInstance.isOpen();
			if (wasVisible) {
				refreshingChecklist = true;
				checklistInstance.hide();
				checklistInstance.show();
				if (wasOpen) checklistInstance.open();
				refreshingChecklist = false;
			} else if (
				!running &&
				!tutorialIsComplete(checklistInstance.getProgress().completed, isAdmin, next)
			) {
				checklistInstance.show();
				checklistInstance.open();
			}
		};
		window.addEventListener('chordrrific:tutorial-collections-change', onCollectionsChange);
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
			try {
				const response = await fetch(resolve('/api/collections'));
				if (response.ok) {
					const loaded: unknown = await response.json();
					if (mounted && Array.isArray(loaded) && loaded.length > 0) hasCollections = true;
				}
			} catch {
				/* The library can still report collection availability when it loads. */
			}
			const { checklist } = await import('driver.js/checklist');
			if (!mounted) return;
			let completed: TutorialSectionId[] = [];
			try {
				const current = localStorage.getItem(tutorialStorageKey(userId));
				completed =
					current === null
						? localStorage.getItem(previousTutorialStorageKey(userId)) !== null
							? migratePreviousTutorialProgress(
									localStorage.getItem(previousTutorialStorageKey(userId))
								)
							: migrateTutorialProgress(localStorage.getItem(legacyTutorialStorageKey(userId)))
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
				items: availableTutorialSections(isAdmin, hasCollections).map((id) => ({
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
					if (event.type === 'closed' && !running && !refreshingChecklist)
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
			if (!tutorialIsComplete(completed, isAdmin, hasCollections)) {
				checklistInstance.show();
				checklistInstance.open();
			}
		})();
		return () => {
			mounted = false;
			window.removeEventListener('chordrrific:tutorial-collections-change', onCollectionsChange);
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
