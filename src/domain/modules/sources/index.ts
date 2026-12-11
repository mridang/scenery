/**
 * @packageDocumentation
 *
 * The sources module: the release trackers scenery ingests from, the pages
 * fetched from them and every fetch attempt.
 *
 * @example
 * ```ts
 * const sources = new SourcesService(
 *   new SourcesRepository(db),
 *   new SourceRegistry().buildSources(fetch, 'direct'),
 * );
 * const { result, releases } = await sources.scrapePage('scnsrc', 1);
 * ```
 */

export { SourcesService } from './service';
export { SourcesRepository } from './repository';
export { SourceRegistry } from './registry';
export { DdlvalleySource, ScnsrcSource } from './providers';
export { FETCH_STATUSES, SOURCE_SLUGS } from './model';
export { fetchAttempts, pageSnapshots, sources } from './schema';
export type {
  ExtractedRelease,
  FetchResult,
  FetchStatus,
  PageRunResult,
  ScrapedPage,
  SourceRow,
  SourceSlug,
} from './model';
export type { Source } from './ports';
