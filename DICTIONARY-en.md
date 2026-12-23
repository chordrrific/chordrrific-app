# Domain vocabulary — English

**Status:** approved.

“Name” is the preferred wording for the UI, tutorial and documentation. “Synonyms” lists terms that help identify the concept but do not replace the preferred name. “Avoid” lists ambiguous terms or terms for a different concept when referring to the one defined in that row; it does not prohibit their proper use elsewhere. “—” means no term is proposed.

| Name               | Description                                                                                                     | Synonyms                         | Avoid                              |
| ------------------ | --------------------------------------------------------------------------------------------------------------- | -------------------------------- | ---------------------------------- |
| Song               | A unit of musical content that stores ChordPro and belongs to a user.                                           | Tune                             | File, template                     |
| Song library       | The space where an account's songs are displayed, searched and organized.                                       | Library                          | Collection, songbook               |
| Song card          | An item in the library that summarizes a song and provides its actions.                                         | Card                             | Full song, record                  |
| Collection         | A group of a user's songs; a song can belong to several collections, each with its own order.                   | —                                | Folder, tag                        |
| Collection order   | The position of songs within a specific collection.                                                             | Custom collection order          | Global order, tag order            |
| Tag                | A classification that can be assigned to several songs and has no song order of its own.                        | Label                            | Collection, block label            |
| Classify           | Assign or remove collections and tags for one or more songs.                                                    | Organize by collections and tags | Sort, filter                       |
| Filter             | A criterion that includes or excludes songs in the library without changing their data.                         | Filtering criterion              | Collection, search                 |
| Collection filter  | A special view shown when filtering only by one collection, which enables its collection order.                 | —                                | Collection, combined filter        |
| Filter category    | A group of values in the filter panel, such as collections, tags or artists.                                    | —                                | Active filter, tag                 |
| Pin category       | Keep a category near the top of the filter panel.                                                               | Pin filter category              | Pin viewer option, select filter   |
| Search             | Filtering library songs by text.                                                                                | Text search                      | Song index, filter category        |
| Trash              | The place where deleted items can be restored or permanently removed, when enabled.                             | Recycle bin                      | Library, draft                     |
| Template           | Reusable ChordPro content for creating a song.                                                                  | Song template                    | Song, backup                       |
| Global template    | A template created by an administrator and available to every user.                                             | —                                | User template                      |
| User template      | A template owned by one account.                                                                                | —                                | Global template                    |
| Import             | Add songs to the library from external files.                                                                   | Song import                      | Export, synchronization            |
| Import provider    | An installed component that extends the types of files that can be imported.                                    | Provider                         | User, identity provider            |
| Viewer             | The view that displays a song's lyrics and chords without editing its saved content.                            | Song viewer                      | Editor, preview                    |
| Song index         | The viewer list used to jump to another song in the library.                                                    | Index                            | Library, search                    |
| Viewer controls    | Options that change how a song is displayed, such as notation, key or chords.                                   | Viewer option                    | Preference, pin                    |
| Pin                | An action on a viewer control that saves an option for a song or for that song within a collection or tag.      | —                                | Pin category, pinned filter        |
| Context            | A viewer selector that chooses whether pins affect the song or its collection or tag context.                   | Pin for                          | Pin category, pin filter           |
| Editor             | The view where a song's content is changed and saved.                                                           | Song editor                      | Viewer, chord picker               |
| Assistant mode     | An editing mode that organizes ChordPro content into editable metadata and blocks.                              | Assisted editor                  | Text mode, tutorial                |
| Text mode          | An editing mode for changing ChordPro content directly as text.                                                 | Text editor                      | Assistant mode, selection mode     |
| Selection mode     | A text editor tool for selecting, moving or deleting elements.                                                  | Selection                        | Text mode, multi-select songs      |
| Metadata           | Descriptive song data, such as title, artist, album or key.                                                     | —                                | Tags, full content                 |
| ChordPro content   | The saved source text of a song, including lyrics, chords and directives.                                       | ChordPro text                    | Viewer display, HTML               |
| Directive          | An instruction in braces in ChordPro, such as `{title: ...}` or `{start_of_chorus}`.                            | ChordPro directive               | Chord, tag                         |
| Block              | A structural unit that the assisted editor uses to represent a part of a song.                                  | —                                | Card, line                         |
| Verse              | A song block that groups lines of a verse.                                                                      | Stanza                           | Chorus, bridge                     |
| Chorus             | A song block whose content can be reused by a chorus reference.                                                 | Refrain                          | Chorus reference, verse            |
| Bridge             | A song block identified as a bridge in ChordPro.                                                                | Pre-chorus                       | Verse, chorus                      |
| Label              | Text that identifies a song verse, chorus or bridge.                                                            | Block label                      | Library tag                        |
| Chorus reference   | A `{chorus}` directive that displays or expands an existing chorus without duplicating it in the saved content. | Reference to chorus              | Chorus, chorus copy                |
| Bis                | A marked passage to repeat, shown in the viewer with a side bracket and configurable text.                      | —                                | Chorus, chorus reference           |
| Chord              | A set of notes represented in a song, for example `C`, `Am7` or `G/B`.                                          | —                                | Key, single note                   |
| Root               | The main note at the start of a chord name.                                                                     | Chord root                       | Bass, key                          |
| Quality            | The part of a chord that indicates major, minor or special quality.                                             | Chord quality                    | Extension, key                     |
| Extension          | An optional part that adds to or modifies the chord type after its quality.                                     | Chord extension                  | Bass, transposition                |
| Extension position | Placement and size used to display a chord extension without changing the saved chord.                          | Extension display                | Transposition, notation            |
| Midscript          | A smaller chord extension aligned at the middle height of the regular chord text.                               | —                                | Superscript, subscript             |
| Bass               | An optional note after `/` in a chord, such as `B` in `G/B`.                                                    | Bass note                        | Root, bass instrument              |
| Notation           | The system used to display note and chord names, such as letters, solfège, Nashville or Roman numerals.         | Music notation                   | Key, transposition                 |
| Key                | A song's tonal reference; changing it in the viewer does not modify saved ChordPro.                             | Song key                         | Notation, chord                    |
| Chord family       | Chords built on a key's scale degrees; here the list uses triads and combines natural and harmonic minor.       | Diatonic chords, harmonic field  | Common chords                      |
| Transposition      | A change of musical pitch applied to the song display.                                                          | Transpose                        | Notation, content editing          |
| Chord diagram      | A graphic representation of one way to play a chord on an instrument.                                           | Chord shape diagram              | Written chord, chord picker        |
| Settings           | The application section containing Account and Preferences.                                                     | Options                          | Account, Preferences               |
| Preferences        | Account defaults for display, styles, import, export and advanced functions.                                    | User preferences                 | Viewer control, song pin           |
| Account            | The Settings area for managing account sign-in details.                                                         | User account                     | Library, Preferences               |
| Tutorial           | The set of guided tours that teach users how to use the application.                                            | —                                | Tour, documentation, help          |
| Tour               | A sequence of steps about one topic within the tutorial.                                                        | Guided tour                      | Whole tutorial, preference section |
