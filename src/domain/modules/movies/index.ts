/**
 * @packageDocumentation
 *
 * The movies module: a film as scenery knows it (first seen, newest release)
 * and the release posts recorded against it. It owns the `movies` and
 * `releases` tables. It exports the service, its repository, the two tables
 * and the release input shape; it does not fetch posts from sources or look
 * up film details, which belong to other modules.
 *
 * @example
 * ```ts
 * const movies = new MoviesService(new MovieRepository(db));
 * await movies.recordRelease(1, release, new Date().toISOString());
 * ```
 */

export { MoviesService } from './service';
export { MovieRepository } from './repository';
export { movies, releases } from './schema';
export type { ReleaseInput } from './model';
export type { MoviesStore } from './ports';
