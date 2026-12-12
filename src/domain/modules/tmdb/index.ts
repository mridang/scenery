/**
 * @packageDocumentation
 *
 * The tmdb module: TMDB film, genre and people data, and the OMDb ratings kept
 * on the same film row.
 *
 * It owns the `tmdb_genres`, `tmdb_movies` and `tmdb_people` tables, decides how
 * a lookup ended (found, not found, error), scores people by prestige and
 * films by their best cast or director. It does not talk HTTP: the services
 * take a {@link TmdbApi} and an {@link OmdbApi}, which the adapters in
 * `@/domain/adapters/tmdb` and `@/domain/adapters/omdb` implement.
 *
 * @example
 * ```ts
 * const tmdb = new TmdbService(new TmdbClient({ apiKey }, fetch), new TmdbRepository(db));
 * await tmdb.ensureGenres();
 * const verdict = await tmdb.enrichMovie('tt0133093');
 * ```
 */

export { TmdbService, OmdbService } from './service';
export type { OmdbSweepResult } from './service';
export { TmdbRepository, OmdbRepository } from './repository';
export type { TmdbApi, OmdbApi } from './ports';
export {
  TMDB_STATUSES,
  OmdbOutcome,
  OmdbScores,
  Prestige,
  TmdbGenreSchema,
  TmdbGenresResponseSchema,
  TmdbFindMovieSchema,
  TmdbFindResponseSchema,
  TmdbCastEntrySchema,
  TmdbCrewEntrySchema,
  TmdbCompanySchema,
  TmdbMovieResponseSchema,
  TmdbPersonResponseSchema,
  OmdbResponseSchema,
} from './model';
export type {
  TmdbStatus,
  EnrichVerdict,
  TmdbGenre,
  TmdbGenresResponse,
  TmdbFindMovie,
  TmdbFindResponse,
  TmdbCastEntry,
  TmdbCrewEntry,
  TmdbCompany,
  TmdbMovieResponse,
  TmdbPersonResponse,
  OmdbRatings,
  OmdbResponse,
  OmdbEnrichResult,
  PrestigeScore,
} from './model';
export { tmdbGenres, tmdbMovies, tmdbPeople } from './schema';
