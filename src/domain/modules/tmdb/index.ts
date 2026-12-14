/**
 * @packageDocumentation
 *
 * The tmdb module: what TMDB knows about each film.
 *
 * It owns the `tmdb_movies` table, which also carries the OMDb rating columns,
 * so {@link OmdbRepository} lives here for the omdb module's port to be
 * satisfied from. {@link TmdbService} decides how a lookup ended (found, not
 * found, error), stores the film and its credits, and scores films by their
 * best cast or director. It does not talk HTTP and does not read people: it
 * takes a {@link TmdbApi}, which the adapter in `@/domain/adapters/tmdb`
 * implements, and a {@link PrestigeSource}, which the composition root
 * satisfies from the people module.
 *
 * @example
 * ```ts
 * const tmdb = new TmdbService(new TmdbClient({ apiKey }, fetch), new TmdbRepository(db), prestige);
 * const verdict = await tmdb.enrichMovie('tt0133093');
 * await tmdb.recomputeTalentScores();
 * ```
 */

export { TmdbService } from './service';
export { TmdbRepository, OmdbRepository } from './repository';
export type { CriticSearchApi, PrestigeSource, TmdbApi } from './ports';
export {
  TMDB_STATUSES,
  CriticMatch,
  CriticSearchSchema,
  MovieCredits,
  PersonIds,
  RefreshSchedule,
  TmdbFindMovieSchema,
  TmdbFindResponseSchema,
  TmdbCastEntrySchema,
  TmdbCrewEntrySchema,
  TmdbCompanySchema,
  TmdbMovieResponseSchema,
} from './model';
export type {
  CreditColumns,
  CriticSearch,
  DueFilm,
  RatingsRecord,
  TmdbStatus,
  TmdbFindMovie,
  TmdbFindResponse,
  TmdbCastEntry,
  TmdbCrewEntry,
  TmdbCompany,
  TmdbMovieResponse,
} from './model';
export { tmdbMovies } from './schema';
