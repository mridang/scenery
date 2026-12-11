<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Tailwind

Tailwind 4 no longer gives `<button>` the pointer cursor, so the base layer of the app's stylesheet carries one rule that does (buttons, `summary`, `select`, `[role='button']` and button-like inputs, never disabled ones). Keep it, and keep it identical across the apps. Do not add `cursor-pointer` to individual buttons to work around its absence, and do not restyle a link or a button to fake the other: use `<a>` or `<Link>` when the click goes to a URL, and `<button>` when it acts on the current page.

## Shared files

Shared files are byte-identical with plumbline, chowdown, broadsheet, scenery and marshall wherever the app has them. A change to one goes to all, in the same week; the per-app files are listed in plumbline's `AGENTS.md`. A lint fix in a shared file is made once and copied, never per repository.

These are the shared directories that scenery copies from plumbline: `src/lib`, `src/utils`, `test/lib` and `test/utils`, byte-identical to plumbline commit b5148ba on `master`, except `src/lib/ui` and `test/lib/ui`, which are copied from plumbline commit baabc8b (PR 101). Never edit them here; a shortfall is fixed in plumbline and recopied. Scenery-only code lives in `src/domain`, `src/app` and `src/workflows`. The site views are in `src/domain/site/views`, and the shared primitives are imported from `@/lib/ui`. The test helpers under `test/helpers` are copied from plumbline, except the ones that import app code, and `test/helpers/db/plans.ts` is scenery-only.
