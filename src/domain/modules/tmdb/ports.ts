/**
 * @packageDocumentation
 *
 * What the tmdb module needs from the outside world: TMDB's film endpoints and
 * the people's prestige scores. `TmdbClient` in `@/domain/adapters/tmdb`
 * implements the first and the composition root satisfies the second from the
 * people module.
 */

import type { Result } from '@/domain/http/client';
import type {
  CriticSearch,
  TmdbFindResponse,
  TmdbMovieResponse,
} from './model';

/** The TMDB calls {@link TmdbService} makes. Every call reports failure as a `Result`, never by throwing. */
export interface TmdbApi {
  /** Looks a film up by its IMDb id. */
  findByImdb: (imdbId: string) => Promise<Result<TmdbFindResponse>>;
  /** Fetches one film with its credits appended. */
  getMovieWithCredits: (tmdbId: number) => Promise<Result<TmdbMovieResponse>>;
}

/**
 * How much each person is worth when ranking films. The people live in
 * another module, so the tmdb module asks for the scores instead of reading
 * that module's table.
 */
export interface PrestigeSource {
  /** Maps a TMDB person id to their score; people without a score are absent. */
  prestigeById: () => Promise<Map<number, number>>;
}

/** The title search that fills a critics score OMDb does not have. */
export interface CriticSearchApi {
  /** Searches films by title; failure is a `Result`, never a throw. */
  search: (title: string) => Promise<Result<CriticSearch>>;
}
