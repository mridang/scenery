/**
 * @packageDocumentation
 *
 * What the omdb module needs from outside: OMDb's API and a place to keep the
 * ratings. The ratings sit on the tmdb module's film rows, so the composition
 * root satisfies {@link RatingsStore} from that module.
 */

import type { Result } from '@/domain/http/client';
import type { OmdbEnrichResult, OmdbResponse } from './model';

/** The one OMDb call {@link OmdbService} makes. Failure is a `Result`, never a throw. */
export interface OmdbApi {
  /** Fetches the ratings for one IMDb id. */
  fetchByImdb: (imdbId: string) => Promise<Result<OmdbResponse>>;
}

/** Where ratings wait to be looked up and where the answers are kept. */
export interface RatingsStore {
  /**
   * Lists the films that still need a lookup: those never tried and those
   * whose last try errored.
   * @param limit - The most ids to return.
   */
  pending: (limit: number) => Promise<readonly string[]>;
  /**
   * Stores a later answer, keeping each score the answer lacks.
   * @param imdbId - The film's IMDb id.
   * @param result - An answer in which OMDb knew the film.
   * @param nowIso - The fetch time as an ISO string.
   */
  merge: (
    imdbId: string,
    result: OmdbEnrichResult,
    nowIso: string,
  ) => Promise<void>;
  /**
   * Stores one outcome on the film, replacing any earlier one.
   * @param imdbId - The film's IMDb id.
   * @param result - The outcome, with null ratings when OMDb had none.
   * @param nowIso - The fetch time as an ISO string.
   */
  persist: (
    imdbId: string,
    result: OmdbEnrichResult,
    nowIso: string,
  ) => Promise<void>;
}
