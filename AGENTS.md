# AGENTS.md — Chordrrific

Chordrrific is the public, open-source ChordPro songbook app. MySweetChord is a future private project in a separate repository. Keep the music domain reusable and free of framework and storage dependencies.

## Stack and layout

- SvelteKit + TypeScript strict + Tailwind CSS; Node adapter.
- Prisma + SQLite only. `DATABASE_URL` is a SQLite `file:` URL; PostgreSQL is a future migration, not an environment-only switch.
- Passwords: argon2. Sessions: application code based on Lucia's current guides; do not add the deprecated Lucia package.
- ChordSheetJS runs in the browser only for parsing and music transformations. Render parsed content through escaped Svelte text nodes; do not use its HTML formatters or raw HTML.
- Vitest for unit and SQLite integration tests.

```
src/lib/core/          pure domain logic
src/lib/server/        Prisma, sessions, application services
src/lib/client/        UI state, translations and API client
src/lib/components/    small UI components
src/routes/api/        thin SvelteKit API endpoints
prisma/                schema, migration history and manual seed
```

UI → client state → application services → core / infrastructure. Do not put business rules in Svelte components. Do not import Svelte, Prisma or authentication code into `src/lib/core`.

## Invariants

1. The idempotent seed creates an administrator only if no `isAdmin` user exists. It reads `ADMIN_EMAIL` and `ADMIN_PASSWORD` from the environment and has no default password.
2. Never delete or demote the last administrator.
3. Every song, collection and tag belongs to one user. Always verify ownership in server services, including relationship updates. Deleting a user cascades to all their data and sessions.
4. A song may be in several collections; ordering belongs to the collection membership, not the song.
5. Store ChordPro in `Song.content` and derive the separate searchable title from its required `{title: ...}` (or `{t: ...}`) directive on every save. Imports without that directive prepend it to the saved copy using the filename; source files remain untouched. Persist chords and song keys only in English letter notation (C, D, E, etc.); formatting and every save must convert valid chords written in another supported notation to letters. The viewer and assisted editor may display the selected notation, but display spellings must never be stored. Transposition and notation changes are view-only.
6. SQLite is the only supported database for this version. Do not claim provider portability from `DATABASE_URL` alone.
7. `{chorus}` references are presentation only. By default show a localized label; expanded mode copies the targeted chorus into the view without changing saved ChordPro. Unlabelled references use the nearest preceding chorus; named references match the chorus label.
8. `x_chordrrific_start_of_bis` and `x_chordrrific_end_of_bis` are custom presentation directives. They can appear inside verses or choruses and nest up to two levels; the outer bracket must enclose and sit to the right of the inner one. All other `x_` directives are ignored. Preserve their content when expanding a chorus. Escape the optional label in Svelte and keep marker text and styles configurable in code.

## Workflow

- Follow the rules in `specs/` and the agreed cases in `cases/`. Register every new user request verbatim in `intentions/` and date its decisions and agent assumptions in `BITACORA.md`. Keep unapproved proposals in `changes/` and technical reasons in `adr/`.
- For a change: record the request, clarify it with examples, draft the rule, agree cases with the user, write and show the exact tests, obtain the user's approval, demonstrate a failure caused by the absent behavior, then implement. Do not edit an approved test. If a test seems wrong, ask the user to decide. Reproduce a reported bug with a test before fixing it.
- Propose revisions of approved rules and expected results in `changes/`; keep the old rule and tests intact until approved. Explain how the user opens access for the revision. Include rule, test and code in the same commit when a commit is requested.
- Never execute `./aprobar`, including through a test or shell wrapper. Only the user registers approvals from an interactive terminal after seeing the exact contents. Run `./comprobar` and keep `npm run workflow:watch` active while editing when available. The repository guard detects changes but can be bypassed by the agent's account; do not describe it as an OS permission boundary.
- For each approved rule, once deliberately break the relevant code, show its test fails for that reason, restore the code and record the mutation.
- Put disposable experiments in `desechables/`. No working file may depend on it. Use the `documentar` skill to describe only verified functions in business language.
- Delegate simple searches and inventories to the cheapest capable available model. Report models used. If a reliable remaining quota is available and below 10%, ask before a long task; if it is unavailable, say so before starting one.
- Explain decision options plainly. Ask before deleting anything, installing software on the user's computer, or publishing outside the project. Never put secrets in code or the bitácora.

- Use strict TypeScript; no `any`.
- Maintain `DICTIONARY-es.md` and `DICTIONARY-en.md` as the application's domain vocabularies. Add terms as new concepts appear, with four columns: preferred name, description, synonyms and terms to avoid. Use the same preferred term for the same concept throughout the UI, tutorial, translations and documentation. Treat proposed entries as pending review until the user approves them; do not apply terminology changes based on unapproved entries.
- Run `npm run check`, `npm run lint`, `npm run format:check`, `npm test` and `npm run build` for relevant changes.
- Before finishing any task, run `npm audit --omit=dev --audit-level=high`. If it fails, do not report the task as complete; resolve the finding or report the blocker.
- Use Prettier and ESLint; Husky runs lint-staged and commitlint.
- The user performs all commits and visual tests by default. Do not commit or perform visual checks (including browser or screenshot inspection) unless the user explicitly requests it for the specific feature being worked on. Continue running relevant nonvisual automated checks.
- When the user requests a commit, use a `feature/*` branch and Conventional Commits. PRs target `develop`; releases reach `main` through a PR. Never commit directly to `develop` or `main`. Do not push or open PRs unless the user explicitly requests it.
- Before any requested push to GitHub or PR creation, follow the repository skill in `.agents/skills/pre-push-checks/SKILL.md` and complete the applicable CI validation steps.
- Do not run the seed from `postinstall` or local app startup. Local development uses `npm run db:seed` manually. The container entrypoint applies migrations and runs the idempotent seed before starting the app, so first deployment through Compose needs no separate container commands.

## Testing and local development

Run directly with Node locally (`npm run dev`). Podman is available for container smoke tests; the container is for deployment, not a local development requirement. Keep SQLite files in `data/` and out of Git.
