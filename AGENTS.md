<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Tailwind

Tailwind 4 no longer gives `<button>` the pointer cursor, so the base layer of the app's stylesheet carries one rule that does (buttons, `summary`, `select`, `[role='button']` and button-like inputs, never disabled ones). Keep it, and keep it identical across the apps. Do not add `cursor-pointer` to individual buttons to work around its absence, and do not restyle a link or a button to fake the other: use `<a>` or `<Link>` when the click goes to a URL, and `<button>` when it acts on the current page.

## Shared files

Shared files are byte-identical with plumbline, chowdown, broadsheet, scenery and marshall wherever the app has them. A change to one goes to all, in the same week; the per-app files are listed in plumbline's `AGENTS.md`. A lint fix in a shared file is made once and copied, never per repository.

These are the shared directories that scenery copies from plumbline: `src/lib`, `src/utils`, `test/lib` and `test/utils`, byte-identical to plumbline commit 45935507 on `master`. Never edit them here; a shortfall is fixed in plumbline and recopied. The one exception is `src/lib/ranking` and its tests, which are written here: generic ranking code with no plumbline counterpart. Only the container job imports the files that load a model library. The MCP UI kit is shared the same way: `src/domain/mcp/apps/` (except `open-report.ts` and `status-panels.tsx`), `scripts/build-views.mjs`, and their tests, copied from plumbline `packages/web`. The copies differ only where this app names its own paths and views, which are `src/domain/site.ts`, the `ui://scenery/` addresses and the movie views. Scenery-only code lives in `src/domain`, `src/app` and `src/workflows`. The site views are in `src/domain/views/site`, and the shared primitives are imported from `@/lib/ui`. The test helpers under `test/helpers` are copied from plumbline, except the ones that import app code, and `test/helpers/db/plans.ts` is scenery-only.

## Domain layout

`src/domain` is split into modules, workflows and one composition root.

- `modules/<name>/` holds exactly `index.ts`, `service.ts`, `model.ts` and `ports.ts`, plus `schema.ts` and `repository.ts` when it owns tables, and nothing else: an extra file is a smell, so split the module or fold the file in. `adapters/<vendor>/` holds the code that talks to a vendor (HTTP clients, crypto, page providers); adapters import module barrels, modules never import adapters, and `services.ts` wires them through the ports. Every file starts with a `@packageDocumentation` block, every class, method, type and exported constant has TSDoc, and function bodies carry no comments beyond one line for a non-obvious reason. The modules are `sources`, `movies`, `genres`, `people`, `omdb`, `tmdb`, `torrents`, `push`, `operations` and `rankings`. `omdb` owns no tables: its ratings are columns on the `tmdb` module's `tmdb_movies` table, so `services.ts` satisfies its `RatingsStore` port from the tmdb module's `OmdbRepository`. A module imports only its own files, `@/lib` and `@/utils`, plus the platform kit below. It never imports another module, a workflow, a view, `@/domain/services`, `@/domain/db` or `@/app`, and it reads and writes only its own tables. Lint enforces this with `no-restricted-imports`.
- A module or workflow exports classes, types and constants only: no exported free function and no exported function expression. Behaviour lives in classes with constructor injection, and a pure helper is a class with public methods. Lint enforces this with `no-restricted-syntax`. The one remaining module-level state is the per-isolate tracker memo in `torrents/magnet.ts`.
- `workflows/<verb-phrase>.ts` changes state in two or more modules by calling their services (`scrape-sources`, `run-operation`). A workflow never imports a repository, a schema or a view.
- `workflows/read-*.ts` are documented read models: they keep an existing SQL join over several modules' tables and may import `@/domain/db/schema`. They read only. They are `read-catalog` (with `read-catalog-movies` and `read-catalog-counts`), `read-pending-movies` and `read-torrent-candidates`.
- `services.ts` is the composition root. It builds every service lazily, so a missing API key fails only the code that needs it. Callers pass the `services()` object by reference and never spread it. `db/` is used only by `services.ts` and tests.
- `views/<feature>/` holds React views, each with a barrel that does not re-export another feature's views. Views import module barrels and workflow types. Modules and workflows never import a view. A view never imports `@/app`.
- `scoring/` holds what a film ranking is computed from, as pure classes with no database. A new scorer is an entry in `SCORER_IDS` and its ranker in `src/container/job.ts`.
- Ranking history is append-only: `answer_events`, `ranking_runs` and `ranking_run_scores` are never updated or deleted, and do not reference `movies`. `film_answers` and `ranking_scores` are unused and kept.
- `src/container` is the ranking container: its `Dockerfile` and the job `npm run build:ranker` bundles into it. `src/workflows/ranker.ts` is the Worker's side of it.
- Controllers that call `services()` live next to their routes in `src/app`, as `_controller.ts`.
- The Cloudflare Workflow classes in `src/workflows` are entry points, not domain workflows. Their class names, step names and sleeps must not change. `src/domain/worker-extras.ts` re-exports them for the shared `src/worker.ts` and is the one domain file allowed to import them.
- The platform kit stays outside the modules: `http`, `images`, `transport`, `brand.ts`, `site.ts`, `seo.ts`, `format.ts`, `json.ts`. `src/domain/mcp` stays where it is.
- A repository uses classes with constructor injection and `readonly` members, with no private methods and no mutable module state. One atomic `db.batch` may span tables, as `MovieRepository.upsertRelease` does.
- Cross-module `.references()` are not declared in the Drizzle schema; the migrations are authoritative. `rate_limits` exists in migration 0019 but not in `schema.ts`, and there is no `limits` module.
- Tests mirror the source path: `src/domain/modules/x/y.ts` is tested by `test/domain/modules/x/y.test.ts`.
