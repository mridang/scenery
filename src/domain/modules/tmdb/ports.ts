/**
 * @packageDocumentation
 *
 * What the tmdb module needs from the outside world: a TMDB client and an OMDb
 * client. The services depend on these interfaces; the classes under
 * `@/domain/adapters/tmdb` and `@/domain/adapters/omdb` implement them and the
 * composition root wires them in.
 */

import type { Result } from '@/domain/http/client';
import type {
  OmdbResponse,
  TmdbFindResponse,
  TmdbGenre,
  TmdbMovieResponse,
  TmdbPersonResponse,
} from './model';

/** The TMDB calls {@link TmdbService} makes. Every call reports failure as a `Result`, never by throwing. */
export interface TmdbApi {
  /** Fetches the whole movie-genre dictionary. */
  getMovieGenres: () => Promise<Result<TmdbGenre[]>>;
  /** Looks a film up by its IMDb id. */
  findByImdb: (imdbId: string) => Promise<Result<TmdbFindResponse>>;
  /** Fetches one film with its credits appended. */
  getMovieWithCredits: (tmdbId: number) => Promise<Result<TmdbMovieResponse>>;
  /** Fetches one person with their filmography appended. */
  getPersonWithCredits: (
    personId: number,
  ) => Promise<Result<TmdbPersonResponse>>;
}

/** The OMDb call {@link OmdbService} makes. Failure comes back as a `Result`, never as a throw. */
export interface OmdbApi {
  /** Fetches the ratings for one IMDb id. */
  fetchByImdb: (imdbId: string) => Promise<Result<OmdbResponse>>;
}
