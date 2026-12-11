/**
 * @packageDocumentation
 *
 * The tmdb module: TMDB film, genre and people data, and the OMDb ratings kept
 * on the same film row.
 *
 * @example
 * ```ts
 * const tmdb = new TmdbService(new TmdbClient({ apiKey }, fetch), new TmdbRepository(db));
 * await tmdb.ensureGenres();
 * const verdict = await tmdb.enrichMovie('tt0133093');
 * ```
 */

export { TmdbService } from './service';
export { TmdbRepository } from './repository';
export { TmdbClient } from './client';
export { OmdbService } from './omdb/service';
export type { OmdbSweepResult, OmdbServiceOptions } from './omdb/service';
export { OmdbRepository } from './omdb/repository';
export { TMDB_STATUSES } from './model';
export { tmdbGenres, tmdbMovies, tmdbPeople } from './schema';
export type { TmdbStatus } from './model';
