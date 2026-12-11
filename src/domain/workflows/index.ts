/**
 * @packageDocumentation
 *
 * The workflows: one file per business action that changes state in two or more
 * modules, plus the documented read models whose SQL joins several modules'
 * tables. Entry points (routes, pages, Cloudflare Workflows) call these with
 * the services from `@/domain/services`; modules never import them.
 *
 * @example
 * ```ts
 * const { sources, movies } = services();
 * await scrapeSources(sources, movies, { sourceSlug: 'scnsrc', pageNumbers: [1] });
 * ```
 */

export { scrapeSources } from './scrape-sources';
export type { ScrapeRequest } from './scrape-sources';
export { runOperation } from './run-operation';
export type { NotifyTrigger, OperationDeps } from './run-operation';
export {
  DEFAULT_OMDB_LIMIT,
  MAX_BACKFILL_PAGES,
  MAX_OMDB_LIMIT,
  MIN_OMDB_LIMIT,
  PIPELINE_STEPS,
} from './run-operation-types';
export type {
  OperationRequest,
  PipelineRunParameters,
  PipelineStep,
} from './run-operation-types';
export { readPendingMovies } from './read-pending-movies';
export { readTorrentCandidates } from './read-torrent-candidates';
export type { TorrentCandidates } from './read-torrent-candidates';
export { ReadCatalog } from './read-catalog';
export { parsePageViewOptions, parseViewOptions } from './catalog-options';
export { languageLabel } from './catalog-language';
export { BUDGET_BYTES } from './catalog-types';
export type {
  CatalogReader,
  CatalogStats,
  LangCount,
  LastUpdate,
  MovieRow,
  PageViewOptions,
  PlanSummary,
  ScoredMovie,
  ScoredRow,
  Tier,
  ViewOptions,
  ViewResult,
} from './catalog-types';
