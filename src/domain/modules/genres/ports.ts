/**
 * @packageDocumentation
 *
 * What the genres module needs from outside: a way to read TMDB's genre list.
 * `TmdbClient` in `@/domain/adapters/tmdb` implements it and the composition
 * root wires it in.
 */

import type { Result } from '@/domain/http/client';
import type { TmdbGenre } from './model';

/** The one TMDB call {@link GenresService} makes. Failure is a `Result`, never a throw. */
export interface GenreSource {
  /** Fetches the whole movie-genre dictionary. */
  getMovieGenres: () => Promise<Result<TmdbGenre[]>>;
}
