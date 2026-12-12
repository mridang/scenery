/**
 * @packageDocumentation
 *
 * The sources module owns the release trackers scenery ingests from, the
 * listing pages fetched from them and every fetch attempt. It exports the
 * service that scrapes one page and records the outcome, the repository that
 * stores sources, snapshots and attempts, the tables, the shared data shapes
 * and the {@link Source} port.
 *
 * It never talks to a tracker itself: the code that does (HTTP fetching and
 * HTML parsing) lives in `@/domain/adapters/sources` and is handed to the
 * service as {@link Source} objects by the composition root.
 *
 * @example
 * ```ts
 * const sources = new SourcesService(new SourcesRepository(db), registered);
 * const { result, releases } = await sources.scrapePage('scnsrc', 1);
 * ```
 */

export { SourcesService } from './service';
export { SourcesRepository } from './repository';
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
