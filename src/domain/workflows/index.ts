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
 * await new ScrapeSources(sources, movies).run({ sourceSlug: 'scnsrc', pageNumbers: [1] });
 * ```
 */

export { ScrapeSources } from './scrape-sources';
export type { ScrapeRequest } from './scrape-sources';
export { RunOperation } from './run-operation';
export {
  DEFAULT_OMDB_LIMIT,
  MAX_BACKFILL_PAGES,
  MAX_OMDB_LIMIT,
  MIN_OMDB_LIMIT,
  PIPELINE_STEPS,
} from './run-operation-types';
export type {
  NotifyTrigger,
  OperationDeps,
  OperationRequest,
  PipelineRunParameters,
  PipelineStep,
} from './run-operation-types';
export { ReadPendingMovies } from './read-pending-movies';
export { RefreshFilm } from './refresh-film';
export { ReadTorrentCandidates } from './read-torrent-candidates';
export type { TorrentCandidates } from './read-torrent-candidates';
export { ReadCatalog } from './read-catalog';
export { ReadRankingFilms } from './read-ranking-films';
export { ReadWeakFilms } from './read-weak-films';
export { RankFilms } from './rank-films';
export type { RankingFilms, RankingRunner } from './rank-films';
export { ViewOptionsParser } from './catalog-options';
export { CatalogLanguage } from './catalog-language';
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
