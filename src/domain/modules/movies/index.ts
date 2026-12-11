/**
 * @packageDocumentation
 *
 * The movies module: a film as scenery knows it (first seen, newest release)
 * and the release posts recorded against it.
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
