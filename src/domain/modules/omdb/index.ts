/**
 * @packageDocumentation
 *
 * The omdb module: IMDb, Metacritic and Rotten Tomatoes ratings from OMDb.
 *
 * It owns no tables. The ratings are columns on the tmdb module's film rows,
 * so the module asks a {@link RatingsStore} port for the films that wait and
 * to keep the answers; the composition root satisfies it from the tmdb
 * module. It does not talk HTTP either: {@link OmdbService} takes an
 * {@link OmdbApi}, which the adapter in `@/domain/adapters/omdb` implements.
 *
 * @example
 * ```ts
 * const omdb = new OmdbService(new OmdbClient({ apiKey }, fetch), store);
 * const status = await omdb.enrichOne('tt0133093');
 * const swept = await omdb.sweepPending(50);
 * ```
 */

export { OmdbService } from './service';
export type { OmdbApi, RatingsStore } from './ports';
export { OmdbOutcome, OmdbResponseSchema, OmdbScores } from './model';
export type {
  OmdbEnrichResult,
  OmdbRatings,
  OmdbResponse,
  OmdbStatus,
  OmdbSweepResult,
} from './model';
