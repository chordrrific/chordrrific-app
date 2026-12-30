# Chordrrific

Open-source songbook manager for ChordPro. Each account has a private song library, ordered collections and tags. The interface is available in Spanish and English.

## Requirements

- Node.js 24 and npm
- SQLite (managed through Prisma; no separate server required)

## Recording and checking changes

The short description of the working product is in [`PROYECTO.md`](PROYECTO.md). [`BITACORA.md`](BITACORA.md) links each request to its original wording in `intentions/` and separates user decisions from agent assumptions. Proposed rules, cases, technical decisions, and changes live in `specs/`, `cases/`, `adr/`, and `changes/`. Disposable experiments belong in `desechables/` and must not become dependencies of working files.

The user alone runs `./aprobar` in an interactive terminal. It lists only pending approval proposals from `changes/`, numbered from 1. Enter a proposal's number to see every file and its hash, then enter `SI` to register approval. The approved hashes are stored in `.workflow/approved.json`. Do not run that command from an agent or an automated test. To check the approved files and run all tests, run `./comprobar`; `./comprobar --verify-only` checks hashes without running the test suite. The Git pre-commit hook runs `./comprobar` before lint-staged. During editing, start `npm run workflow:watch` in a separate terminal; while it remains active, observed file edits start `./comprobar`.

This is a repository-level detection mechanism. The same operating-system account can change the files, their permissions, the hook, or the approval record and its checksum. Git hooks run at commit time, and the edit watcher runs only while active. Neither is an operating-system permission boundary against an agent with terminal access. Approved tests and cases are also marked read-only to reduce accidental edits.

## Run locally

```sh
npm ci
cp .env.example .env
# Set ADMIN_EMAIL and ADMIN_PASSWORD in .env before the first seed.
npm run db:generate
npm run db:deploy
npm run db:seed
npm run dev
```

Open the URL printed by Vite. The seed creates an administrator only when no administrator exists; rerunning it does not reset credentials. Passwords must contain at least 12 characters. The SQLite file defaults to `data/chordrrific.db` and is ignored by Git. `DATABASE_URL` must be a SQLite `file:` URL.

For a production build, run `npm run build` and then `node build`. Set `ORIGIN` to the public URL when serving plain HTTP or using a reverse proxy (for example, `ORIGIN=http://localhost:3000 node build` for a local preview). Apply migrations with `npm run db:deploy` before starting a new version. The seed is always a separate manual step.

### Public registration and account recovery

Public registration starts open. Administrators can close or reopen it under **Administration → Users**. Closing registration pauses pending email confirmations and prevents new accounts through both email and Google. Existing active accounts and accounts created by an administrator can still sign in. Pending confirmations can finish after reopening if their links have not expired.

Administrators can set a public sign-up limit in the same section. `0` means unlimited. The counter increases when a public email or Google sign-up becomes active, and registration closes automatically at the limit. Pending confirmations pause at that point. Administrator-created accounts and returning users do not use the quota. Deleting users does not reduce the historical count; **Reset counter** starts a new quota period and reopens registration if the administrator has left it enabled.

Email sign-ups require the original password again when confirming the link. Google sign-ups using an external email address require the same Google account again. This prevents an unsolicited verification email from activating a sign-up started by someone else.
After confirming with the original password or Google account, the user is signed in automatically. Existing users who only need to verify their email are also signed in automatically when they open the link, without an extra confirmation step.

To enable email registration, verification and password recovery, configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD` and `SMTP_FROM`. Port 465 uses TLS immediately; other ports require STARTTLS. Use a dedicated sender account. For a personal Gmail account, use `smtp.gmail.com`, port `587`, two-step verification and an app password. A GitHub `@users.noreply.github.com` address is for commit attribution and cannot send these messages. Set `ORIGIN` to the public HTTPS address in production so email links point to the correct site. The Compose file passes `CHORDRRIFIC_ORIGIN` as `ORIGIN`.

Authentication emails use editable plain-text files in [`email-templates/`](email-templates/), with separate Spanish (`es`) and English (`en`) versions for email registration, Google confirmation, existing-account verification, password recovery, account deletion and welcome messages. The first line is `Subject: ...`, followed by a blank line and the message. Keep `{{url}}` in verification, recovery and welcome templates, and `{{contactEmail}}` in the account-deletion template. Files are read for each message, so local edits need no restart. The selected interface language takes priority; if an API request omits it, the browser's `Accept-Language` header selects Spanish or English (Spanish by default). The last selected language is stored for account-deletion notices. `AUTH_EMAIL_TEMPLATES_DIR` can point to another directory with the same layout. The container image includes the default files; to edit them without rebuilding, bind-mount your customized directory at `/app/email-templates` or set `AUTH_EMAIL_TEMPLATES_DIR` to a mounted directory.

Administrators can set the contact address included in account-deletion emails on the Administration page. Leaving it blank uses the email address from `SMTP_FROM`, including when the sender is configured as `Name <address@example.com>`.

Every message is also sent as multipart/alternative: the plain-text body plus an HTML version that appends the signature from [`email-templates/signature.html`](email-templates/signature.html), one shared file for all languages and messages. The optional `{{origin}}` placeholder expands to the public origin (useful for the logo URL); the file is read for each message, so editing only it changes the signature in every email. A custom `AUTH_EMAIL_TEMPLATES_DIR` directory must provide the file as well.

Existing and administrator-created users can continue to sign in without email confirmation. They must confirm their email from **Account** before using email password recovery. A Google-only account can create a password through the recovery link once its email is verified.
Password recovery asks for the new password twice, revokes previous sessions, and signs the user in automatically after a successful reset.

New passwords follow a policy based on [NIST SP 800-63B](https://pages.nist.gov/800-63-4/sp800-63b.html): the default minimum is 15 Unicode code points, phrases and spaces are accepted, and there are no character-class requirements. Common, predictable and account-specific passwords are rejected. Administrators can set the minimum between 8 and 64 under **Administration → Password policy**; the maximum is 256. The policy applies to email registration, administrator-created accounts, password changes and recovery, including the initial administrator password used by the manual seed. Existing passwords remain valid for sign-in after the minimum changes. No additional password dependency is required.

To enable Google sign-in, create a Google Identity Services **Web application** client, configure its branding and authorized JavaScript origins for each site origin, then set `GOOGLE_CLIENT_ID`. For local development, add both `http://localhost` and the exact origin printed by Vite (for example `http://localhost:5173`) to **Authorized JavaScript origins**. The button uses a JavaScript callback, so **Authorized redirect URIs** are not needed. If the Google consent screen is in testing mode, add your Google account as a test user. Google sign-in is available to existing linked accounts even when public registration is closed. An existing password account can link Google from **Account** after signing in; matching email addresses are never linked automatically.

## Using the app

Users can register while public registration is open. An administrator can also create accounts, grant administrator access and reset passwords. The last administrator cannot be deleted or demoted. Users can change their own passwords. Users can delete their own account from Account settings with confirmation, and administrators can delete any account. Deleting an account deletes its songs, collections, tags, sessions and local Google linkage. The former user receives an email with an administrator's contact address; if delivery fails, the account remains deleted, administrators see a warning and a failed self-deletion notice is logged. A former Google user can remove any remaining Google-side consent at [Google Account permissions](https://myaccount.google.com/permissions).

New active accounts receive the `.chordpro` files of their language from [`samples/`](samples/) through the regular song import service: each language has its own subdirectory (`samples/es/`, `samples/en/`), and a language may contain different files or none at all—there is no fallback between languages, so an absent or empty language directory imports nothing. Email sign-ups receive them after confirmation, Google sign-ups when activated, and administrator-created accounts immediately. Self-registered users also receive a localized welcome email after activation. The directories are read for every new account: editing or adding files affects future accounts only. Local Node development reads the repository directory. The container image includes it, and Compose bind-mounts `./samples` read-only so host edits take effect without rebuilding. Set `SAMPLE_SONGS_DIR` to use another directory.

The song library shows song cards beside a collapsible metadata filter panel. Creation, modification and import dates have hierarchical filters grouped by the user's chosen time zone; import dates can be filtered down to seconds. Excluding the import date field shows songs created in the app that have never been imported. Click a category or a value to cycle through include, exclude and no filter; use its circle to combine filters without a keyboard. Ctrl (or Command) also combines filters. Pin filter categories to keep them at the top. Filtering only by one collection enables its collection order. Use the circle at the top right of each card to select several songs for bulk classification or delete actions; Ctrl-click also works. Click a card to open the full-size viewer, navigate within the current filtered order, or switch to editing. The mobile filter panel opens with the menu button or a swipe from the left edge. The header offers light/dark mode and language choices.

The text filter sits above the metadata filters. It searches titles, directive values, collection names and lyrics with Fuse.js, ignores accents and letter case, and tolerates small spelling mistakes. Its clear icon clears only the text; **Clear** clears the text and all metadata filters. The song library controls stay visible while song cards scroll. In the song dialog, use the arrow buttons, keyboard arrows (outside text inputs), or horizontal swipe/drag to move through the filtered songs. If the current song has an unsaved edit, navigation offers to save and move or stay in the editor. Cancel, Escape, closing the dialog, or switching to the viewer asks before discarding a changed draft; browser reload and tab close also trigger the browser's unsaved-changes warning. Import results and other library messages appear as dismissible notifications. Non-error toasts disappear after a few seconds; the bell keeps per-user notification history until entries are deleted. "Saved" toasts are transient and do not enter that history. Notifications can be marked read or deleted individually, and the bell panel can clear all notifications after confirmation. Header menus close after choosing an action, opening another menu, or clicking outside.

To use Presentation mode, sign in with the same account on the display and Control device. In a song's Viewer, **Open presentation** appears immediately to the right of text size and opens a presentation tab without Viewer controls. During a session, the remote icon for **Control presentation** takes that place. Only the controlling Viewer shows two floating buttons: **End presentation** in the lower left and **Advance presentation** in the lower right. The advance button is disabled while the display is disconnected. On another device, open a song and turn on Control presentation to send that song, Viewer settings and scroll position to the display. The remote stays pressed until you turn it off or another device takes control. Leaving the Viewer, searching, filtering or editing leaves the last displayed view in place; returning to the Viewer sends its current song, including saved edits. Turning the remote off also leaves the display as it was. The small dot beside the remote shows whether the display is disconnected, applying a change or up to date. Advance presentation moves only the display by half its visible height. When the controlling Viewer is already at the bottom, a downward mouse-wheel gesture or an upward touch swipe gives the display the same step; ordinary Viewer scrolling still follows the current passage. Repeated steps stop at the display’s end, which includes an extra blank third of its height below the song so the last line can be raised away from the bottom edge.

The display has a local light/dark button and a text size button in its upper left corner, even before a song appears. Text size follows the controlling Viewer until you adjust it on the display. Then it remains independent, survives a reload of the same presentation session and resets to following the Viewer in a new session. The text size selector has the same range and 100% reset as the Viewer. Both size selectors close when you click outside, press Escape or click their magnifying glass again; scrolling leaves them open. The Viewer selector stays aligned with the right edge of the screen. When the browser supports it, the Full screen button floats in the upper right corner. It disappears on entering full screen and returns on exit. The button is hidden if the browser lacks this feature; a rejected request shows an error notification.

End presentation closes the session and asks the browser to close its tab. If the browser keeps it open, the tab shows an end message; a failed end request leaves the session active and shows an error. Closing the presentation tab also ends the session after a five-second reload window; a sudden close without a browser notice expires within 20 seconds of the last display heartbeat. If a new display tab never opens, the session expires after 10 seconds. The play icon returns on the next account check, within another five seconds, so a new display can be opened from any Viewer. Only one presentation and one display can be active per account.

Song tags live in SQLite and are managed through **Classify**. Imported `{tag: ...}` directives create tag relationships, but tags and date directives are removed from saved ChordPro. Adding a `{tag}` directive in the editor has no effect on tags and the directive is removed when saving. **Classify** opens one dialog with Tags and Collections tabs. Each tab shows existing and selected names side by side. Click or drag a name between lists; names present on only some selected songs appear in both lists until applied to all or removed from all. Type a new name under Selected and press Enter or comma to add it. A new name moved back to Existing stays available only until the dialog closes. Save applies both tabs in one database transaction; Cancel discards both drafts. Tags and collections are deleted from the database when their last song association is removed. The card author uses `{artist}`, then `{composer}`, then `{lyricist}`. Album, year and the filter metadata also come from the ChordPro content. Collections remain database memberships.

Songs store a separate searchable title derived from the required `{title: ...}` directive in their ChordPro content. The short `{t: ...}` form is also accepted when saving, but the editor suggests the full name. In Text mode, CodeMirror provides syntax highlighting, directive and parameter completion, paired environment highlighting, and formatting; the saved content remains plain ChordPro. Choose an opening environment directive to insert the opening and closing directives, then press Tab to move between them. Right-click selected text to wrap complete lines in an environment. The viewer parses with ChordSheetJS in the browser and renders with Svelte. It infers the original key from `{key: ...}` or the first chord. Transposition and notation changes affect only the view, not the saved content.

Click a displayed chord to open its diagram. The instrument control beside notation chooses guitar, ukulele or piano; its pin stores the choice for that song. Guitar is the initial account default and can be changed under **Account → Preferences**. Multiple available fingerings appear as pages that can be selected with dots, arrow keys or a horizontal swipe. Song `{define}` diagrams take priority over the bundled catalog. Guitar and ukulele data come from the MIT-licensed `@tombatossals/chords-db`; its piano catalog is included separately under `src/lib/client/data/CHORDS_DB_LICENSE`.

The completion catalog covers the directives listed in the ChordPro specification, their recognized abbreviations and the custom bis directives. Completion support does not imply that the current viewer renders every directive (for example, embedded ABC, LilyPond or SVG sections).

Typing `[` in a lyrics line offers chords in English and solfege notation, such as `G / Sol`; choosing one inserts the English form by default. Suggestions cover natural and altered roots plus common chord qualities. `ChordCompletionConfig` in `src/lib/client/chord-completion.ts` controls the primary notation, secondary label and suggested qualities for a future settings UI.

Use **Import** in the user menu to choose one or more ChordPro files (`.cho`, `.crd`, `.chopro`, `.chord`, `.chordpro`, `.pro` or `.txt`) or files supported by enabled import providers. A ChordPro file or a provider conversion can contain several songs separated by `{new_song}` (or `{ns}`), including the labelled form `{new_song: Label}`; the label is ignored. Each song's `{title}` (or `{t}`) becomes its title; when absent, the filename without its extension is inserted as a `{title: ...}` directive at the start of the saved copy, numbered `filename (N)` when there are several. The app shows imported and failed files individually. Importing reads the original files without changing them. Songs imported in one batch share an import timestamp unless an exported timestamp is preserved. The three date preservation options independently choose whether valid `{meta creation_date ...}`, `{meta modification_date ...}` and `{meta importation_date ...}` values are used; otherwise the current time is used. Chordrrific stores only ChordPro; external services convert other formats before import.

Administrators manage import providers under **Administration → Providers**. Each registration has a base URL and bearer token. Providers are global for the installation and can be reordered or disabled. If several enabled providers advertise the same extension, import tries them in order until one returns valid ChordPro. Provider tokens are encrypted in SQLite with `PROVIDER_ENCRYPTION_KEY` and are never returned to browsers. Generate a key with `openssl rand -base64 32`, set it in `.env` before adding providers, and **keep the same key** across restarts and backups; losing it makes existing provider tokens unreadable. Keep the provider service on a trusted private network. See [Provider.md](Provider.md) for the service API and the PDF converter service brief. File imports through providers are limited to 20 MB per file, 4 million characters of ChordPro per conversion and an 8 MB HTTP response, with a conversion timeout of 60 seconds. Node deployments need `BODY_SIZE_LIMIT=21M` or higher (the Compose example sets this).

Opening **Import** checks each enabled import provider's readiness and fetches its current supported formats. The file picker only offers extensions that an available provider currently advertises; unavailable providers are omitted from conversion attempts. Before converting a file, Chordrrific checks readiness and formats again, so a format withdrawn since the file picker opened is rejected without sending the file to that provider. Administration shows live formats while a provider is available and its last known formats while unavailable, with a button to refresh them. A recovered provider or format becomes available on the next check. Services should implement `GET /api/health/v0` as described in [Provider.md](Provider.md); existing v0 services can use their authentication endpoint as a compatibility fallback.

The share icon on a song card, in the viewer, or in the multi-selection bar exports ChordPro. Several selected songs go into one file, separated by blank lines around `{new_song}`. A native file-share dialog opens on supported mobile browsers; a native save picker opens on supported desktop browsers, with a browser download as fallback. Exports include one `{x_chordrrific_collection name="..." order="N"}` directive per collection membership by default. The order comes from the saved collection order. On import, those directives create missing collections or append songs to existing ones in relative order; neither `{new_song}` nor the collection directives are saved into song content. Exports also add UTC creation and modification dates, the import date when present, and tags from SQLite when enabled. Each user can turn collection and tag export on or off under **Account → Preferences**.

By default, a `{chorus}` reference appears as "Estribillo" ("Chorus" in English). The label links to the original chorus, and its arrow expands or collapses that reference alone. Users can choose the default chorus reference style under **Account → Preferences**; song pins still override it. An unlabelled reference uses the nearest preceding chorus. A named reference such as `{chorus: Chorus 2}` uses the chorus named by `{start_of_chorus: Chorus 2}`. Repeated lyrics are generated only for display and are never written back to the song. The renderer builds a typed preview tree and displays it through Svelte components and snippets; it does not generate or inject HTML.

The Preferences card saves default notation, accidental spelling, instrument, chorus references, bis marker text, export options, date preservation options and a time zone for date filters per account in SQLite. Directional accidental spelling uses sharps when transposing upward and flats when transposing downward; the original position uses sharps. The bis marker text supports `%{chordrrific.bis.label}`, `%{chordrrific.bis.repeat}`, presence and equality conditions, and `%{}` for the controlling value. The default is `%{chordrrific.bis.repeat|(x%{})|(bis)}`. The substitution engine lives in `src/lib/core/metadata-template.ts` for later reuse with song metadata. Style customization remains a later feature.

The custom `x_` directives below mark a passage to repeat. Both attributes are optional:

```chordpro
{x_chordrrific_start_of_bis repeat="2" label="Tenores"}
[E]Sing this passage again.
{x_chordrrific_end_of_bis}
```

The viewer draws a rounded bracket to the right. Without `repeat`, it shows `(bis)`; with a positive integer, it shows `(x2)`, `(x3)` and so on. `label` appears beneath the repeat marker as escaped text. Bis blocks may be nested once (two levels total); the outer bracket encloses the inner block and appears farther right. A third level is reported as a preview error. Marker wording is defined by `BisDisplayConfig` in `src/lib/client/song-preview.ts`; the bracket and text styles use `--bis-*` CSS variables in `src/routes/layout.css` for future customization. Other `x_` directives are ignored.

A song may belong to several collections. Every collection has its own song order. Songs and their tags and collections are private to their owner.

## Quality checks

```sh
npm run check
npm run lint
npm run format:check
npm test
npm run build
```

`npm test` runs domain unit tests and SQLite integration tests in a temporary database. GitHub Actions runs these checks, plus a production dependency audit, on feature branches and pull requests.

After validation, pushes to `develop`, `main` and version tags build native AMD64 and ARM64 images and publish a combined image to Docker Hub at `chordrrific/chordrrific`. `develop` publishes `edge` and `develop`; `main` publishes `latest`. A tag such as `v0.1.0` publishes `v0.1.0` and `0.1.0` only when it matches `package.json` and points to a commit on `main`. Every published build also gets a `sha-...` tag. Pull requests and feature branches never publish images. The workflow uses the `DOCKERHUB_USERNAME` and `DOCKERHUB_TOKEN` repository secrets.

To check a running app over HTTP, set `SMOKE_BASE_URL`, `SMOKE_EMAIL` and `SMOKE_PASSWORD`, then run `node scripts/smoke-api.mjs`. Use an administrator account; the script creates and removes temporary records.

## Container deployment

A `Dockerfile` is provided for deployment and can be built with Podman. Local development uses `npm run dev` directly. The container starts as root only to give the configured `PUID` and `PGID` ownership of `/app/data`; migrations, administrator creation and the application run as that user. The SQLite volume must be mounted at `/app/data`. The container listens on port 3000.

The example [`compose.yaml`](compose.yaml) uses the Docker Hub `edge` image by default, exposes port 3000 and keeps SQLite in a named volume. `PUID` and `PGID` default to `1000`; set them to the IDs that should own the database. Set `CHORDRRIFIC_ORIGIN` to the public URL when deploying behind a proxy; `CHORDRRIFIC_PORT` changes the host port, and `CHORDRRIFIC_TAG` selects an image tag such as `latest` or a version. On first deployment:

```sh
cp .env.example .env
# Edit .env: set ADMIN_EMAIL, a unique ADMIN_PASSWORD (12–256 characters),
# PUID, PGID and CHORDRRIFIC_ORIGIN.
docker compose pull
docker compose up -d
```

The entrypoint applies migrations before creating the administrator. It only creates one if no administrator exists; later starts never reset its password. If `ADMIN_PASSWORD` is missing on a fresh database, startup fails instead of creating a known default password. After the first successful start, clear `ADMIN_PASSWORD` from `.env` and recreate the container with `docker compose up -d` so the secret is no longer part of its configuration. Environment variables can be visible through container inspection; the image also supports `ADMIN_PASSWORD_FILE` for a mounted secret file. For updates, run `docker compose pull` followed by `docker compose up -d`; migrations are applied on startup.

For a local Podman check, after setting `ADMIN_EMAIL` and `ADMIN_PASSWORD` in your shell:

```sh
podman build -t chordrrific:local .
podman volume create chordrrific-data
podman run --rm -p 3000:3000 -v chordrrific-data:/app/data:Z \
  -e ORIGIN=http://localhost:3000 -e PUID=1000 -e PGID=1000 \
  -e ADMIN_EMAIL -e ADMIN_PASSWORD chordrrific:local
```

Open `http://localhost:3000`. The named volume retains the database across container replacements.

## Architecture

`src/lib/core` contains pure domain validation without Svelte, Prisma or authentication dependencies. `src/lib/server` contains SQLite access, sessions and application services. SvelteKit API routes expose these services. The UI uses the API, and ChordSheetJS is loaded only in the browser for parsing and music transformations. The viewer builds safe Svelte text nodes from the parsed song. MySweetChord is a future separate private repository; this repository has no tenant model.

## Contributing

Work on a `feature/*` branch, use Conventional Commits and open a pull request to `develop`. Releases reach `main` through pull requests. The project is licensed under ISC; see [LICENSE](LICENSE).
