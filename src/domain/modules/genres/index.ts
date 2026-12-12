/**
 * @packageDocumentation
 *
 * The genres module: TMDB's movie-genre dictionary.
 *
 * It owns the `tmdb_genres` table. Films store TMDB genre ids; this module
 * keeps the id-to-name dictionary the catalog needs to show them. It does not
 * talk HTTP: {@link GenresService} takes a {@link GenreSource}, which the
 * adapter in `@/domain/adapters/tmdb` implements.
 *
 * @example
 * ```ts
 * const genres = new GenresService(new TmdbClient({ apiKey }, fetch), new GenresRepository(db));
 * await genres.ensure();
 * ```
 */

export { GenresService } from './service';
export { GenresRepository } from './repository';
export type { GenreSource } from './ports';
export { TmdbGenreSchema, TmdbGenresResponseSchema } from './model';
export type { TmdbGenre, TmdbGenresResponse } from './model';
export { tmdbGenres } from './schema';
